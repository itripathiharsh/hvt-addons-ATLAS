// Referral bonus rules: amount by department/level, payable after probation, capped per employee
// per Indian financial year (1 April – 31 March).

import type { BonusRule, Referral, ReferralStatus } from '../types';
import { addDays, isoDay } from './attribution';

/** The most specific matching rule wins: department+level > department > level > default. */
export function pickBonusRule(
  rules: BonusRule[],
  job: { department: string | null; level: string | null },
): BonusRule | null {
  const eq = (a: string | null, b: string | null) =>
    !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
  const scored = rules
    .map((r) => {
      if (r.department && !eq(r.department, job.department)) return null;
      if (r.level && !eq(r.level, job.level)) return null;
      const score = (r.department ? 2 : 0) + (r.level ? 1 : 0);
      return { r, score };
    })
    .filter((x): x is { r: BonusRule; score: number } => x !== null)
    .sort((a, b) => b.score - a.score || b.r.amount_inr - a.r.amount_inr);
  return scored[0]?.r ?? null;
}

/** Indian financial year that contains `date`, e.g. 2026-12-16 → { start: 2026-04-01, end: 2027-03-31, label: 'FY 2026-27' }. */
export function financialYear(date: Date): { start: string; end: string; label: string } {
  const y = date.getUTCFullYear();
  const startYear = date.getUTCMonth() >= 3 ? y : y - 1;
  return {
    start: `${startYear}-04-01`,
    end: `${startYear + 1}-03-31`,
    label: `FY ${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`,
  };
}

const COUNTS_TOWARDS_CAP: ReferralStatus[] = ['bonus_pending', 'bonus_paid'];

export interface BonusDecision {
  eligible: boolean;
  amount: number;
  payableOn: string | null;
  reason: 'ok' | 'no_rule' | 'cap_reached' | 'capped' | 'not_hired';
  rule: BonusRule | null;
}

/**
 * Work out the bonus when a referred candidate is hired on `hiredOn`.
 * `otherReferrals` are the referrer's other referrals, used for the per-FY cap.
 */
export function bonusOnHire(args: {
  rules: BonusRule[];
  job: { department: string | null; level: string | null };
  hiredOn: Date;
  referrerId: string;
  otherReferrals: Referral[];
}): BonusDecision {
  const rule = pickBonusRule(args.rules, args.job);
  if (!rule || rule.amount_inr <= 0) {
    return { eligible: false, amount: 0, payableOn: null, reason: 'no_rule', rule };
  }
  const payableOn = isoDay(addDays(args.hiredOn, rule.probation_days));
  if (rule.cap_per_employee == null) {
    return { eligible: true, amount: rule.amount_inr, payableOn, reason: 'ok', rule };
  }
  const fy = financialYear(args.hiredOn);
  const used = args.otherReferrals
    .filter((r) => r.referrer_id === args.referrerId)
    .filter((r) => COUNTS_TOWARDS_CAP.includes(r.status))
    .filter((r) => r.hired_on && r.hired_on >= fy.start && r.hired_on <= fy.end)
    .reduce((sum, r) => sum + (r.bonus_amount ?? 0), 0);
  const remaining = rule.cap_per_employee - used;
  if (remaining <= 0) {
    return { eligible: false, amount: 0, payableOn: null, reason: 'cap_reached', rule };
  }
  if (remaining < rule.amount_inr) {
    return { eligible: true, amount: remaining, payableOn, reason: 'capped', rule };
  }
  return { eligible: true, amount: rule.amount_inr, payableOn, reason: 'ok', rule };
}

/** A pending bonus is due once its payable date has arrived. */
export function isBonusDue(referral: Pick<Referral, 'status' | 'bonus_payable_on'>, now: Date): boolean {
  return (
    referral.status === 'bonus_pending' &&
    !!referral.bonus_payable_on &&
    referral.bonus_payable_on <= isoDay(now)
  );
}

/** Days left until a pending bonus becomes payable (0 when due). */
export function daysUntilPayable(payableOn: string, now: Date): number {
  const diff = Date.parse(payableOn + 'T00:00:00Z') - Date.parse(isoDay(now) + 'T00:00:00Z');
  return Math.max(0, Math.round(diff / 86_400_000));
}
