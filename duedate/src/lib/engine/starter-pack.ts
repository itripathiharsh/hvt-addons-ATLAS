/**
 * Starter rule pack (spec §7). This is seed DATA, not logic.
 *
 * IMPORTANT: none of these rules has been checked against the official source.
 * `verified_on` is null on purpose and the UI shows every rule as
 * "To verify — check the official source". Set verified_on only after a person
 * has checked the rule against the source_url.
 */
import type { AppliesWhen, Category, DueRule, Frequency } from './rules';

export interface Penalty {
  /** simple interest, % per month or part month, on the amount paid late */
  interest_pct_per_month?: number;
  /** flat late fee per day */
  late_fee_per_day?: number;
  /** human note shown next to the estimate */
  note: string;
}

export interface StarterRule {
  pack_key: 'payroll_labour' | 'direct_tax';
  key: string;
  title: string;
  authority: string;
  category: Category;
  state_code: string | null;
  frequency: Frequency;
  due_rule: DueRule;
  applies_when: AppliesWhen;
  form_name: string;
  portal_url: string;
  penalty: Penalty | null;
  notes: string;
  source_url: string;
  verified_on: string | null;
}

export const RULE_PACKS = [
  { key: 'payroll_labour', name: 'Payroll & labour' },
  { key: 'direct_tax', name: 'Direct tax' },
  { key: 'gst', name: 'GST (later)' },
  { key: 'roc', name: 'Corporate / ROC (later)' },
] as const;

export const STARTER_RULES: StarterRule[] = [
  {
    pack_key: 'payroll_labour', key: 'pf_ecr_monthly', title: 'EPF contribution + ECR', authority: 'EPFO', category: 'pf',
    state_code: null, frequency: 'monthly',
    due_rule: { type: 'day_of_next_month', day: 15 },
    applies_when: { any: [{ fact: 'headcount_total', op: '>=', value: 20 }, { fact: 'pf_registered', op: '=', value: true }] },
    form_name: 'ECR (Electronic Challan cum Return)', portal_url: 'https://unifiedportal-emp.epfindia.gov.in',
    penalty: { interest_pct_per_month: 1, note: 'Interest under s.7Q plus possible damages under s.14B (rate on the rule; to verify).' },
    notes: 'Generally applies to establishments with 20+ employees, or those registered voluntarily.',
    source_url: 'https://www.epfindia.gov.in', verified_on: null,
  },
  {
    pack_key: 'payroll_labour', key: 'esi_contribution_monthly', title: 'ESI contribution', authority: 'ESIC', category: 'esi',
    state_code: null, frequency: 'monthly',
    due_rule: { type: 'day_of_next_month', day: 15 },
    applies_when: { all: [{ fact: 'esi_eligible', op: '>=', value: 1 }, { fact: 'headcount_total', op: '>=', value: 10 }] },
    form_name: 'ESI challan', portal_url: 'https://www.esic.gov.in',
    penalty: { interest_pct_per_month: 1, note: 'Interest on late contribution, plus possible damages (to verify).' },
    notes: 'Covers employees at or under the ESI wage ceiling (₹21,000/month at the time of writing — verify).',
    source_url: 'https://www.esic.gov.in', verified_on: null,
  },
  {
    pack_key: 'direct_tax', key: 'tds_deposit_monthly', title: 'TDS deposit (salary and other)', authority: 'CBDT', category: 'tds',
    state_code: null, frequency: 'monthly',
    due_rule: { type: 'day_of_next_month', day: 7, exceptions: [{ period_month: 3, date: '04-30' }] },
    applies_when: { all: [{ fact: 'has_tan', op: '=', value: true }] },
    form_name: 'Challan ITNS 281', portal_url: 'https://www.incometax.gov.in',
    penalty: { interest_pct_per_month: 1.5, note: 'Interest for late deposit after deduction (to verify).' },
    notes: 'March deductions follow a later date (30 April).',
    source_url: 'https://www.incometax.gov.in', verified_on: null,
  },
  {
    pack_key: 'direct_tax', key: 'tds_return_24q', title: 'TDS return on salaries (24Q)', authority: 'CBDT / TRACES', category: 'tds',
    state_code: null, frequency: 'quarterly',
    due_rule: { type: 'quarter_end_offset', quarters: { Q1: '07-31', Q2: '10-31', Q3: '01-31', Q4: '05-31' } },
    applies_when: { all: [{ fact: 'has_tan', op: '=', value: true }, { fact: 'deducts_tds_salary', op: '=', value: true }] },
    form_name: 'Form 24Q', portal_url: 'https://www.tdscpc.gov.in',
    penalty: { late_fee_per_day: 200, note: 'Late fee per day, capped at the TDS amount (to verify).' },
    notes: '', source_url: 'https://www.incometax.gov.in', verified_on: null,
  },
  {
    pack_key: 'direct_tax', key: 'tds_return_26q', title: 'TDS return, non-salary (26Q)', authority: 'CBDT / TRACES', category: 'tds',
    state_code: null, frequency: 'quarterly',
    due_rule: { type: 'quarter_end_offset', quarters: { Q1: '07-31', Q2: '10-31', Q3: '01-31', Q4: '05-31' } },
    applies_when: { all: [{ fact: 'has_tan', op: '=', value: true }, { fact: 'deducts_tds_non_salary', op: '=', value: true }] },
    form_name: 'Form 26Q', portal_url: 'https://www.tdscpc.gov.in',
    penalty: { late_fee_per_day: 200, note: 'Late fee per day, capped at the TDS amount (to verify).' },
    notes: '', source_url: 'https://www.incometax.gov.in', verified_on: null,
  },
  {
    pack_key: 'direct_tax', key: 'form16_issue', title: 'Issue Form 16 to employees', authority: 'CBDT', category: 'tds',
    state_code: null, frequency: 'annual',
    due_rule: { type: 'fixed_annual', date: '06-15' },
    applies_when: { all: [{ fact: 'deducts_tds_salary', op: '=', value: true }] },
    form_name: 'Form 16', portal_url: 'https://www.tdscpc.gov.in',
    penalty: { late_fee_per_day: 100, note: 'Penalty per day of delay per certificate (to verify).' },
    notes: 'Issued for the financial year just ended.', source_url: 'https://www.incometax.gov.in', verified_on: null,
  },
  {
    pack_key: 'direct_tax', key: 'advance_tax', title: 'Advance tax instalment', authority: 'CBDT', category: 'tax_return',
    state_code: null, frequency: 'quarterly',
    due_rule: { type: 'quarter_end_offset', anchor: 'period_start', quarters: { Q1: '06-15', Q2: '09-15', Q3: '12-15', Q4: '03-15' } },
    applies_when: { all: [{ fact: 'expects_tax_liability', op: '=', value: true }] },
    form_name: 'Challan ITNS 280', portal_url: 'https://www.incometax.gov.in',
    penalty: { interest_pct_per_month: 1, note: 'Interest for deferment of instalments (to verify).' },
    notes: 'Instalments fall inside the quarter.', source_url: 'https://www.incometax.gov.in', verified_on: null,
  },
  // ---- Professional tax (one rule per state) ----
  {
    pack_key: 'payroll_labour', key: 'pt_ka', title: 'Professional tax — Karnataka', authority: 'Karnataka Commercial Taxes', category: 'pt',
    state_code: 'KA', frequency: 'monthly',
    due_rule: { type: 'day_of_next_month', day: 20 },
    applies_when: { all: [{ fact: 'has_staff_in_state', state: 'KA' }] },
    form_name: 'PT payment + Form 5 (to verify)', portal_url: 'https://pt.kar.nic.in',
    penalty: { interest_pct_per_month: 1.25, note: 'Interest and penalty on late payment (to verify).' },
    notes: '', source_url: 'https://pt.kar.nic.in', verified_on: null,
  },
  {
    pack_key: 'payroll_labour', key: 'pt_mh', title: 'Professional tax — Maharashtra', authority: 'Maharashtra GST Dept', category: 'pt',
    state_code: 'MH', frequency: 'monthly',
    due_rule: { type: 'day_of_next_month', day: 'last' },
    applies_when: { all: [{ fact: 'has_staff_in_state', state: 'MH' }] },
    form_name: 'PTRC return', portal_url: 'https://mahagst.gov.in',
    penalty: { interest_pct_per_month: 1.25, note: 'Interest on late payment plus late fee on the return (to verify).' },
    notes: 'Return frequency depends on the previous year’s liability (monthly vs annual) — check which applies to you.',
    source_url: 'https://mahagst.gov.in', verified_on: null,
  },
  {
    pack_key: 'payroll_labour', key: 'pt_tn', title: 'Professional tax — Tamil Nadu', authority: 'Local body (e.g. Greater Chennai Corporation)', category: 'pt',
    state_code: 'TN', frequency: 'half_yearly',
    due_rule: { type: 'half_yearly', dates: ['09-30', '03-31'] },
    applies_when: { all: [{ fact: 'has_staff_in_state', state: 'TN' }] },
    form_name: 'Half-yearly PT', portal_url: 'https://chennaicorporation.gov.in',
    penalty: null,
    notes: 'Collected by the local body; dates can differ by municipality.',
    source_url: 'https://chennaicorporation.gov.in', verified_on: null,
  },
  // ---- Labour welfare fund ----
  {
    pack_key: 'payroll_labour', key: 'lwf_ka', title: 'Labour welfare fund — Karnataka', authority: 'Karnataka Labour Welfare Board', category: 'lwf',
    state_code: 'KA', frequency: 'annual',
    due_rule: { type: 'fixed_annual', date: '01-15', anchor: 'period_start' },
    applies_when: { all: [{ fact: 'has_staff_in_state', state: 'KA' }] },
    form_name: 'Form D', portal_url: 'https://klwb.karnataka.gov.in',
    penalty: null, notes: 'Annual contribution for the calendar year.',
    source_url: 'https://klwb.karnataka.gov.in', verified_on: null,
  },
  {
    pack_key: 'payroll_labour', key: 'lwf_mh', title: 'Labour welfare fund — Maharashtra', authority: 'Maharashtra Labour Welfare Board', category: 'lwf',
    state_code: 'MH', frequency: 'half_yearly',
    due_rule: { type: 'half_yearly', dates: ['07-15', '01-15'] },
    applies_when: { all: [{ fact: 'has_staff_in_state', state: 'MH' }] },
    form_name: 'Form A-1', portal_url: 'https://mlwb.in',
    penalty: null, notes: 'June and December contributions.',
    source_url: 'https://mlwb.in', verified_on: null,
  },
  // ---- Shops & establishments (event-driven) ----
  {
    pack_key: 'payroll_labour', key: 'shops_est_ka', title: 'Shops & Establishment registration — Karnataka', authority: 'Karnataka Labour Dept', category: 'renewal',
    state_code: 'KA', frequency: 'event',
    due_rule: { type: 'event' },
    applies_when: { all: [{ fact: 'has_office_in_state', state: 'KA' }] },
    form_name: 'Registration / renewal', portal_url: 'https://labour.karnataka.gov.in',
    penalty: null, notes: 'Track the expiry date of your certificate; some states issue lifetime registrations.',
    source_url: 'https://labour.karnataka.gov.in', verified_on: null,
  },
  {
    pack_key: 'payroll_labour', key: 'shops_est_mh', title: 'Shops & Establishment registration — Maharashtra', authority: 'Maharashtra Labour Dept', category: 'renewal',
    state_code: 'MH', frequency: 'event',
    due_rule: { type: 'event' },
    applies_when: { all: [{ fact: 'has_office_in_state', state: 'MH' }] },
    form_name: 'Registration / intimation', portal_url: 'https://mahakamgar.maharashtra.gov.in',
    penalty: null, notes: 'Track your certificate; renewal rules vary.',
    source_url: 'https://mahakamgar.maharashtra.gov.in', verified_on: null,
  },
  // ---- Annual labour filings ----
  {
    pack_key: 'payroll_labour', key: 'posh_annual_report', title: 'POSH annual report', authority: 'District Officer (Ministry of WCD / state rules)', category: 'other',
    state_code: null, frequency: 'annual',
    due_rule: { type: 'fixed_annual', date: '01-31', anchor: 'period_start' },
    applies_when: { all: [{ fact: 'headcount_total', op: '>=', value: 10 }] },
    form_name: 'Annual report of the Internal Committee', portal_url: 'https://shebox.wcd.gov.in',
    penalty: null,
    notes: 'Commonly by calendar-year end plus a state-specific window. The date here is a placeholder to check.',
    source_url: 'https://wcd.gov.in', verified_on: null,
  },
  {
    pack_key: 'payroll_labour', key: 'bonus_annual_return', title: 'Payment of Bonus annual return', authority: 'Labour Dept', category: 'other',
    state_code: null, frequency: 'event',
    due_rule: { type: 'event' },
    applies_when: { all: [{ fact: 'bonus_act_covered', op: '=', value: true }] },
    form_name: 'Form D (to verify)', portal_url: 'https://labour.gov.in',
    penalty: null, notes: 'Check the current rule: timing depends on when bonus is paid, and the Code on Wages changes this.',
    source_url: 'https://labour.gov.in', verified_on: null,
  },
];

/** States where there is no professional tax, so we can say so clearly. */
export const NO_PT_STATES: Record<string, string> = { DL: 'Delhi', UP: 'Uttar Pradesh' };

export const CATEGORY_LABELS: Record<Category, string> = {
  pf: 'PF', esi: 'ESI', tds: 'TDS', pt: 'Professional tax', lwf: 'Labour welfare', tax_return: 'Income tax', renewal: 'Renewal', other: 'Labour filings',
};
