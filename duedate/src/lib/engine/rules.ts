/**
 * The heart of Duedate: rules are data, and these pure functions turn a rule
 * into dated obligations. No deadline is hard-coded anywhere else.
 *
 * Period labels (FY = Indian financial year, April–March; "2026" = FY2026-27):
 *   monthly      '2026-11'      → November 2026
 *   quarterly    '2026-Q3'      → Q3 of FY2026-27 = Oct–Dec 2026  ('2026-Q4' = Jan–Mar 2027)
 *   half_yearly  '2026-H1'      → Apr–Sep 2026                     ('2026-H2' = Oct 2026–Mar 2027)
 *   annual       'FY2026-27'    → Apr 2026–Mar 2027
 */
import {
  type ISODate, addMonths, daysInMonth, makeDate, makeDateClamped, parseDate, fyLabel, monthShort,
} from '../dates';

export type Frequency = 'monthly' | 'quarterly' | 'half_yearly' | 'annual' | 'event';
export type Category = 'pf' | 'esi' | 'tds' | 'pt' | 'lwf' | 'tax_return' | 'renewal' | 'other';

/** 'MM-DD' month/day without a year. */
export type MonthDay = string;

export type DueRule =
  /** The Nth day of the month after the period ends. day 31 / 'last' clamps to month end. */
  | { type: 'day_of_next_month'; day: number | 'last'; exceptions?: { period_month: number; date: MonthDay }[] }
  /** Per-quarter MM-DD; resolves to the first such date after the period ends (or on/after it starts). */
  | { type: 'quarter_end_offset'; quarters: Record<'Q1' | 'Q2' | 'Q3' | 'Q4', MonthDay>; anchor?: Anchor }
  /** One MM-DD per financial year; default: first such date after the FY ends. */
  | { type: 'fixed_annual'; date: MonthDay; anchor?: Anchor }
  /** [H1 date, H2 date]; default: first such date on/after the half-year starts. */
  | { type: 'half_yearly'; dates: [MonthDay, MonthDay]; anchor?: Anchor }
  /** Event-driven (registration, renewal on expiry): no generated dates. */
  | { type: 'event' };

/** period_end → first occurrence strictly after the period's last day; period_start → on/after its first day. */
export type Anchor = 'period_end' | 'period_start';

export interface Period {
  label: string;
  frequency: Exclude<Frequency, 'event'>;
  start: ISODate;
  end: ISODate;
  fyStartYear: number;
  /** calendar month 1..12 of the period's last month */
  endMonth: number;
  quarter?: 1 | 2 | 3 | 4;
  half?: 1 | 2;
  display: string;
}

export interface RuleLike {
  key: string;
  frequency: Frequency;
  due_rule: DueRule;
}

// ---------------------------------------------------------------------------
// Periods
// ---------------------------------------------------------------------------

/** FY quarter n (1..4) covers these calendar months. */
function quarterMonths(fy: number, q: number): { start: { y: number; m: number }; end: { y: number; m: number } } {
  const start = addMonths(fy, 4, (q - 1) * 3);
  const end = addMonths(start.y, start.m, 2);
  return { start, end };
}

export function monthlyPeriod(y: number, m: number): Period {
  const fy = m >= 4 ? y : y - 1;
  return {
    label: `${y}-${String(m).padStart(2, '0')}`,
    frequency: 'monthly',
    start: makeDate(y, m, 1),
    end: makeDate(y, m, daysInMonth(y, m)),
    fyStartYear: fy,
    endMonth: m,
    display: `${monthShort(m)} ${y}`,
  };
}

export function quarterlyPeriod(fy: number, q: 1 | 2 | 3 | 4): Period {
  const { start, end } = quarterMonths(fy, q);
  return {
    label: `${fy}-Q${q}`,
    frequency: 'quarterly',
    start: makeDate(start.y, start.m, 1),
    end: makeDate(end.y, end.m, daysInMonth(end.y, end.m)),
    fyStartYear: fy,
    endMonth: end.m,
    quarter: q,
    display: `Q${q} ${fyLabel(fy)} (${monthShort(start.m)}–${monthShort(end.m)} ${end.y})`,
  };
}

export function halfYearlyPeriod(fy: number, h: 1 | 2): Period {
  const start = addMonths(fy, 4, (h - 1) * 6);
  const end = addMonths(start.y, start.m, 5);
  return {
    label: `${fy}-H${h}`,
    frequency: 'half_yearly',
    start: makeDate(start.y, start.m, 1),
    end: makeDate(end.y, end.m, daysInMonth(end.y, end.m)),
    fyStartYear: fy,
    endMonth: end.m,
    half: h,
    display: `H${h} ${fyLabel(fy)} (${monthShort(start.m)} ${start.y}–${monthShort(end.m)} ${end.y})`,
  };
}

export function annualPeriod(fy: number): Period {
  return {
    label: fyLabel(fy),
    frequency: 'annual',
    start: makeDate(fy, 4, 1),
    end: makeDate(fy + 1, 3, 31),
    fyStartYear: fy,
    endMonth: 3,
    display: fyLabel(fy),
  };
}

/** Every period of a frequency inside one financial year, in order. */
export function periodsForFY(frequency: Frequency, fy: number): Period[] {
  switch (frequency) {
    case 'monthly':
      return Array.from({ length: 12 }, (_, i) => {
        const { y, m } = addMonths(fy, 4, i);
        return monthlyPeriod(y, m);
      });
    case 'quarterly':
      return ([1, 2, 3, 4] as const).map((q) => quarterlyPeriod(fy, q));
    case 'half_yearly':
      return ([1, 2] as const).map((h) => halfYearlyPeriod(fy, h));
    case 'annual':
      return [annualPeriod(fy)];
    case 'event':
      return [];
  }
}

/** Rebuild a Period from its label (used by the API and extensions). */
export function periodFromLabel(label: string): Period {
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})-(\d{2})$/.exec(label))) return monthlyPeriod(+m[1], +m[2]);
  if ((m = /^(\d{4})-Q([1-4])$/.exec(label))) return quarterlyPeriod(+m[1], +m[2] as 1 | 2 | 3 | 4);
  if ((m = /^(\d{4})-H([12])$/.exec(label))) return halfYearlyPeriod(+m[1], +m[2] as 1 | 2);
  if ((m = /^FY(\d{4})-(\d{2})$/.exec(label))) return annualPeriod(+m[1]);
  throw new Error(`Unknown period label: ${label}`);
}

// ---------------------------------------------------------------------------
// computeDueDate
// ---------------------------------------------------------------------------

function parseMonthDay(md: MonthDay): { m: number; d: number } {
  const match = /^(\d{2})-(\d{2})$/.exec(md);
  if (!match) throw new Error(`Invalid MM-DD: ${md}`);
  const m = +match[1], d = +match[2];
  if (m < 1 || m > 12 || d < 1 || d > 31) throw new Error(`Invalid MM-DD: ${md}`);
  return { m, d };
}

/**
 * First occurrence of MM-DD strictly after `after` (or on/after when inclusive).
 * Days past the month's end clamp (02-29 → 28 Feb in a non-leap year).
 */
function nextMonthDay(md: MonthDay, from: ISODate, inclusive: boolean): ISODate {
  const { m, d } = parseMonthDay(md);
  const { y } = parseDate(from);
  for (const year of [y, y + 1]) {
    const candidate = makeDateClamped(year, m, d);
    if (inclusive ? candidate >= from : candidate > from) return candidate;
  }
  throw new Error('unreachable');
}

function anchored(md: MonthDay, period: Period, anchor: Anchor): ISODate {
  return anchor === 'period_start'
    ? nextMonthDay(md, period.start, true)
    : nextMonthDay(md, period.end, false);
}

/**
 * computeDueDate(rule, period) → 'YYYY-MM-DD' (IST calendar date).
 * Returns null for event-driven rules, which have no calendar due date.
 */
export function computeDueDate(rule: Pick<RuleLike, 'due_rule'>, period: Period): ISODate | null {
  const r = rule.due_rule;
  switch (r.type) {
    case 'day_of_next_month': {
      const ex = r.exceptions?.find((e) => e.period_month === period.endMonth);
      if (ex) return nextMonthDay(ex.date, period.end, false);
      const { y, m } = parseDate(period.end);
      const next = addMonths(y, m, 1);
      const day = r.day === 'last' ? 31 : r.day;
      if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error(`Invalid day: ${r.day}`);
      return makeDateClamped(next.y, next.m, day);
    }
    case 'quarter_end_offset': {
      if (!period.quarter) throw new Error(`quarter_end_offset needs a quarterly period, got ${period.label}`);
      const md = r.quarters[`Q${period.quarter}`];
      if (!md) throw new Error(`Missing date for Q${period.quarter}`);
      return anchored(md, period, r.anchor ?? 'period_end');
    }
    case 'fixed_annual':
      return anchored(r.date, period, r.anchor ?? 'period_end');
    case 'half_yearly': {
      if (!period.half) throw new Error(`half_yearly needs a half-year period, got ${period.label}`);
      return anchored(r.dates[period.half - 1], period, r.anchor ?? 'period_start');
    }
    case 'event':
      return null;
  }
}

// ---------------------------------------------------------------------------
// isApplicable
// ---------------------------------------------------------------------------

export type Op = '=' | '!=' | '>=' | '>' | '<=' | '<';

export type Condition =
  | { fact: 'has_staff_in_state'; state: string }
  | { fact: 'has_office_in_state'; state: string }
  | { fact: string; op: Op; value: number | boolean | string };

export type AppliesWhen = { all?: Condition[]; any?: Condition[] };

export interface Facts {
  headcount_total: number;
  esi_eligible: number;
  /** staff per state code */
  by_state: Record<string, number>;
  /** states with an office/branch */
  office_states?: string[];
  has_tan: boolean;
  deducts_tds_salary: boolean;
  deducts_tds_non_salary: boolean;
  entity_type: 'pvt_ltd' | 'llp' | 'partnership' | 'proprietor' | 'other';
  expects_tax_liability: boolean;
  gst_registered?: boolean;
  [k: string]: unknown;
}

export const STATE_NAMES: Record<string, string> = {
  AP: 'Andhra Pradesh', DL: 'Delhi', GJ: 'Gujarat', KA: 'Karnataka', KL: 'Kerala', MH: 'Maharashtra',
  MP: 'Madhya Pradesh', TN: 'Tamil Nadu', TS: 'Telangana', UP: 'Uttar Pradesh', WB: 'West Bengal',
  HR: 'Haryana', RJ: 'Rajasthan', PB: 'Punjab', OR: 'Odisha', AS: 'Assam', GA: 'Goa',
};

const FACT_LABELS: Record<string, (v: unknown) => string> = {
  headcount_total: (v) => `you have ${v} employee${v === 1 ? '' : 's'} in total`,
  esi_eligible: (v) => `you have ${v} employee${v === 1 ? '' : 's'} earning ≤ ₹21,000/month`,
  pf_registered: (v) => (v ? 'you are registered with EPFO' : 'you are not registered with EPFO'),
  bonus_act_covered: (v) => (v ? 'you are covered by the Payment of Bonus Act' : 'you are not covered by the Payment of Bonus Act'),
  has_tan: (v) => (v ? 'you have a TAN' : 'you have no TAN'),
  deducts_tds_salary: (v) => (v ? 'you deduct TDS on salaries' : 'you don’t deduct TDS on salaries'),
  deducts_tds_non_salary: (v) => (v ? 'you deduct TDS on non-salary payments' : 'you don’t deduct non-salary TDS'),
  expects_tax_liability: (v) => (v ? 'you expect a tax liability this year' : 'you expect no tax liability'),
  gst_registered: (v) => (v ? 'you are GST-registered' : 'you are not GST-registered'),
  entity_type: (v) => `the entity is a ${ENTITY_TYPE_LABELS[String(v)] ?? v}`,
};

export const ENTITY_TYPE_LABELS: Record<string, string> = {
  pvt_ltd: 'private limited company', llp: 'LLP', partnership: 'partnership firm', proprietor: 'proprietorship', other: 'other entity',
};

function compare(a: unknown, op: Op, b: unknown): boolean {
  switch (op) {
    case '=': return a === b;
    case '!=': return a !== b;
    case '>=': return typeof a === 'number' && typeof b === 'number' && a >= b;
    case '>': return typeof a === 'number' && typeof b === 'number' && a > b;
    case '<=': return typeof a === 'number' && typeof b === 'number' && a <= b;
    case '<': return typeof a === 'number' && typeof b === 'number' && a < b;
  }
}

function evalCondition(c: Condition, facts: Facts): { ok: boolean; text: string } {
  if (c.fact === 'has_staff_in_state' && 'state' in c) {
    const n = facts.by_state?.[c.state] ?? 0;
    const name = STATE_NAMES[c.state] ?? c.state;
    return n > 0
      ? { ok: true, text: `you have ${n} staff in ${name}` }
      : { ok: false, text: `you have no staff in ${name}` };
  }
  if (c.fact === 'has_office_in_state' && 'state' in c) {
    const name = STATE_NAMES[c.state] ?? c.state;
    const has = (facts.office_states ?? []).includes(c.state) || (facts.by_state?.[c.state] ?? 0) > 0;
    return has ? { ok: true, text: `you have an office in ${name}` } : { ok: false, text: `you have no office in ${name}` };
  }
  if (!('op' in c)) return { ok: false, text: `unknown condition` };
  const actual = facts[c.fact];
  const ok = compare(actual, c.op, c.value);
  const label = FACT_LABELS[c.fact];
  let text = label ? label(actual ?? 0) : `${c.fact} is ${String(actual)}`;
  // Name the threshold, except for "at least one", where it adds nothing.
  if (typeof c.value === 'number' && (c.op === '>=' || c.op === '>') && !(c.op === '>=' && c.value === 1)) {
    text += ` (the threshold is ${c.op === '>=' ? '' : 'more than '}${c.value})`;
  }
  return { ok, text };
}

/** isApplicable(rule, facts) → { applies, reason }. The reason is shown in the wizard. */
export function isApplicable(
  rule: { title: string; applies_when: AppliesWhen | null | undefined },
  facts: Facts,
): { applies: boolean; reason: string } {
  const aw = rule.applies_when;
  if (!aw || ((!aw.all || aw.all.length === 0) && (!aw.any || aw.any.length === 0))) {
    return { applies: true, reason: `${rule.title} applies to every organisation.` };
  }
  const all = (aw.all ?? []).map((c) => evalCondition(c, facts));
  const any = (aw.any ?? []).map((c) => evalCondition(c, facts));
  const allOk = all.every((r) => r.ok);
  const anyOk = any.length === 0 || any.some((r) => r.ok);
  const applies = allOk && anyOk;
  if (applies) {
    const parts = [...all.map((r) => r.text), ...(any.length ? [any.find((r) => r.ok)!.text] : [])];
    return { applies, reason: `${rule.title} applies because ${joinAnd(parts)}.` };
  }
  const failed = [...all.filter((r) => !r.ok).map((r) => r.text), ...(anyOk ? [] : [any.map((r) => r.text).join(' or ')])];
  return { applies, reason: `${rule.title} doesn’t apply because ${joinAnd(failed)}.` };
}

function joinAnd(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** A state-scoped rule only applies if the entity has staff in that state. */
export function stateScopeOk(rule: { state_code: string | null }, facts: Facts): boolean {
  if (!rule.state_code) return true;
  return (facts.by_state?.[rule.state_code] ?? 0) > 0 || (facts.office_states ?? []).includes(rule.state_code);
}
