import crypto from 'node:crypto';
import { db, storage } from '../db';
import type { Applicant, ApplicantStatus, Job, Organisation, Source } from '../types';
import { findDuplicate, isLaterDuplicate, knockoutFlags, sniffResume } from '../domain/applications';
import { addDays, isoDay, normaliseEmail } from '../domain/attribution';
import { appUrl, signResumeUrl } from '../security';
import { isJobExpired } from '../format';
import { audit, careersUrl, emitWebhook, sendEmail } from './core';
import { attributeApplication, syncReferralWithApplicant } from './referrals';

export type ApplyError =
  | 'missing_fields'
  | 'bad_email'
  | 'consent'
  | 'resume_missing'
  | 'resume_too_large'
  | 'resume_bad_type'
  | 'duplicate'
  | 'job_closed'
  | 'question_required';

export const APPLY_ERROR_TEXT: Record<ApplyError | 'rate_limited' | 'captcha', string> = {
  missing_fields: 'Please fill in your name, email, phone and city.',
  bad_email: 'That email address doesn’t look right.',
  consent: 'Please agree to how your data will be used so we can process your application.',
  resume_missing: 'Please attach your resume (PDF or DOCX).',
  resume_too_large: 'Your resume is larger than 5 MB. Please upload a smaller file.',
  resume_bad_type: 'We accept PDF or DOCX resumes only. This file doesn’t look like either.',
  duplicate: 'You have already applied for this role with this email. We have your application.',
  job_closed: 'This role is no longer accepting applications.',
  question_required: 'Please answer the required questions.',
  rate_limited: 'Too many applications from this network. Please try again in a few minutes.',
  captcha: 'We couldn’t verify you’re human. Please try again.',
};

const SOURCES: Source[] = ['direct', 'referral', 'google_jobs', 'linkedin', 'campus', 'other'];
export function normaliseSource(raw: string | null | undefined): Source {
  const s = (raw || '').toLowerCase().replace(/[\s-]/g, '_');
  if (s === 'google' || s === 'google_jobs' || s === 'googlejobs') return 'google_jobs';
  if (s === 'li' || s === 'linkedin') return 'linkedin';
  return (SOURCES as string[]).includes(s) ? (s as Source) : s ? 'other' : 'direct';
}

export interface ApplyInput {
  org: Organisation;
  job: Job;
  name: string;
  email: string;
  phone: string;
  city: string;
  links: Applicant['links'];
  noticeDays: number | null;
  currentCtc: number | null;
  expectedCtc: number | null;
  answers: Record<string, string>;
  consent: boolean;
  resume: { bytes: Uint8Array; filename: string } | null;
  refCode: string | null;
  source: string | null;
  sourceDetail: string | null;
}

export async function submitApplication(input: ApplyInput): Promise<{ ok: true; applicant: Applicant } | { ok: false; error: ApplyError }> {
  const { org, job } = input;
  const now = new Date();
  if (job.status !== 'published' || isJobExpired(job.valid_through, now)) {
    return { ok: false, error: 'job_closed' };
  }
  const name = input.name.trim();
  const email = normaliseEmail(input.email);
  if (!name || !email || !input.phone.trim() || !input.city.trim()) return { ok: false, error: 'missing_fields' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'bad_email' };
  if (!input.consent) return { ok: false, error: 'consent' };

  const questions = await db().list('screening_questions', { job_id: job.id });
  if (questions.some((q) => q.required && !input.answers[q.id]?.trim())) return { ok: false, error: 'question_required' };

  if (!input.resume || input.resume.bytes.length === 0) return { ok: false, error: 'resume_missing' };
  const check = sniffResume(input.resume.bytes, input.resume.filename);
  if (!check.ok) {
    return { ok: false, error: check.error === 'too_large' ? 'resume_too_large' : check.error === 'missing' ? 'resume_missing' : 'resume_bad_type' };
  }

  const existing = await db().list('applicants', { org_id: org.id, job_id: job.id });
  if (findDuplicate(existing, job.id, email)) return { ok: false, error: 'duplicate' };

  const id = crypto.randomUUID();
  const resumePath = `resumes/${org.id}/${id}.${check.ext}`;
  await storage().put(resumePath, input.resume.bytes, check.mime);

  const flags = knockoutFlags(questions, input.answers);
  const applicant = await db().insert('applicants', {
    id,
    org_id: org.id,
    job_id: job.id,
    name,
    email,
    phone: input.phone.trim(),
    city: input.city.trim(),
    links: input.links,
    resume_path: resumePath,
    resume_name: input.resume.filename.slice(0, 120),
    resume_mime: check.mime,
    answers: input.answers,
    notice_days: input.noticeDays,
    current_ctc_lpa: input.currentCtc,
    expected_ctc_lpa: input.expectedCtc,
    source: normaliseSource(input.source),
    source_detail: input.sourceDetail,
    referral_id: null,
    status: 'received',
    flags,
    external_ref: null,
    status_token: crypto.randomBytes(12).toString('base64url'),
    consent_at: now.toISOString(),
    retain_until: isoDay(addDays(now, org.retention_months * 30)),
    updated_at: now.toISOString(),
  });
  const after = await db().list('applicants', { org_id: org.id, job_id: job.id });
  if (isLaterDuplicate(after, job.id, email, applicant.id)) {
    await db().remove('applicants', applicant.id);
    await storage().remove(resumePath);
    return { ok: false, error: 'duplicate' };
  }

  const referral = await attributeApplication({ org, job, email, name, refCode: input.refCode, now, applicantId: applicant.id });
  if (referral) {
    const source: Source = 'referral';
    await db().update('applicants', applicant.id, {
      source,
      source_detail: input.refCode ?? applicant.source_detail,
      referral_id: referral.id,
    });
    applicant.source = source;
    applicant.referral_id = referral.id;
    if (!['hired', 'bonus_pending', 'bonus_paid'].includes(referral.status)) {
      await db().update('referrals', referral.id, { applicant_id: applicant.id });
    }
  }

  const statusUrl = `${careersUrl(org)}/applied/${applicant.status_token}`;
  await sendEmail(
    org.id,
    email,
    `We got your application for ${job.title}`,
    `Hi ${name.split(' ')[0]},\n\nThanks for applying for ${job.title} at ${org.name}. A person on our team reads every application.\n\nYou can check where it stands at any time:\n${statusUrl}\n\nWe keep your application for ${org.retention_months} months. To have it deleted sooner, reply to this email.\n\n${org.name}`,
  );
  if (referral) {
    const referrer = await db().get('people', referral.referrer_id);
    if (referrer) {
      await sendEmail(org.id, referrer.email, `${name.split(' ')[0]} applied for ${job.title}`, `Good news: ${name} applied for ${job.title} through your referral. You can follow their progress on your referrals page.\n\n${appUrl()}/app/referrals/mine`);
    }
  }
  await emitWebhook(org.id, 'applicant.created', publicApplicant(applicant, job));
  return { ok: true, applicant };
}

export async function setApplicantStatus(
  applicant: Applicant,
  status: ApplicantStatus,
  actor: string,
  extra: { external_ref?: string | null } = {},
) {
  const updated = await db().update('applicants', applicant.id, {
    status,
    ...(extra.external_ref !== undefined ? { external_ref: extra.external_ref } : {}),
  });
  await syncReferralWithApplicant(applicant, status);
  await audit(applicant.org_id, actor, 'applicant.status', applicant.id, { from: applicant.status, to: status });
  return updated;
}

/** API/webhook shape. Includes a signed resume URL that expires in 1 hour. */
export function publicApplicant(a: Applicant, job?: Pick<Job, 'id' | 'title' | 'external_ref'> | null) {
  return {
    id: a.id,
    job_id: a.job_id,
    job_ref: job?.external_ref ?? null,
    job_title: job?.title ?? null,
    name: a.name,
    email: a.email,
    phone: a.phone,
    city: a.city,
    links: a.links,
    notice_days: a.notice_days,
    current_ctc_lpa: a.current_ctc_lpa,
    expected_ctc_lpa: a.expected_ctc_lpa,
    answers: a.answers,
    source: a.source,
    source_detail: a.source_detail,
    referral_id: a.referral_id,
    status: a.status,
    flags: a.flags,
    external_ref: a.external_ref,
    resume_url: a.resume_path ? signResumeUrl(appUrl(), a.id) : null,
    resume_name: a.resume_name,
    consent_at: a.consent_at,
    retain_until: a.retain_until,
    created_at: a.created_at,
    updated_at: a.updated_at,
  };
}

/** DPDP: hard-delete an applicant and their resume, and log it. */
export async function deleteApplicant(a: Applicant, actor: string, reason: string) {
  if (a.resume_path) await storage().remove(a.resume_path);
  await db().remove('applicants', a.id);
  await audit(a.org_id, actor, 'applicant.deleted', a.id, { reason });
}
