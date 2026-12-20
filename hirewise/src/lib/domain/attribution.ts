// Referral attribution: "first referral wins within a 90-day window per candidate email".
// Pure functions, no I/O, so they are easy to test.

import type { Applicant, Referral } from '../types';

export const DEFAULT_WINDOW_DAYS = 90;
const DAY = 24 * 60 * 60 * 1000;

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY);
}

/** ISO date (YYYY-MM-DD) in UTC. */
export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** End of the credit window for a referral created at `createdAt`. */
export function creditedUntil(createdAt: Date, windowDays = DEFAULT_WINDOW_DAYS): string {
  return isoDay(addDays(createdAt, windowDays));
}

/** A referral still credits its referrer on `now` if `now` is on or before credited_until. */
export function isWithinWindow(referral: Pick<Referral, 'credited_until'>, now: Date): boolean {
  return isoDay(now) <= referral.credited_until;
}

const DEAD: Referral['status'][] = ['expired'];

/** The earliest referral for this email that is still inside its window. */
export function activeReferralFor(
  email: string,
  referrals: Referral[],
  now: Date,
): Referral | null {
  const target = normaliseEmail(email);
  const candidates = referrals
    .filter((r) => normaliseEmail(r.candidate_email) === target)
    .filter((r) => !DEAD.includes(r.status))
    .filter((r) => isWithinWindow(r, now))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  return candidates[0] ?? null;
}

export type AttributionDecision =
  | { kind: 'existing'; referral: Referral }
  | { kind: 'create'; referrerId: string }
  | { kind: 'none'; reason: 'no_referrer' | 'self_referral' | 'already_applied' | 'inactive_referrer' };

export interface AttributionInput {
  candidateEmail: string;
  now: Date;
  /** All referrals in the organisation (any status). */
  referrals: Referral[];
  /** Earlier applications in the organisation by anyone. */
  applicants: (Pick<Applicant, 'email' | 'created_at' | 'referral_id'> & { id?: string })[];
  /** The application being attributed right now; it never counts as an earlier direct application. */
  currentApplicantId?: string | null;
  /** The employee whose link or form started this touch, if any. */
  referrer?: { id: string; email: string; active: boolean } | null;
  windowDays?: number;
}

/**
 * Decide who gets credit for a candidate.
 *
 * 1. If a referral for this email is already inside its window, it keeps the credit (first touch),
 *    even when the candidate later arrives through someone else's link.
 * 2. If the candidate applied on their own inside the window before any referral, a later referral
 *    does not take credit: they were already in the pipeline.
 * 3. People cannot refer themselves, and deactivated employees no longer earn credit.
 * 4. Otherwise a new referral is created for the referrer.
 */
export function decideAttribution(input: AttributionInput): AttributionDecision {
  const windowDays = input.windowDays ?? DEFAULT_WINDOW_DAYS;
  const existing = activeReferralFor(input.candidateEmail, input.referrals, input.now);
  if (existing) return { kind: 'existing', referral: existing };

  const ref = input.referrer;
  if (!ref) return { kind: 'none', reason: 'no_referrer' };
  if (normaliseEmail(ref.email) === normaliseEmail(input.candidateEmail)) {
    return { kind: 'none', reason: 'self_referral' };
  }
  if (!ref.active) return { kind: 'none', reason: 'inactive_referrer' };

  const target = normaliseEmail(input.candidateEmail);
  const windowStart = addDays(input.now, -windowDays).toISOString();
  const appliedDirectly = input.applicants.some(
    (a) =>
      (!input.currentApplicantId || a.id !== input.currentApplicantId) &&
      normaliseEmail(a.email) === target &&
      !a.referral_id &&
      a.created_at >= windowStart,
  );
  if (appliedDirectly) return { kind: 'none', reason: 'already_applied' };

  return { kind: 'create', referrerId: ref.id };
}
