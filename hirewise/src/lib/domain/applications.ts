// Apply-flow rules: duplicate detection, resume sniffing, knockouts, rate limiting.

import type { Applicant, ApplicantStatus, Knockout, ReferralStatus, ScreeningQuestion } from '../types';
import { normaliseEmail } from './attribution';

/** One application per email per job (case and surrounding spaces ignored). */
export function findDuplicate<T extends Pick<Applicant, 'job_id' | 'email' | 'status'>>(
  applicants: T[],
  jobId: string,
  email: string,
): T | null {
  const target = normaliseEmail(email);
  return (
    applicants.find(
      (a) => a.job_id === jobId && normaliseEmail(a.email) === target && a.status !== 'withdrawn',
    ) ?? null
  );
}

/**
 * Race guard after an insert: the earliest active application for (job, email) wins and any later
 * concurrent one is dropped. Withdrawn applications never block a fresh one.
 */
export function isLaterDuplicate<T extends Pick<Applicant, 'id' | 'job_id' | 'email' | 'status' | 'created_at'>>(
  applicants: T[],
  jobId: string,
  email: string,
  applicantId: string,
): boolean {
  const target = normaliseEmail(email);
  const same = applicants
    .filter((a) => a.job_id === jobId && normaliseEmail(a.email) === target && a.status !== 'withdrawn')
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  return same.length > 1 && same[0]!.id !== applicantId;
}

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

export type ResumeCheck =
  | { ok: true; ext: 'pdf' | 'docx'; mime: string }
  | { ok: false; error: 'missing' | 'too_large' | 'bad_type' };

/** Check the file by its bytes, not only its name: PDF starts with %PDF-, DOCX is a ZIP with word/. */
export function sniffResume(bytes: Uint8Array, filename: string): ResumeCheck {
  if (!bytes || bytes.length === 0) return { ok: false, error: 'missing' };
  if (bytes.length > MAX_RESUME_BYTES) return { ok: false, error: 'too_large' };
  const name = filename.toLowerCase();
  const head = String.fromCharCode(...bytes.slice(0, 5));
  if (name.endsWith('.pdf') && head === '%PDF-') {
    return { ok: true, ext: 'pdf', mime: 'application/pdf' };
  }
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (name.endsWith('.docx') && isZip) {
    // The central directory lists entries by name; a Word file has word/document.xml.
    const sample = Buffer.from(bytes.slice(0, Math.min(bytes.length, 64 * 1024))).toString('latin1');
    const tail = Buffer.from(bytes.slice(Math.max(0, bytes.length - 64 * 1024))).toString('latin1');
    if (sample.includes('word/') || tail.includes('word/')) {
      return {
        ok: true,
        ext: 'docx',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      };
    }
  }
  return { ok: false, error: 'bad_type' };
}

export function evaluateKnockout(rule: Knockout | null, answer: string | undefined): boolean {
  if (!rule || answer == null) return false;
  const trimmed = answer.trim();
  if (trimmed === '') return false;
  const num = Number(trimmed);
  const target = Number(rule.value);
  switch (rule.op) {
    case 'gt':
      return Number.isFinite(num) && num > target;
    case 'lt':
      return Number.isFinite(num) && num < target;
    case 'eq':
      return trimmed.toLowerCase() === String(rule.value).trim().toLowerCase();
  }
}

export function knockoutFlags(questions: ScreeningQuestion[], answers: Record<string, string>): string[] {
  return questions
    .filter((q) => evaluateKnockout(q.knockout, answers[q.id]))
    .map((q) => q.knockout!.flag);
}

/** Sliding-window limiter keyed by IP. State lives on globalThis so dev reloads share it. */
export function rateLimit(
  key: string,
  opts: { limit: number; windowMs: number; now?: number; store?: Map<string, number[]> },
): { ok: boolean; remaining: number; retryAfterMs: number } {
  const g = globalThis as unknown as { __hwRate?: Map<string, number[]> };
  const store = opts.store ?? (g.__hwRate ??= new Map());
  const now = opts.now ?? Date.now();
  // Evict expired entries occasionally so spoofed keys cannot grow memory unbounded.
  if (store.size > 500) {
    for (const [k, ts] of store) {
      const fresh = ts.filter((t: number) => now - t < opts.windowMs);
      if (fresh.length) store.set(k, fresh);
      else store.delete(k);
    }
  }
  const hits = (store.get(key) ?? []).filter((t: number) => now - t < opts.windowMs);
  if (hits.length >= opts.limit) {
    store.set(key, hits);
    return { ok: false, remaining: 0, retryAfterMs: opts.windowMs - (now - hits[0]) };
  }
  hits.push(now);
  store.set(key, hits);
  return { ok: true, remaining: opts.limit - hits.length, retryAfterMs: 0 };
}

/** What the referrer sees for a given applicant status. Rejection reasons are never shown. */
export function referralStatusFor(status: ApplicantStatus): ReferralStatus | null {
  switch (status) {
    case 'received':
    case 'in_review':
    case 'shortlisted':
      return 'in_process';
    case 'rejected':
    case 'withdrawn':
      return 'not_selected';
    case 'hired':
      return 'hired';
  }
}

/**
 * How a referral moves when its applicant's status changes.
 * Returns 'hire' when the bonus has to be worked out, a new status, or null for "leave it".
 * A paid bonus is final. An offer that falls through after "hired" (rejected / withdrawn before
 * joining) drops the pending bonus, so nobody gets paid for a hire that never happened.
 */
export function referralTransition(current: ReferralStatus, applicant: ApplicantStatus): 'hire' | ReferralStatus | null {
  if (current === 'bonus_paid') return null;
  const wasHired = current === 'hired' || current === 'bonus_pending';
  if (applicant === 'hired') return wasHired ? null : 'hire';
  const next = referralStatusFor(applicant);
  if (!next || next === current) return null;
  return next;
}

/** Atlas candidate stages → Hirewise applicant statuses. */
export function fromAtlasStage(stage: string): ApplicantStatus | null {
  const s = stage.trim().toLowerCase();
  const map: Record<string, ApplicantStatus> = {
    applied: 'received',
    received: 'received',
    screening: 'in_review',
    in_review: 'in_review',
    technical: 'shortlisted',
    interview: 'shortlisted',
    offer: 'shortlisted',
    shortlisted: 'shortlisted',
    hired: 'hired',
    rejected: 'rejected',
    withdrawn: 'withdrawn',
  };
  return map[s] ?? null;
}

/** What the candidate sees on their status page. */
export function publicStatus(status: ApplicantStatus): 'Received' | 'In review' | 'Closed' | 'Hired' {
  if (status === 'received') return 'Received';
  if (status === 'in_review' || status === 'shortlisted') return 'In review';
  if (status === 'hired') return 'Hired';
  return 'Closed';
}
