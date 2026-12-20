import { describe, expect, it } from 'vitest';
import { bonusOnHire, daysUntilPayable, financialYear, isBonusDue, pickBonusRule } from '@/lib/domain/bonus';
import type { BonusRule, Referral } from '@/lib/types';

const rule = (p: Partial<BonusRule>): BonusRule => ({
  id: p.id ?? Math.random().toString(36),
  org_id: 'org',
  department: null,
  level: null,
  amount_inr: 40000,
  probation_days: 90,
  cap_per_employee: null,
  created_at: '2026-01-01T00:00:00Z',
  ...p,
});

const RULES = [
  rule({ id: 'default', amount_inr: 40000 }),
  rule({ id: 'eng', department: 'Engineering', amount_inr: 75000 }),
  rule({ id: 'eng-senior', department: 'Engineering', level: 'Senior', amount_inr: 100000 }),
  rule({ id: 'lead', level: 'Lead', amount_inr: 60000 }),
];

const paid = (amount: number, hiredOn: string, status: Referral['status'] = 'bonus_paid'): Referral => ({
  id: Math.random().toString(36),
  org_id: 'org',
  job_id: null,
  referrer_id: 'ananya',
  link_id: null,
  candidate_email: 'x@example.com',
  candidate_name: 'X',
  applicant_id: null,
  note: null,
  resume_path: null,
  status,
  credited_until: '2027-01-01',
  bonus_amount: amount,
  hired_on: hiredOn,
  bonus_payable_on: null,
  bonus_due_notified_at: null,
  paid_on: null,
  created_at: '2026-05-01T00:00:00Z',
  updated_at: '2026-05-01T00:00:00Z',
});

describe('picking a bonus rule', () => {
  it('prefers department + level over department over default', () => {
    expect(pickBonusRule(RULES, { department: 'Engineering', level: 'Senior' })?.id).toBe('eng-senior');
    expect(pickBonusRule(RULES, { department: 'engineering', level: 'Mid' })?.id).toBe('eng');
    expect(pickBonusRule(RULES, { department: 'Design', level: 'Lead' })?.id).toBe('lead');
    expect(pickBonusRule(RULES, { department: 'Design', level: null })?.id).toBe('default');
  });

  it('returns null when nothing matches', () => {
    expect(pickBonusRule([rule({ department: 'Sales' })], { department: 'Design', level: null })).toBeNull();
  });
});

describe('Indian financial year', () => {
  it('runs April to March', () => {
    expect(financialYear(new Date('2026-12-16T00:00:00Z'))).toEqual({ start: '2026-04-01', end: '2027-03-31', label: 'FY 2026-27' });
    expect(financialYear(new Date('2027-02-10T00:00:00Z')).label).toBe('FY 2026-27');
    expect(financialYear(new Date('2027-04-01T00:00:00Z')).label).toBe('FY 2027-28');
  });
});

describe('bonus eligibility on hire', () => {
  const hiredOn = new Date('2026-12-16T09:00:00Z');

  it('is payable after the probation days', () => {
    const d = bonusOnHire({ rules: RULES, job: { department: 'Engineering', level: 'Senior' }, hiredOn, referrerId: 'ananya', otherReferrals: [] });
    expect(d).toMatchObject({ eligible: true, amount: 100000, payableOn: '2027-03-16', reason: 'ok' });
  });

  it('is not eligible without a rule', () => {
    const d = bonusOnHire({ rules: [], job: { department: 'Design', level: null }, hiredOn, referrerId: 'ananya', otherReferrals: [] });
    expect(d).toMatchObject({ eligible: false, amount: 0, reason: 'no_rule', payableOn: null });
  });

  it('pays only what is left under the yearly cap', () => {
    const capped = [rule({ amount_inr: 75000, cap_per_employee: 200000 })];
    const others = [paid(75000, '2026-06-01'), paid(75000, '2026-09-01', 'bonus_pending')];
    const d = bonusOnHire({ rules: capped, job: { department: null, level: null }, hiredOn, referrerId: 'ananya', otherReferrals: others });
    expect(d).toMatchObject({ eligible: true, amount: 50000, reason: 'capped' });
  });

  it('stops paying once the cap is reached', () => {
    const capped = [rule({ amount_inr: 75000, cap_per_employee: 150000 })];
    const others = [paid(75000, '2026-06-01'), paid(75000, '2026-09-01')];
    const d = bonusOnHire({ rules: capped, job: { department: null, level: null }, hiredOn, referrerId: 'ananya', otherReferrals: others });
    expect(d).toMatchObject({ eligible: false, amount: 0, reason: 'cap_reached' });
  });

  it('resets the cap each financial year and ignores other referrers', () => {
    const capped = [rule({ amount_inr: 75000, cap_per_employee: 75000 })];
    const lastYear = paid(75000, '2026-03-20');
    const someoneElse = { ...paid(75000, '2026-06-01'), referrer_id: 'rohan' };
    const d = bonusOnHire({ rules: capped, job: { department: null, level: null }, hiredOn, referrerId: 'ananya', otherReferrals: [lastYear, someoneElse] });
    expect(d).toMatchObject({ eligible: true, amount: 75000 });
  });

  it('does not count not-selected referrals against the cap', () => {
    const capped = [rule({ amount_inr: 75000, cap_per_employee: 75000 })];
    const d = bonusOnHire({ rules: capped, job: { department: null, level: null }, hiredOn, referrerId: 'ananya', otherReferrals: [paid(75000, '2026-06-01', 'not_selected')] });
    expect(d.eligible).toBe(true);
  });
});

describe('when a pending bonus becomes due', () => {
  it('is due on or after the payable date', () => {
    expect(isBonusDue({ status: 'bonus_pending', bonus_payable_on: '2026-12-16' }, new Date('2026-12-16T23:00:00Z'))).toBe(true);
    expect(isBonusDue({ status: 'bonus_pending', bonus_payable_on: '2026-12-17' }, new Date('2026-12-16T23:00:00Z'))).toBe(false);
    expect(isBonusDue({ status: 'bonus_paid', bonus_payable_on: '2026-01-01' }, new Date('2026-12-16T00:00:00Z'))).toBe(false);
  });

  it('counts the days left', () => {
    expect(daysUntilPayable('2027-03-16', new Date('2026-12-16T10:00:00Z'))).toBe(90);
    expect(daysUntilPayable('2026-12-01', new Date('2026-12-16T10:00:00Z'))).toBe(0);
  });
});
