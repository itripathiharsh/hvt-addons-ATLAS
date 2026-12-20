'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db, isSupabaseMode, storage } from '@/lib/db';
import { seedNow } from '@/lib/db/local';
import {
  ADMIN_ROLES,
  HIRING_ROLES,
  JOB_EDIT_ROLES,
  SESSION_COOKIE,
  encodeSession,
  requireRole,
  requireSession,
  sessionCookieOptions,
} from '@/lib/auth';
import { generateApiKey, randomToken } from '@/lib/security';
import { isRealCalendarDate, textToHtml } from '@/lib/format';
import { sniffResume } from '@/lib/domain/applications';
import { isoDay } from '@/lib/domain/attribution';
import { deleteApplicant, setApplicantStatus } from '@/lib/services/applications';
import { audit, emitWebhook, WEBHOOK_EVENTS } from '@/lib/services/core';
import { uniqueSlug } from '@/lib/services/jobs';
import { markBonusPaid, referSomeone } from '@/lib/services/referrals';
import type { ApplicantStatus, EmploymentType, JobStatus, QuestionKind } from '@/lib/types';

const s = (f: FormData, k: string, max = 500) => String(f.get(k) ?? '').slice(0, max).trim();
const n = (f: FormData, k: string) => {
  const v = s(f, k);
  if (!v) return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

/* ---------------- Demo sign-in ---------------- */

export async function signInAs(formData: FormData) {
  const email = s(formData, 'email').toLowerCase();
  const person = await db().find('people', { email });
  if (!person) redirect('/login?error=unknown');
  const membership = await db().find('memberships', { person_id: person.id });
  if (!membership) redirect('/login?error=unknown');
  (await cookies()).set(SESSION_COOKIE, encodeSession(membership.id), sessionCookieOptions);
  redirect(membership.role === 'employee' ? '/app/referrals/mine' : '/app');
}

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login');
}

export async function resetDemo() {
  if (isSupabaseMode()) redirect('/login?error=supabase');
  seedNow();
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login?reset=1');
}

/* ---------------- Jobs ---------------- */

export async function saveJob(formData: FormData) {
  const session = await requireRole(JOB_EDIT_ROLES);
  const id = s(formData, 'id');
  const title = s(formData, 'title', 120);
  if (!title) redirect(`/app/jobs/${id || 'new'}?error=title`);
  const rawStatus = s(formData, 'status') || 'draft';
  const status = (['draft', 'published', 'paused', 'closed'].includes(rawStatus) ? rawStatus : 'draft') as JobStatus;
  const rawType = s(formData, 'employment_type') || 'full_time';
  const employmentType = (['full_time', 'part_time', 'intern', 'contract'].includes(rawType) ? rawType : 'full_time') as EmploymentType;
  const existing = id ? await db().get('jobs', id) : null;
  if (id && (!existing || existing.org_id !== session.org.id)) redirect('/app/jobs');
  // The hiring manager must belong to this organisation.
  const hmId = s(formData, 'hiring_manager_id');
  const hm = hmId ? await db().find('memberships', { org_id: session.org.id, person_id: hmId }) : null;
  const now = new Date().toISOString();
  const validDays = n(formData, 'valid_days');
  const fields = {
    title,
    department: s(formData, 'department', 60) || 'General',
    level: s(formData, 'level', 40) || null,
    locations: s(formData, 'locations')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
    remote: formData.get('remote') === 'on',
    employment_type: employmentType,
    experience_min: n(formData, 'experience_min'),
    experience_max: n(formData, 'experience_max'),
    salary_min_lpa: n(formData, 'salary_min_lpa'),
    salary_max_lpa: n(formData, 'salary_max_lpa'),
    show_salary: formData.get('show_salary') === 'on',
    description_html: textToHtml(s(formData, 'description', 20000)),
    skills: s(formData, 'skills')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
    status,
    hiring_manager_id: hm ? hm.person_id : null,
    valid_through: validDays ? new Date(Date.now() + validDays * 86_400_000).toISOString() : existing?.valid_through ?? null,
  };
  let jobId = id;
  if (existing) {
    await db().update('jobs', existing.id, {
      ...fields,
      slug: existing.title === title ? existing.slug : await uniqueSlug(session.org.id, title, existing.id),
      published_at: status === 'published' ? existing.published_at ?? now : existing.published_at,
    });
    if (existing.status !== 'closed' && status === 'closed') await emitWebhook(session.org.id, 'job.closed', { id: existing.id, external_ref: existing.external_ref });
  } else {
    const job = await db().insert('jobs', {
      ...fields,
      org_id: session.org.id,
      external_ref: null,
      slug: await uniqueSlug(session.org.id, title),
      published_at: status === 'published' ? now : null,
      updated_at: now,
    });
    jobId = job.id;
  }
  await audit(session.org.id, session.person.email, existing ? 'job.updated' : 'job.created', jobId, { status });
  revalidatePath('/app/jobs');
  redirect(`/app/jobs/${jobId}?saved=1`);
}

export async function addQuestion(formData: FormData) {
  const session = await requireRole(JOB_EDIT_ROLES);
  const jobId = s(formData, 'job_id');
  const job = await db().get('jobs', jobId);
  if (!job || job.org_id !== session.org.id) redirect('/app/jobs');
  const label = s(formData, 'label', 200);
  if (!label) redirect(`/app/jobs/${jobId}?error=question`);
  const kind = (s(formData, 'kind') || 'text') as QuestionKind;
  const koValue = s(formData, 'ko_value', 60);
  const existing = await db().list('screening_questions', { job_id: jobId });
  await db().insert('screening_questions', {
    org_id: session.org.id,
    job_id: jobId,
    kind,
    label,
    options: s(formData, 'options')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
    required: formData.get('required') === 'on',
    knockout: koValue ? { op: (s(formData, 'ko_op') || 'gt') as 'gt' | 'lt' | 'eq', value: koValue, flag: s(formData, 'ko_flag', 120) || `Knockout: ${label}` } : null,
    position: existing.length + 1,
  });
  redirect(`/app/jobs/${jobId}#questions`);
}

export async function deleteQuestion(formData: FormData) {
  const session = await requireRole(JOB_EDIT_ROLES);
  const q = await db().get('screening_questions', s(formData, 'id'));
  if (q && q.org_id === session.org.id) await db().remove('screening_questions', q.id);
  redirect(`/app/jobs/${q?.job_id ?? ''}#questions`);
}

/* ---------------- Inbox ---------------- */

export async function updateApplicantStatus(formData: FormData) {
  const session = await requireRole(HIRING_ROLES);
  const a = await db().get('applicants', s(formData, 'id'));
  if (!a || a.org_id !== session.org.id) redirect('/app/inbox');
  if (session.role === 'hiring_manager') {
    const job = await db().get('jobs', a.job_id);
    if (job?.hiring_manager_id !== session.person.id) redirect('/app/inbox');
  }
  const status = s(formData, 'status') as ApplicantStatus;
  if (!['received', 'in_review', 'shortlisted', 'rejected', 'hired', 'withdrawn'].includes(status)) redirect(`/app/inbox/${a.id}`);
  await setApplicantStatus(a, status, session.person.email);
  revalidatePath('/app/inbox');
  const back = s(formData, 'back');
  redirect(back && back.startsWith('/app/') ? back : `/app/inbox/${a.id}?updated=${status}`);
}

export async function deleteApplicantAction(formData: FormData) {
  const session = await requireRole(ADMIN_ROLES);
  const a = await db().get('applicants', s(formData, 'id'));
  if (a && a.org_id === session.org.id) await deleteApplicant(a, session.person.email, 'deleted on request');
  redirect('/app/inbox?deleted=1');
}

/* ---------------- Referrals ---------------- */

export async function referAction(formData: FormData) {
  const session = await requireSession();
  let resumePath: string | null = null;
  const file = formData.get('resume');
  if (file && typeof file === 'object' && 'arrayBuffer' in file && file.size > 0) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = sniffResume(bytes, file.name);
    if (!check.ok) redirect(`/app/referrals/mine?error=resume_${check.error}#refer`);
    resumePath = `referrals/${session.org.id}/${randomToken(16)}.${check.ext}`;
    await storage().put(resumePath, bytes, check.mime);
  }
  const result = await referSomeone({
    org: session.org,
    referrer: session.person,
    name: s(formData, 'name', 120),
    email: s(formData, 'email', 200),
    jobId: s(formData, 'job_id') || null,
    note: s(formData, 'note', 1000) || null,
    resumePath,
  });
  if (!result.ok) {
    if (resumePath) await storage().remove(resumePath);
    redirect(`/app/referrals/mine?error=${result.error}#refer`);
  }
  redirect('/app/referrals/mine?referred=1');
}

export async function markPaidAction(formData: FormData) {
  const session = await requireRole(ADMIN_ROLES);
  const paidOn = s(formData, 'paid_on');
  await markBonusPaid(s(formData, 'id'), session.org.id, isRealCalendarDate(paidOn) ? paidOn : isoDay(new Date()), session.person.email);
  redirect('/app/referrals?paid=1');
}

export async function saveBonusRule(formData: FormData) {
  const session = await requireRole(ADMIN_ROLES);
  const amount = n(formData, 'amount_inr');
  if (amount == null || amount < 0) redirect('/app/referrals?error=amount#rules');
  await db().insert('bonus_rules', {
    org_id: session.org.id,
    department: s(formData, 'department', 60) || null,
    level: s(formData, 'level', 40) || null,
    amount_inr: Math.round(amount),
    probation_days: Math.max(0, Math.round(n(formData, 'probation_days') ?? 90)),
    cap_per_employee: n(formData, 'cap_per_employee'),
  });
  await audit(session.org.id, session.person.email, 'bonus_rule.created', null, { amount });
  redirect('/app/referrals#rules');
}

export async function deleteBonusRule(formData: FormData) {
  const session = await requireRole(ADMIN_ROLES);
  const r = await db().get('bonus_rules', s(formData, 'id'));
  if (r && r.org_id === session.org.id) await db().remove('bonus_rules', r.id);
  redirect('/app/referrals#rules');
}

/* ---------------- Settings ---------------- */

export async function saveSite(formData: FormData) {
  const session = await requireRole(ADMIN_ROLES);
  const color = s(formData, 'brand_color', 7);
  const perks = s(formData, 'perks', 5000)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [title, ...rest] = line.split('|');
      return { title: title!.trim(), body: rest.join('|').trim() };
    });
  await db().update('organisations', session.org.id, {
    name: s(formData, 'name', 80) || session.org.name,
    tagline: s(formData, 'tagline', 160),
    about: s(formData, 'about', 2000),
    life_at: s(formData, 'life_at', 2000),
    brand_color: /^#[0-9a-f]{6}$/i.test(color) ? color : session.org.brand_color,
    locations: s(formData, 'locations')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
    perks,
    leaderboard_enabled: formData.get('leaderboard_enabled') === 'on',
    retention_months: Math.min(60, Math.max(1, Math.round(n(formData, 'retention_months') ?? 12))),
  });
  await audit(session.org.id, session.person.email, 'site.updated', session.org.id);
  revalidatePath('/', 'layout');
  redirect('/app/settings?saved=1');
}

export type SecretState = { secret?: string; label?: string; error?: string } | null;

/** Returns the key to the client once; only its hash is stored. */
export async function createApiKey(_: SecretState, formData: FormData): Promise<SecretState> {
  const session = await requireRole(ADMIN_ROLES);
  const name = s(formData, 'name', 60) || 'Atlas';
  const k = generateApiKey();
  await db().insert('api_keys', {
    org_id: session.org.id,
    name,
    prefix: k.prefix,
    last4: k.last4,
    key_hash: k.hash,
    created_by: session.person.id,
    last_used_at: null,
    revoked_at: null,
  });
  await audit(session.org.id, session.person.email, 'api_key.created', null, { name, prefix: k.prefix });
  revalidatePath('/app/settings/api');
  return { secret: k.key, label: name };
}

export async function revokeApiKey(formData: FormData) {
  const session = await requireRole(ADMIN_ROLES);
  const key = await db().get('api_keys', s(formData, 'id'));
  if (key && key.org_id === session.org.id && !key.revoked_at) {
    await db().update('api_keys', key.id, { revoked_at: new Date().toISOString() });
    await audit(session.org.id, session.person.email, 'api_key.revoked', key.id, { prefix: key.prefix });
  }
  redirect('/app/settings/api');
}

export async function addWebhook(_: SecretState, formData: FormData): Promise<SecretState> {
  const session = await requireRole(ADMIN_ROLES);
  const url = s(formData, 'url', 500);
  const { isAllowedWebhookUrl } = await import('@/lib/security');
  if (!isAllowedWebhookUrl(url)) return { error: 'Use a public https:// URL (private/internal/metadata hosts are blocked).' };
  const events = WEBHOOK_EVENTS.filter((e) => formData.get(`ev_${e}`) === 'on');
  const secret = `whsec_${randomToken(32)}`;
  await db().insert('webhook_endpoints', { org_id: session.org.id, url, secret, events: events.length ? events : [...WEBHOOK_EVENTS], active: true });
  await audit(session.org.id, session.person.email, 'webhook.created', null, { url });
  revalidatePath('/app/settings/api');
  return { secret, label: url };
}

export async function deleteWebhook(formData: FormData) {
  const session = await requireRole(ADMIN_ROLES);
  const ep = await db().get('webhook_endpoints', s(formData, 'id'));
  if (ep && ep.org_id === session.org.id) await db().remove('webhook_endpoints', ep.id);
  redirect('/app/settings/api');
}
