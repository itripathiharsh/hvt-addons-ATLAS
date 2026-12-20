/**
 * Obligation generator. `planObligations` is pure (used by the seed and by tests);
 * `generateForOrg` loads data, plans and inserts only what's missing, so running
 * it twice never creates duplicates (unique key: org + entity + rule + period).
 */
import { addDays, compareDates, fyStart, fyStartYear, nowTimestampIST, type ISODate } from '../dates';
import { computeDueDate, isApplicable, periodsForFY, stateScopeOk, type Facts } from '../engine/rules';
import type { Entity, Obligation, OrgRuleSetting, Reminder, Rule, RuleExtension } from '../data/types';
import { newId } from '../ids';

export interface ApplicabilityRow {
  rule: Rule;
  applies: boolean;
  reason: string;
  enabled: boolean; // after the org's on/off override
  override_reason: string | null;
}

/** Latest version of each active rule. */
export function latestRules(rules: Rule[]): Rule[] {
  const byKey = new Map<string, Rule>();
  for (const r of rules) {
    if (!r.is_active) continue;
    const cur = byKey.get(r.key);
    if (!cur || r.version > cur.version) byKey.set(r.key, r);
  }
  return [...byKey.values()];
}

export function evaluateApplicability(rules: Rule[], facts: Facts, settings: OrgRuleSetting[]): ApplicabilityRow[] {
  return latestRules(rules).map((rule) => {
    const inScope = stateScopeOk(rule, facts);
    const res = isApplicable(rule, facts); // state rules carry has_staff_in_state, so the reason names the state
    const setting = settings.find((s) => s.rule_key === rule.key);
    const applies = inScope && res.applies;
    const enabled = setting?.enabled ?? applies;
    return { rule, applies, reason: res.reason, enabled, override_reason: setting?.reason ?? null };
  });
}

export interface PlanInput {
  orgId: string;
  entity: Entity;
  rules: Rule[];
  facts: Facts;
  settings: OrgRuleSetting[];
  extensions: RuleExtension[];
  today: ISODate;
}

/** The FYs we keep obligations for: the current one, plus last FY's items that fall due in this FY. */
export function planObligations(input: PlanInput): Obligation[] {
  const { orgId, entity, facts, settings, extensions, today } = input;
  const fy = fyStartYear(today);
  const from = fyStart(fy);
  const ts = nowTimestampIST();
  const out: Obligation[] = [];
  for (const row of evaluateApplicability(input.rules, facts, settings)) {
    if (!row.enabled) continue;
    const rule = row.rule;
    const setting = settings.find((s) => s.rule_key === rule.key);
    for (const year of [fy - 1, fy]) {
      for (const period of periodsForFY(rule.frequency, year)) {
        const computed = computeDueDate(rule, period);
        if (!computed) continue;
        if (year < fy && compareDates(computed, from) < 0) continue;
        const ext = extensions.find((e) => e.rule_key === rule.key && e.period_label === period.label);
        out.push({
          id: newId(), org_id: orgId, entity_id: entity.id, rule_key: rule.key, rule_version: rule.version,
          period_label: period.label, period_start: period.start, period_end: period.end,
          due_date: ext ? ext.new_due : computed, original_due_date: ext ? computed : null,
          status: 'upcoming', status_reason: null,
          owner_id: setting?.default_owner_id ?? null, reviewer_id: setting?.default_reviewer_id ?? null,
          filed_on: null, filed_by: null, reference_no: null, amount_paid: null, delay_days: null,
          verified_by: null, verified_on: null, locked: false, created_at: ts, updated_at: ts,
        });
      }
    }
  }
  return out.sort((a, b) => compareDates(a.due_date, b.due_date));
}

/** Reminder points for one obligation: T-n for each offset, the due day, and the day after (overdue). */
export function planReminders(ob: Obligation, offsets: number[]): Reminder[] {
  const kinds: Record<number, Reminder['kind']> = { 7: 't7', 3: 't3', 1: 't1', 0: 'due' };
  const rows: Reminder[] = [];
  for (const n of offsets) {
    const kind = kinds[n];
    if (!kind) continue;
    rows.push({ id: newId(), org_id: ob.org_id, obligation_id: ob.id, kind, send_on: addDays(ob.due_date, -n), sent_at: null, channel: 'email' });
  }
  rows.push({ id: newId(), org_id: ob.org_id, obligation_id: ob.id, kind: 'overdue', send_on: addDays(ob.due_date, 1), sent_at: null, channel: 'email' });
  return rows;
}

export const obligationKey = (o: Pick<Obligation, 'org_id' | 'entity_id' | 'rule_key' | 'period_label'>) =>
  `${o.org_id}|${o.entity_id}|${o.rule_key}|${o.period_label}`;
