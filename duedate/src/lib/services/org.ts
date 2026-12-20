/** Applicability + generation for an organisation (DB-backed). */
import 'server-only';
import { db } from '../data/db';
import { compareDates, nowTimestampIST, todayIST, type ISODate } from '../dates';
import type { Entity, EntityFacts, HeadcountSnapshot } from '../data/types';
import type { Facts } from '../engine/rules';
import { newId } from '../ids';
import { buildFacts, latestHeadcount } from './facts';
import { evaluateApplicability, obligationKey, planObligations, planReminders, type ApplicabilityRow } from './generator';
import { emit } from './webhooks';
import { audit } from './audit';

export async function entityFacts(orgId: string, entity: Entity): Promise<Facts> {
  const store = db();
  const [snaps, efs, locs] = await Promise.all([
    store.list('headcount_snapshots', { org_id: orgId, entity_id: entity.id }),
    store.list('entity_facts', { org_id: orgId, entity_id: entity.id }),
    store.list('locations', { org_id: orgId, entity_id: entity.id }),
  ]);
  return buildFacts(entity, snaps, efs[0] ?? null, locs);
}

export async function applicabilityFor(orgId: string, entity: Entity): Promise<ApplicabilityRow[]> {
  const store = db();
  const [rules, settings, facts] = await Promise.all([
    store.list('rules'), store.list('org_rule_settings', { org_id: orgId }), entityFacts(orgId, entity),
  ]);
  return evaluateApplicability(rules, facts, settings);
}

/**
 * Idempotent: inserts obligations (and their reminders) that don't exist yet.
 * Open, future obligations of rules that no longer apply are marked not_applicable.
 */
export async function generateForOrg(orgId: string, today: ISODate = todayIST()) {
  const store = db();
  const [entities, rules, settings, extensions, existing, orgSettings] = await Promise.all([
    store.list('entities', { org_id: orgId }), store.list('rules'), store.list('org_rule_settings', { org_id: orgId }),
    store.list('rule_extensions'), store.list('obligations', { org_id: orgId }), store.list('org_settings', { org_id: orgId }),
  ]);
  const offsets = orgSettings[0]?.reminder_offsets ?? [7, 3, 1, 0];
  const have = new Map(existing.map((o) => [obligationKey(o), o]));
  let created = 0, retired = 0;
  for (const entity of entities) {
    const facts = await entityFacts(orgId, entity);
    const planned = planObligations({ orgId, entity, rules, facts, settings, extensions, today });
    const plannedKeys = new Set(planned.map(obligationKey));
    const fresh = planned.filter((o) => !have.has(obligationKey(o)));
    if (fresh.length) {
      for (const o of fresh) {
        try { await store.insert('obligations', o); created++; } catch (e) { if ((e as Error).name !== 'UniqueViolation') throw e; continue; }
        const rems = planReminders(o, offsets).filter((r) => compareDates(r.send_on, today) >= 0);
        if (rems.length) await store.insert('reminders', rems);
      }
    }
    // Reactivate obligations previously auto-retired when the rule stopped applying.
    for (const o of existing) {
      if (o.entity_id !== entity.id || !plannedKeys.has(obligationKey(o))) continue;
      if (o.status === 'not_applicable' && o.status_reason === 'Rule no longer applies (applicability changed)' && compareDates(o.due_date, today) >= 0) {
        await store.update('obligations', o.id, { status: 'upcoming', status_reason: null, updated_at: nowTimestampIST() });
        const rems = planReminders(o, offsets).filter((r) => compareDates(r.send_on, today) >= 0);
        if (rems.length) await store.insert('reminders', rems);
        created++;
      }
    }
    // Retire open, not-yet-due obligations whose rule no longer applies.
    for (const o of existing) {
      if (o.entity_id !== entity.id || plannedKeys.has(obligationKey(o))) continue;
      if (o.status !== 'upcoming' || compareDates(o.due_date, today) < 0) continue;
      await store.update('obligations', o.id, { status: 'not_applicable', status_reason: 'Rule no longer applies (applicability changed)', updated_at: nowTimestampIST() });
      retired++;
    }
  }
  return { created, retired };
}

export interface FactsInput {
  as_of: ISODate;
  by_state: Record<string, { total: number; esi_eligible?: number }>;
  esi_eligible_total?: number;
  answers?: Partial<Pick<EntityFacts, 'has_tan' | 'deducts_tds_salary' | 'deducts_tds_non_salary' | 'expects_tax_liability' | 'gst_registered' | 'pf_registered' | 'bonus_act_covered'>>;
  payroll?: EntityFacts['payroll'];
  source: 'manual' | 'atlas';
}

/** Record new facts for an entity, re-run applicability, generate. Returns what changed. */
export async function updateFacts(orgId: string, entity: Entity, input: FactsInput, actor: { id: string | null; label: string }) {
  const store = db();
  const before = (await applicabilityFor(orgId, entity)).filter((r) => r.enabled).map((r) => r.rule.key);
  const ts = nowTimestampIST();

  // Spread an ESI total over states when it isn't given per state (Atlas sends a single number).
  // With no ESI figure at all, keep each state's last known count, so a headcount-only push
  // doesn't silently switch ESI off.
  const states = Object.entries(input.by_state);
  const sum = states.reduce((a, [, v]) => a + v.total, 0);
  const priorLatest = latestHeadcount(await store.list('headcount_snapshots', { org_id: orgId, entity_id: entity.id }), entity.id);
  let esiLeft = input.esi_eligible_total ?? 0;
  const snaps: HeadcountSnapshot[] = states.map(([state, v], i) => {
    let esi = v.esi_eligible;
    if (esi === undefined && input.esi_eligible_total === undefined) {
      esi = priorLatest.find((p) => p.state_code === state)?.esi_eligible ?? 0;
    } else if (esi === undefined) {
      esi = i === states.length - 1 ? esiLeft : Math.round(((input.esi_eligible_total ?? 0) * v.total) / Math.max(sum, 1));
      esiLeft -= esi;
    }
    return { id: newId(), org_id: orgId, entity_id: entity.id, state_code: state, as_of: input.as_of, total: v.total, esi_eligible: Math.max(0, Math.min(esi, v.total)), source: input.source, created_at: ts };
  });
  // States no longer present get a zero snapshot so "latest" drops them.
  const prior = await store.list('headcount_snapshots', { org_id: orgId, entity_id: entity.id });
  for (const s of new Set(prior.map((p) => p.state_code))) {
    if (!input.by_state[s]) snaps.push({ id: newId(), org_id: orgId, entity_id: entity.id, state_code: s, as_of: input.as_of, total: 0, esi_eligible: 0, source: input.source, created_at: ts });
  }
  if (snaps.length) await store.insert('headcount_snapshots', snaps);

  const [ef] = await store.list('entity_facts', { org_id: orgId, entity_id: entity.id });
  if (ef) {
    await store.update('entity_facts', ef.id, { ...input.answers, ...(input.payroll ? { payroll: input.payroll } : {}), updated_at: ts });
  } else {
    await store.insert('entity_facts', {
      id: newId(), org_id: orgId, entity_id: entity.id, has_tan: Boolean(entity.tan), deducts_tds_salary: false, deducts_tds_non_salary: false,
      expects_tax_liability: false, gst_registered: entity.gstin.length > 0, pf_registered: Boolean(entity.pf_code), bonus_act_covered: false,
      payroll: input.payroll ?? null, ...input.answers, updated_at: ts,
    });
  }

  const after = (await applicabilityFor(orgId, entity)).filter((r) => r.enabled).map((r) => r.rule.key);
  const added = after.filter((k) => !before.includes(k));
  const removed = before.filter((k) => !after.includes(k));
  const gen = await generateForOrg(orgId);
  await audit({ orgId, actorId: actor.id, actorLabel: actor.label, entityType: 'entity', entityId: entity.id, action: 'facts.updated', before: { applicable: before }, after: { applicable: after, by_state: input.by_state, source: input.source } });
  if (added.length || removed.length) {
    emit(orgId, 'applicability.changed', { entity_id: entity.id, added, removed });
  }
  return { applicability_changed: added.length > 0 || removed.length > 0, added, removed, generated: gen.created };
}
