import crypto from 'node:crypto';
import { db } from '../db';
import type { Applicant, ApplicantStatus, Job, Organisation, Person, Referral, ReferralLink } from '../types';
import { creditedUntil, decideAttribution, isoDay, normaliseEmail } from '../domain/attribution';
import { bonusOnHire, financialYear } from '../domain/bonus';
import { referralTransition } from '../domain/applications';
import { audit, careersUrl, emitWebhook, sendEmail } from './core';

export async function referralLinkFor(org: Organisation, person: Person): Promise<ReferralLink> {
  const existing = await db().find('referral_links', { org_id: org.id, person_id: person.id, job_id: null });
  if (existing) return existing;
  const first = (person.name.split(' ')[0] || 'friend').toLowerCase().replace(/[^a-z0-9]/g, '') || 'friend';
  return db().insert('referral_links', {
    org_id: org.id,
    person_id: person.id,
    job_id: null,
    code: `${first}-${crypto.randomBytes(2).toString('hex').slice(0, 3)}`,
    clicks: 0,
  });
}

export async function resolveReferralCode(orgId: string, code: string | null | undefined) {
  if (!code) return null;
  const link = await db().find('referral_links', { org_id: orgId, code: code.trim().toLowerCase() });
  if (!link) return null;
  const person = await db().get('people', link.person_id);
  if (!person) return null;
  return { link, person };
}

export function referralUrl(org: Organisation, code: string, job?: Pick<Job, 'slug'> | null) {
  return `${careersUrl(org)}/r/${code}${job ? '/' + job.slug : ''}`;
}

/**
 * Called when an application arrives. Returns the referral to attach (or null) after applying
 * first-touch attribution. Creates a referral when the applicant came through a link.
 */
export async function attributeApplication(args: {
  org: Organisation;
  job: Job;
  email: string;
  name: string;
  refCode: string | null;
  now: Date;
  /** The application just created, so it is not mistaken for an earlier direct application. */
  applicantId?: string | null;
}): Promise<Referral | null> {
  const { org, job, now } = args;
  const [referrals, applicants, resolved] = await Promise.all([
    db().list('referrals', { org_id: org.id }),
    db().list('applicants', { org_id: org.id }),
    resolveReferralCode(org.id, args.refCode),
  ]);
  const decision = decideAttribution({
    candidateEmail: args.email,
    now,
    referrals,
    applicants,
    referrer: resolved ? { id: resolved.person.id, email: resolved.person.email, active: resolved.person.active } : null,
    windowDays: org.referral_window_days,
    currentApplicantId: args.applicantId ?? null,
  });
  if (decision.kind === 'existing') {
    const r = decision.referral;
    return db().update('referrals', r.id, {
      job_id: r.job_id ?? job.id,
      status: r.status === 'submitted' || r.status === 'not_selected' ? 'in_process' : r.status,
    });
  }
  if (decision.kind === 'create') {
    const referral = await db().insert('referrals', {
      org_id: org.id,
      job_id: job.id,
      referrer_id: decision.referrerId,
      link_id: resolved?.link.id ?? null,
      candidate_email: normaliseEmail(args.email),
      candidate_name: args.name,
      applicant_id: null,
      note: null,
      resume_path: null,
      status: 'in_process',
      credited_until: creditedUntil(now, org.referral_window_days),
      bonus_amount: null,
      hired_on: null,
      bonus_payable_on: null,
      bonus_due_notified_at: null,
      paid_on: null,
      updated_at: now.toISOString(),
    });
    await emitWebhook(org.id, 'referral.created', publicReferral(referral));
    return referral;
  }
  return null;
}

export type ReferResult =
  | { ok: true; referral: Referral }
  | { ok: false; error: 'already_referred' | 'already_applied' | 'self_referral' | 'invalid' };

/** The "Refer someone" form. The candidate still applies themselves (and gives consent). */
export async function referSomeone(args: {
  org: Organisation;
  referrer: Person;
  name: string;
  email: string;
  jobId: string | null;
  note: string | null;
  resumePath: string | null;
  now?: Date;
}): Promise<ReferResult> {
  const now = args.now ?? new Date();
  const { org, referrer } = args;
  if (!args.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.email.trim())) return { ok: false, error: 'invalid' };
  const [referrals, applicants] = await Promise.all([
    db().list('referrals', { org_id: org.id }),
    db().list('applicants', { org_id: org.id }),
  ]);
  const decision = decideAttribution({
    candidateEmail: args.email,
    now,
    referrals,
    applicants,
    referrer: { id: referrer.id, email: referrer.email, active: referrer.active },
    windowDays: org.referral_window_days,
  });
  if (decision.kind === 'existing') return { ok: false, error: 'already_referred' };
  if (decision.kind === 'none') {
    return { ok: false, error: decision.reason === 'self_referral' ? 'self_referral' : decision.reason === 'already_applied' ? 'already_applied' : 'invalid' };
  }
  const rawJob = args.jobId ? await db().get('jobs', args.jobId) : null;
  const job = rawJob && rawJob.org_id === org.id ? rawJob : null;
  if (args.jobId && !job) return { ok: false, error: 'invalid' };
  const link = await referralLinkFor(org, referrer);
  const referral = await db().insert('referrals', {
    org_id: org.id,
    job_id: job?.id ?? null,
    referrer_id: referrer.id,
    link_id: link.id,
    candidate_email: normaliseEmail(args.email),
    candidate_name: args.name.trim(),
    applicant_id: null,
    note: args.note?.trim() || null,
    resume_path: args.resumePath,
    status: 'submitted',
    credited_until: creditedUntil(now, org.referral_window_days),
    bonus_amount: null,
    hired_on: null,
    bonus_payable_on: null,
    bonus_due_notified_at: null,
    paid_on: null,
    updated_at: now.toISOString(),
  });
  const first = referrer.name.split(' ')[0];
  const url = referralUrl(org, link.code, job);
  await sendEmail(
    org.id,
    referral.candidate_email,
    job ? `${first} referred you for ${job.title} at ${org.name}` : `${first} referred you to ${org.name}`,
    `Hi ${referral.candidate_name.split(' ')[0]},\n\n${referrer.name} thinks you would be great at ${org.name}${job ? ` as ${job.title}` : ''}.\n\nTake a look and apply here (it takes about 3 minutes):\n${url}\n\nYour details are only used for this application. ${org.name} keeps applications for ${org.retention_months} months.\n\nPowered by Hirewise`,
  );
  await audit(org.id, referrer.email, 'referral.created', referral.id, { job: job?.title ?? null });
  await emitWebhook(org.id, 'referral.created', publicReferral(referral));
  return { ok: true, referral };
}

/** Keep the referral in step when an applicant's status changes (inbox, or Atlas via the API). */
export async function syncReferralWithApplicant(applicant: Applicant, status: ApplicantStatus, now = new Date()) {
  if (!applicant.referral_id) return null;
  const referral = await db().get('referrals', applicant.referral_id);
  if (!referral) return null;
  // A referral follows the application it is attached to (a candidate may apply for several roles).
  if (referral.applicant_id && referral.applicant_id !== applicant.id && status !== 'hired') return referral;
  const move = referralTransition(referral.status, status);
  if (!move) return referral;
  if (move === 'hire') {
    const [job, rules, others] = await Promise.all([
      db().get('jobs', applicant.job_id),
      db().list('bonus_rules', { org_id: applicant.org_id }),
      db().list('referrals', { org_id: applicant.org_id, referrer_id: referral.referrer_id }),
    ]);
    const decision = bonusOnHire({
      rules,
      job: { department: job?.department ?? null, level: job?.level ?? null },
      hiredOn: now,
      referrerId: referral.referrer_id,
      otherReferrals: others.filter((r) => r.id !== referral.id),
    });
    return db().update('referrals', referral.id, {
      status: decision.eligible ? 'bonus_pending' : 'hired',
      hired_on: isoDay(now),
      bonus_amount: decision.eligible ? decision.amount : null,
      bonus_payable_on: decision.payableOn,
      applicant_id: applicant.id,
      job_id: referral.job_id ?? applicant.job_id,
    });
  }
  return db().update('referrals', referral.id, {
    status: move,
    hired_on: null,
    bonus_amount: null,
    bonus_payable_on: null,
  });
}

export async function markBonusPaid(referralId: string, orgId: string, paidOn: string, actor: string) {
  const r = await db().get('referrals', referralId);
  if (!r || r.org_id !== orgId) return null;
  if (r.status !== 'bonus_pending') return r;
  const updated = await db().update('referrals', r.id, { status: 'bonus_paid', paid_on: paidOn });
  await audit(orgId, actor, 'referral.bonus_paid', r.id, { amount: r.bonus_amount, paid_on: paidOn });
  return updated;
}

/** Shape shared by the API, webhooks and employee pages. Never exposes rejection reasons. */
export function publicReferral(r: Referral) {
  return {
    id: r.id,
    job_id: r.job_id,
    referrer_id: r.referrer_id,
    candidate_name: r.candidate_name,
    candidate_email: r.candidate_email,
    applicant_id: r.applicant_id,
    status: r.status,
    credited_until: r.credited_until,
    bonus_amount_inr: r.bonus_amount,
    hired_on: r.hired_on,
    bonus_payable_on: r.bonus_payable_on,
    paid_on: r.paid_on,
    created_at: r.created_at,
  };
}

/** Calendar quarter, labelled the Indian way (Q1 = Apr–Jun). */
export function currentQuarter(now = new Date()) {
  const m = now.getUTCMonth();
  const y = now.getUTCFullYear();
  const qStartMonth = Math.floor(m / 3) * 3;
  const start = new Date(Date.UTC(y, qStartMonth, 1));
  const end = new Date(Date.UTC(y, qStartMonth + 3, 0));
  const fy = financialYear(now);
  const fyQ = ((Math.floor(m / 3) + 3) % 4) + 1;
  return { start: isoDay(start), end: isoDay(end), label: `Q${fyQ} ${fy.label}` };
}

export async function leaderboard(orgId: string, now = new Date()) {
  const q = currentQuarter(now);
  const [referrals, people] = await Promise.all([
    db().list('referrals', { org_id: orgId }),
    db().list('people'),
  ]);
  const inQuarter = referrals.filter((r) => r.created_at.slice(0, 10) >= q.start && r.created_at.slice(0, 10) <= q.end);
  const hiredInQuarter = referrals.filter((r) => r.hired_on && r.hired_on >= q.start && r.hired_on <= q.end);
  const byPerson = new Map<string, { referrals: number; hires: number }>();
  for (const r of inQuarter) {
    const e = byPerson.get(r.referrer_id) ?? { referrals: 0, hires: 0 };
    e.referrals++;
    byPerson.set(r.referrer_id, e);
  }
  for (const r of hiredInQuarter) {
    const e = byPerson.get(r.referrer_id) ?? { referrals: 0, hires: 0 };
    e.hires++;
    byPerson.set(r.referrer_id, e);
  }
  const rows = [...byPerson.entries()]
    .map(([pid, v]) => {
      const p = people.find((x) => x.id === pid);
      return { personId: pid, name: p?.name ?? 'Former employee', department: p?.department ?? null, ...v };
    })
    .sort((a, b) => b.hires - a.hires || b.referrals - a.referrals || a.name.localeCompare(b.name));
  return { quarter: q, rows };
}
