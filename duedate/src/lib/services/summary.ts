/** Dashboard + API summary maths. Pure. */
import { addDays, compareDates, fyEnd, fyStart, fyStartYear, parseDate, type ISODate } from '../dates';
import { DONE, OPEN, SEVERITY, displayStatus, type DisplayStatus } from '../status';
import type { Obligation } from '../data/types';

export interface Summary {
  as_of: ISODate;
  due_this_week: number;
  overdue: number;
  filed_this_month: number;
  late_this_fy: number;
  /** % of obligations due so far this FY that were filed on time; null if none due yet */
  compliance_score: number | null;
  due_so_far: number;
  on_time: number;
}

export function computeSummary(obs: Obligation[], asOf: ISODate): Summary {
  const fy = fyStartYear(asOf);
  const from = fyStart(fy), to = fyEnd(fy);
  const weekEnd = addDays(asOf, 7);
  const { y, m } = parseDate(asOf);
  const monthPrefix = `${y}-${String(m).padStart(2, '0')}`;
  let due_this_week = 0, overdue = 0, filed_this_month = 0, late_this_fy = 0, due_so_far = 0, on_time = 0;
  for (const o of obs) {
    if (o.status === 'not_applicable' || o.status === 'skipped') continue;
    const open = OPEN.includes(o.status);
    if (open && compareDates(o.due_date, asOf) >= 0 && compareDates(o.due_date, weekEnd) <= 0) due_this_week++;
    if (open && compareDates(o.due_date, asOf) < 0) overdue++;
    if (DONE.includes(o.status) && o.filed_on?.startsWith(monthPrefix)) filed_this_month++;
    const inFy = compareDates(o.due_date, from) >= 0 && compareDates(o.due_date, to) <= 0;
    if (inFy && (o.status === 'late_filed' || (o.delay_days ?? 0) > 0)) late_this_fy++;
    if (inFy && compareDates(o.due_date, asOf) < 0) {
      due_so_far++;
      if (DONE.includes(o.status) && (o.delay_days ?? 0) === 0) on_time++;
    }
  }
  return {
    as_of: asOf, due_this_week, overdue, filed_this_month, late_this_fy,
    compliance_score: due_so_far ? Math.round((on_time / due_so_far) * 100) : null, due_so_far, on_time,
  };
}

/** 12 months April→March of the FY containing asOf, each with its worst status. */
export function fyHeatmap(obs: Obligation[], asOf: ISODate) {
  const fy = fyStartYear(asOf);
  const months = Array.from({ length: 12 }, (_, i) => {
    const mIdx = (3 + i) % 12; // 0-based month index: Apr=3
    const year = i < 9 ? fy : fy + 1;
    return { key: `${year}-${String(mIdx + 1).padStart(2, '0')}`, year, month: mIdx + 1, total: 0, done: 0, worst: null as DisplayStatus | null };
  });
  for (const o of obs) {
    const cell = months.find((c) => o.due_date.startsWith(c.key));
    if (!cell) continue;
    let ds = displayStatus(o, asOf);
    if ((ds === 'verified' || ds === 'filed') && (o.delay_days ?? 0) > 0) ds = 'late_filed'; // late stays late after review
    if (ds === 'not_applicable' || ds === 'skipped') continue;
    cell.total++;
    if (DONE.includes(o.status)) cell.done++;
    if (!cell.worst || SEVERITY[ds] > SEVERITY[cell.worst]) cell.worst = ds;
  }
  return months;
}
