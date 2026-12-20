/**
 * Demo seed: a FICTIONAL company. Names, PAN/TAN and registration numbers below
 * are made up and only look like the real formats.
 */
import { addDays, addMonths, compareDates, diffDays, makeDate, nowTimestampIST, parseDate, todayIST } from '../dates';
import { RULE_PACKS, STARTER_RULES } from '../engine/starter-pack';
import { monthlyPeriod } from '../engine/rules';
import { newId } from '../ids';
import { buildFacts } from '../services/facts';
import { planObligations, planReminders } from '../services/generator';
import type { AuditEntry, Notification, Obligation, ObligationFile, Tables, TableName } from './types';

export const DEMO_ORG_ID = 'org_kaveri';
export const DEMO_USERS = {
  owner: { id: 'u_ananya', name: 'Ananya Rao', email: 'ananya@kaveri-agrotech.example', title: 'Founder & CEO' },
  preparer: { id: 'u_meera', name: 'Meera Iyer', email: 'meera@kaveri-agrotech.example', title: 'HR & Payroll Lead' },
  reviewer: { id: 'u_rohit', name: 'Rohit Kulkarni', email: 'rohit@kaveri-agrotech.example', title: 'Finance Controller' },
  ca: { id: 'u_suresh', name: 'Suresh Hegde', email: 'suresh@hegde-co.example', title: 'Partner, Hegde & Co. (CA firm)' },
  viewer: { id: 'u_kavya', name: 'Kavya Menon', email: 'kavya@kaveri-agrotech.example', title: 'Board observer (read-only)' },
} as const;
export const DEMO_VIEWER = DEMO_USERS.viewer;
/** Role of each demo person in the demo organisation. */
export const DEMO_ROLES = { owner: 'owner', preparer: 'preparer', reviewer: 'reviewer', ca: 'ca', viewer: 'viewer' } as const;

type SeedData = { [K in TableName]: Tables[K][] } & { _meta: { seeded_on: string; version: number } };

/** Deterministic pseudo-random from a string, so the seed looks varied but is stable. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

const AMOUNTS: Record<string, number> = {
  pf_ecr_monthly: 412_380, esi_contribution_monthly: 21_640, tds_deposit_monthly: 386_200, pt_ka: 8_200, pt_mh: 2_400,
  advance_tax: 1_850_000, lwf_ka: 3_180, lwf_mh: 300, tds_return_24q: 0, tds_return_26q: 0, form16_issue: 0, posh_annual_report: 0,
};

function refFor(ruleKey: string, label: string): string {
  const n = hash(ruleKey + label);
  if (ruleKey.startsWith('tds_return')) return `ACK${String(n).slice(0, 12).padEnd(12, '0')}`;
  if (ruleKey === 'pf_ecr_monthly') return `TRRN ${String(n).slice(0, 13).padEnd(13, '7')}`;
  if (ruleKey === 'esi_contribution_monthly') return `ESIC-${String(n).slice(0, 10)}`;
  if (ruleKey.startsWith('tds') || ruleKey === 'advance_tax') return `CIN ${String(n).slice(0, 5)}${String(n).slice(-5)}`;
  return `REF-${String(n).slice(0, 8)}`;
}

export function buildSeed(today = todayIST()): SeedData {
  const ts = nowTimestampIST();
  const d: SeedData = Object.fromEntries([
    'users', 'organisations', 'memberships', 'entities', 'locations', 'headcount_snapshots', 'entity_facts', 'rule_packs', 'rules',
    'rule_extensions', 'org_rule_settings', 'org_settings', 'obligations', 'obligation_files', 'obligation_comments', 'reminders',
    'notifications', 'audit_log', 'api_keys', 'webhook_endpoints', 'webhook_deliveries', 'ical_tokens',
  ].map((t) => [t, []])) as unknown as SeedData;
  d._meta = { seeded_on: today, version: 1 };

  for (const u of Object.values(DEMO_USERS)) d.users.push({ ...u, created_at: ts });
  d.organisations.push({ id: DEMO_ORG_ID, name: 'Kaveri AgroTech', plan: 'demo', created_at: ts });
  for (const [k, role] of Object.entries(DEMO_ROLES)) {
    d.memberships.push({ id: newId(), org_id: DEMO_ORG_ID, user_id: DEMO_USERS[k as keyof typeof DEMO_USERS].id, role, created_at: ts });
  }

  const entity = {
    id: 'ent_kaveri', org_id: DEMO_ORG_ID, legal_name: 'Kaveri AgroTech Pvt Ltd', type: 'pvt_ltd' as const,
    pan: 'AAKCK4821Q', tan: 'BLRK04821E', gstin: ['29AAKCK4821Q1Z5', '27AAKCK4821Q1Z9'],
    pf_code: 'KN/BNG/0048213', esi_code: '53000123450001001', cin: 'U01100KA2019PTC104821', created_at: ts,
  };
  d.entities.push(entity);
  d.locations.push(
    { id: newId(), org_id: DEMO_ORG_ID, entity_id: entity.id, state_code: 'KA', city: 'Bengaluru', is_registered_office: true },
    { id: newId(), org_id: DEMO_ORG_ID, entity_id: entity.id, state_code: 'MH', city: 'Pune', is_registered_office: false },
  );
  const asOf = makeDate(parseDate(today).y, parseDate(today).m, 1);
  d.headcount_snapshots.push(
    { id: newId(), org_id: DEMO_ORG_ID, entity_id: entity.id, state_code: 'KA', as_of: asOf, total: 41, esi_eligible: 9, source: 'manual', created_at: ts },
    { id: newId(), org_id: DEMO_ORG_ID, entity_id: entity.id, state_code: 'MH', as_of: asOf, total: 12, esi_eligible: 3, source: 'manual', created_at: ts },
  );
  d.entity_facts.push({
    id: newId(), org_id: DEMO_ORG_ID, entity_id: entity.id, has_tan: true, deducts_tds_salary: true, deducts_tds_non_salary: true,
    expects_tax_liability: true, gst_registered: true, pf_registered: true, bonus_act_covered: false, payroll: null, updated_at: ts,
  });

  for (const p of RULE_PACKS) d.rule_packs.push({ id: `pack_${p.key}`, key: p.key, name: p.name });
  for (const r of STARTER_RULES) {
    const { pack_key, ...rest } = r;
    d.rules.push({ ...rest, id: newId(), pack_id: `pack_${pack_key}`, version: 1, is_active: true, created_at: ts });
  }

  // Default owners per category: payroll items → Meera; TDS reviewed by the CA; the rest by Rohit.
  for (const r of STARTER_RULES) {
    d.org_rule_settings.push({
      id: newId(), org_id: DEMO_ORG_ID, rule_key: r.key, enabled: null, reason: null,
      default_owner_id: r.category === 'tax_return' ? DEMO_USERS.reviewer.id : DEMO_USERS.preparer.id,
      default_reviewer_id: r.category === 'tds' ? DEMO_USERS.ca.id : r.category === 'tax_return' ? DEMO_USERS.owner.id : DEMO_USERS.reviewer.id,
    });
  }
  const facts = buildFacts(entity, d.headcount_snapshots, d.entity_facts[0], d.locations);
  d.org_settings.push({ id: newId(), org_id: DEMO_ORG_ID, reminder_offsets: [7, 3, 1, 0], digest_enabled: true, created_at: ts });

  const obligations = planObligations({ orgId: DEMO_ORG_ID, entity, rules: d.rules, facts, settings: d.org_rule_settings, extensions: [], today });

  // ---- Give the demo realistic history ----
  const t = parseDate(today);
  const prev = addMonths(t.y, t.m, -1);
  const prevLabel = monthlyPeriod(prev.y, prev.m).label; // e.g. '2026-11'
  const audit: AuditEntry[] = [];
  const fileRows: ObligationFile[] = [];
  const notes: Notification[] = [];
  const stamp = (date: string, hh = '11:20') => `${date}T${hh}:00+05:30`;
  const userName = (id: string | null) => Object.values(DEMO_USERS).find((u) => u.id === id)?.name ?? 'System';

  const file = (o: Obligation, onDate: string, late: boolean, verify: boolean) => {
    o.filed_on = compareDates(onDate, today) > 0 ? today : onDate;
    o.filed_by = o.owner_id;
    o.reference_no = refFor(o.rule_key, o.period_label);
    o.amount_paid = AMOUNTS[o.rule_key] ?? 0;
    o.delay_days = Math.max(0, diffDays(o.due_date, o.filed_on));
    o.status = late || o.delay_days > 0 ? 'late_filed' : 'filed';
    o.updated_at = stamp(o.filed_on);
    const fid = newId();
    fileRows.push({
      id: fid, org_id: DEMO_ORG_ID, obligation_id: o.id, storage_path: `seed/${o.id}.pdf`,
      file_name: `${o.rule_key}_${o.period_label}_challan.pdf`, mime: 'application/pdf', size: 48_211 + (hash(o.id) % 90_000),
      uploaded_by: o.owner_id ?? DEMO_USERS.preparer.id, created_at: stamp(o.filed_on),
    });
    audit.push({
      id: newId(), org_id: DEMO_ORG_ID, actor_id: o.owner_id, actor_label: userName(o.owner_id), entity_type: 'obligation', entity_id: o.id,
      action: o.status === 'late_filed' ? 'obligation.late_filed' : 'obligation.filed',
      before: { status: 'upcoming' }, after: { status: o.status, reference_no: o.reference_no, filed_on: o.filed_on }, created_at: stamp(o.filed_on),
    });
    if (verify) {
      const vOn = addDays(o.filed_on, 1) > today ? today : addDays(o.filed_on, 1);
      o.verified_by = o.reviewer_id; o.verified_on = vOn; o.locked = true;
      const before = o.status;
      o.status = 'verified';
      audit.push({
        id: newId(), org_id: DEMO_ORG_ID, actor_id: o.reviewer_id, actor_label: userName(o.reviewer_id), entity_type: 'obligation', entity_id: o.id,
        action: 'obligation.verified', before: { status: before }, after: { status: 'verified' }, created_at: stamp(vOn, '16:05'),
      });
    }
  };

  for (const o of obligations) {
    const isPrevMonth = o.period_label === prevLabel;
    if (isPrevMonth && o.rule_key === 'pf_ecr_monthly') continue; // left open → overdue once the 15th passes
    if (isPrevMonth && o.rule_key === 'pt_ka') {
      if (compareDates(o.due_date, today) >= 0) { o.status = 'in_progress'; continue; }
    }
    if (isPrevMonth && o.rule_key === 'tds_deposit_monthly') { file(o, addDays(o.due_date, -1), false, false); continue; }
    if (isPrevMonth && o.rule_key === 'esi_contribution_monthly') { file(o, addDays(o.due_date, -2), false, true); continue; }
    if (compareDates(o.due_date, today) >= 0) continue; // still upcoming
    const h = hash(o.rule_key + o.period_label);
    // A few honest late filings so the score isn't a vanity 100%.
    const lateDays = o.rule_key === 'tds_return_24q' && o.period_label.endsWith('Q2') ? 3
      : o.rule_key === 'pt_mh' && h % 4 === 0 ? 2 : 0;
    file(o, addDays(o.due_date, lateDays ? lateDays : -(1 + (h % 4))), lateDays > 0, true);
  }
  d.obligations = obligations;
  d.obligation_files = fileRows;
  d.audit_log = audit.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));

  // Reminders for everything still open; past ones count as already sent.
  const offsets = d.org_settings[0].reminder_offsets;
  for (const o of obligations) {
    if (!['upcoming', 'in_progress'].includes(o.status)) continue;
    for (const r of planReminders(o, offsets)) {
      if (compareDates(r.send_on, today) <= 0) r.sent_at = stamp(r.send_on, '07:00');
      d.reminders.push(r);
      if (r.sent_at && diffDays(r.send_on, today) <= 7) {
        const ruleTitle = d.rules.find((x) => x.key === o.rule_key)!.title;
        notes.push({
          id: newId(), org_id: DEMO_ORG_ID, user_id: o.owner_id ?? DEMO_USERS.preparer.id, obligation_id: o.id, kind: `reminder.${r.kind}`,
          title: r.kind === 'overdue' ? `${ruleTitle} (${o.period_label}) is overdue` : `${ruleTitle} (${o.period_label}) is due ${r.kind === 'due' ? 'today' : `in ${r.kind.slice(1)} days`}`,
          body: `Due ${o.due_date}. Mark it filed with the challan or acknowledgement once done.`, read_at: null, emailed: false,
          created_at: stamp(r.send_on, '07:00'),
        });
      }
    }
  }
  d.notifications = notes;
  d.obligation_comments.push(...obligations.filter((o) => o.period_label === prevLabel && o.rule_key === 'pf_ecr_monthly').map((o) => ({
    id: newId(), org_id: DEMO_ORG_ID, obligation_id: o.id, user_id: DEMO_USERS.preparer.id,
    body: 'Waiting on the final attendance from the Pune site before generating the ECR.', created_at: stamp(addDays(o.due_date, -2), '18:40'),
  })));
  return d;
}
