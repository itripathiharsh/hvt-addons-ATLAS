import { describe, expect, it } from 'vitest';
import { isApplicable, stateScopeOk, type Facts } from '../src/lib/engine/rules';
import { STARTER_RULES } from '../src/lib/engine/starter-pack';

const base: Facts = {
  headcount_total: 53, esi_eligible: 12, by_state: { KA: 41, MH: 12 },
  has_tan: true, deducts_tds_salary: true, deducts_tds_non_salary: true,
  entity_type: 'pvt_ltd', expects_tax_liability: true,
};
const byKey = (k: string) => STARTER_RULES.find((r) => r.key === k)!;

describe('isApplicable', () => {
  it('ESI applies with 12 low-wage staff and 53 total, and says why', () => {
    const r = isApplicable(byKey('esi_contribution_monthly'), base);
    expect(r.applies).toBe(true);
    expect(r.reason).toContain('12 employees earning ≤ ₹21,000/month');
  });

  it('ESI does not apply to a company with 8 staff', () => {
    const r = isApplicable(byKey('esi_contribution_monthly'), { ...base, headcount_total: 8, esi_eligible: 8 });
    expect(r.applies).toBe(false);
    expect(r.reason).toContain('doesn’t apply');
    expect(r.reason).toContain('8 employees in total');
  });

  it('ESI does not apply when nobody is under the wage ceiling', () => {
    expect(isApplicable(byKey('esi_contribution_monthly'), { ...base, esi_eligible: 0 }).applies).toBe(false);
  });

  it('PF threshold is inclusive at 20', () => {
    const pf = byKey('pf_ecr_monthly');
    expect(isApplicable(pf, { ...base, headcount_total: 20 }).applies).toBe(true);
    expect(isApplicable(pf, { ...base, headcount_total: 19 }).applies).toBe(false);
  });

  it('PF applies to a voluntarily registered establishment under 20', () => {
    expect(isApplicable(byKey('pf_ecr_monthly'), { ...base, headcount_total: 12, pf_registered: true }).applies).toBe(true);
  });

  it('state rules follow staff by state', () => {
    const ka = byKey('pt_ka');
    expect(isApplicable(ka, base).applies).toBe(true);
    expect(isApplicable(ka, base).reason).toContain('41 staff in Karnataka');
    const r = isApplicable(ka, { ...base, by_state: { MH: 53 } });
    expect(r.applies).toBe(false);
    expect(r.reason).toContain('no staff in Karnataka');
    expect(stateScopeOk(ka, { ...base, by_state: { MH: 53 } })).toBe(false);
  });

  it('Tamil Nadu PT does not apply to the demo company', () => {
    expect(isApplicable(byKey('pt_tn'), base).applies).toBe(false);
  });

  it('TDS rules need a TAN', () => {
    expect(isApplicable(byKey('tds_deposit_monthly'), { ...base, has_tan: false }).applies).toBe(false);
    expect(isApplicable(byKey('tds_return_24q'), { ...base, deducts_tds_salary: false }).applies).toBe(false);
  });

  it('an empty condition applies to everyone', () => {
    expect(isApplicable({ title: 'X', applies_when: {} }, base).applies).toBe(true);
    expect(isApplicable({ title: 'X', applies_when: null }, base).applies).toBe(true);
  });

  it('`any` needs at least one condition true', () => {
    const rule = { title: 'Y', applies_when: { any: [{ fact: 'has_staff_in_state' as const, state: 'TN' }, { fact: 'has_staff_in_state' as const, state: 'MH' }] } };
    expect(isApplicable(rule, base).applies).toBe(true);
    expect(isApplicable(rule, { ...base, by_state: { KA: 1 } }).applies).toBe(false);
  });

  it('numeric comparisons never pass on a missing fact', () => {
    const rule = { title: 'Z', applies_when: { all: [{ fact: 'unknown_fact', op: '>=' as const, value: 1 }] } };
    expect(isApplicable(rule, base).applies).toBe(false);
  });

  it('the demo company gets exactly these applicable starter rules', () => {
    const applicable = STARTER_RULES.filter((r) => stateScopeOk(r, base) && isApplicable(r, base).applies);
    expect(applicable.map((r) => r.key).sort()).toEqual([
      'advance_tax', 'esi_contribution_monthly', 'form16_issue', 'lwf_ka', 'lwf_mh', 'pf_ecr_monthly',
      'posh_annual_report', 'pt_ka', 'pt_mh', 'shops_est_ka', 'shops_est_mh',
      'tds_deposit_monthly', 'tds_return_24q', 'tds_return_26q',
    ].sort());
  });
});

describe('reason wording (shown in the wizard)', () => {
  it('reads as a sentence: "ESI applies because you have 12 employees earning ≤ ₹21,000/month"', () => {
    const r = isApplicable(byKey('esi_contribution_monthly'), base);
    expect(r.reason).toBe('ESI contribution applies because you have 12 employees earning ≤ ₹21,000/month and you have 53 employees in total (the threshold is 10).');
  });
  it('PF names the 20-employee threshold', () => {
    expect(isApplicable(byKey('pf_ecr_monthly'), base).reason).toBe('EPF contribution + ECR applies because you have 53 employees in total (the threshold is 20).');
  });
  it('never falls back to a raw fact name', () => {
    const facts = { ...base, pf_registered: false, bonus_act_covered: false };
    for (const r of STARTER_RULES) {
      expect(isApplicable(r, facts).reason, r.key).not.toMatch(/_[a-z]+ is /);
    }
    expect(isApplicable(byKey('bonus_annual_return'), facts).reason).toContain('you are not covered by the Payment of Bonus Act');
  });
});
