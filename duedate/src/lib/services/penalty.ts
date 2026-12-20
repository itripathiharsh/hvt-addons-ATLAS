/** Penalty & interest ESTIMATE from the rule's penalty fields (spec §3.7). Never hard-coded. Pure. */
import { diffDays, type ISODate } from '../dates';
import type { Penalty } from '../engine/starter-pack';

export function estimatePenalty(
  penalty: Penalty | null,
  o: { due_date: ISODate; filed_on: string | null; amount_paid: number | null },
  today: ISODate,
): { days_late: number; interest: number | null; late_fee: number | null; note: string } | null {
  if (!penalty) return null;
  const until = o.filed_on ?? today;
  const days = diffDays(o.due_date, until);
  if (days <= 0) return null;
  const months = Math.ceil(days / 30); // "month or part of a month"
  const interest = penalty.interest_pct_per_month && o.amount_paid !== null && o.amount_paid !== undefined
    ? Math.round(o.amount_paid * (penalty.interest_pct_per_month / 100) * months)
    : null;
  let late_fee = penalty.late_fee_per_day ? penalty.late_fee_per_day * days : null;
  if (late_fee !== null && o.amount_paid !== null && o.amount_paid !== undefined) late_fee = Math.min(late_fee, o.amount_paid);
  return { days_late: days, interest, late_fee, note: penalty.note };
}

export const inr = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
