/** Display status: stored status plus the time-derived ones (overdue, due this week). Client-safe. */
import { diffDays, type ISODate } from './dates';
import type { ObligationStatus } from './data/types';

export type DisplayStatus = ObligationStatus | 'overdue' | 'due_soon';

export const OPEN: ObligationStatus[] = ['upcoming', 'in_progress'];
export const DONE: ObligationStatus[] = ['filed', 'late_filed', 'verified'];

export function displayStatus(o: { status: ObligationStatus; due_date: ISODate }, today: ISODate): DisplayStatus {
  if (OPEN.includes(o.status)) {
    const n = diffDays(today, o.due_date);
    if (n < 0) return 'overdue';
    if (n <= 7) return o.status === 'in_progress' ? 'in_progress' : 'due_soon';
  }
  return o.status;
}

export const STATUS_META: Record<DisplayStatus, { label: string; tone: string }> = {
  upcoming: { label: 'Upcoming', tone: 'neutral' },
  due_soon: { label: 'Due this week', tone: 'warn' },
  in_progress: { label: 'In progress', tone: 'info' },
  overdue: { label: 'Overdue', tone: 'danger' },
  filed: { label: 'Filed', tone: 'teal' },
  late_filed: { label: 'Filed late', tone: 'late' },
  verified: { label: 'Verified', tone: 'ok' },
  not_applicable: { label: 'Not applicable', tone: 'muted' },
  skipped: { label: 'Skipped', tone: 'muted' },
};

/** Severity for "worst status" colouring (heatmap). Higher is worse. */
export const SEVERITY: Record<DisplayStatus, number> = {
  not_applicable: 0, skipped: 0, verified: 1, filed: 2, upcoming: 3, in_progress: 3, late_filed: 4, due_soon: 5, overdue: 6,
};
