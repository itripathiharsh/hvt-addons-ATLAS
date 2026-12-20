import { db } from '../db';
import type { EmploymentType, Job, JobStatus, Organisation } from '../types';
import { isJobExpired, slugify, textToHtml } from '../format';
import { audit, emitWebhook } from './core';

export async function publishedJobs(orgId: string, now = new Date()): Promise<Job[]> {
  const jobs = await db().list('jobs', { org_id: orgId, status: 'published' }, { orderBy: 'published_at', desc: true });
  return jobs.filter((j) => !isJobExpired(j.valid_through, now));
}

export async function jobBySlug(orgId: string, slug: string): Promise<Job | null> {
  return db().find('jobs', { org_id: orgId, slug });
}

export async function uniqueSlug(orgId: string, title: string, exceptId?: string): Promise<string> {
  const base = slugify(title) || 'role';
  const jobs = await db().list('jobs', { org_id: orgId });
  let slug = base;
  let n = 2;
  while (jobs.some((j) => j.slug === slug && j.id !== exceptId)) slug = `${base}-${n++}`;
  return slug;
}

export function mapEmploymentType(raw: unknown): EmploymentType {
  const s = String(raw ?? '').toLowerCase().replace(/[\s-]/g, '_');
  if (s.includes('intern')) return 'intern';
  if (s.includes('contract') || s.includes('freelance')) return 'contract';
  if (s.includes('part')) return 'part_time';
  return 'full_time';
}

/** Atlas job_openings.status (open / on_hold / closed / draft) → Hirewise status. */
export function mapJobStatus(raw: unknown): JobStatus | null {
  const s = String(raw ?? '').toLowerCase().replace(/[\s-]/g, '_');
  const map: Record<string, JobStatus> = {
    open: 'published',
    published: 'published',
    active: 'published',
    on_hold: 'paused',
    paused: 'paused',
    closed: 'closed',
    filled: 'closed',
    cancelled: 'closed',
    draft: 'draft',
  };
  return map[s] ?? null;
}

export interface AtlasJobInput {
  title?: string;
  department?: string;
  location?: string;
  locations?: string[];
  remote?: boolean;
  type?: string;
  employment_type?: string;
  description?: string;
  description_html?: string;
  status?: string;
  level?: string | null;
  experience_min?: number | null;
  experience_max?: number | null;
  salary_min_lpa?: number | null;
  salary_max_lpa?: number | null;
  show_salary?: boolean;
  skills?: string[];
  valid_through?: string | null;
  hiring_manager_email?: string | null;
}

/** PUT /api/v1/jobs/:external_ref. Creates or updates by external_ref; closing in Atlas closes here. */
export async function upsertJobFromAtlas(
  org: Organisation,
  externalRef: string,
  input: AtlasJobInput,
): Promise<{ job: Job; created: boolean } | { error: string }> {
  const existing = await db().find('jobs', { org_id: org.id, external_ref: externalRef });
  const status = input.status !== undefined ? mapJobStatus(input.status) : existing?.status ?? 'published';
  if (!status) return { error: `Unknown status "${input.status}". Use open, on_hold, closed or draft.` };
  if (!existing && !input.title?.trim()) return { error: 'title is required when creating a job' };

  let hiringManagerId: string | null | undefined;
  if (input.hiring_manager_email) {
    const person = await db().find('people', { email: input.hiring_manager_email.trim().toLowerCase() });
    if (person) {
      const membership = await db().find('memberships', { org_id: org.id, person_id: person.id });
      hiringManagerId = membership ? person.id : null;
    } else {
      hiringManagerId = null;
    }
  }

  const locations =
    input.locations ?? (input.location ? input.location.split(/[,/·|]/).map((s) => s.trim()).filter(Boolean) : undefined);
  const remote = input.remote ?? (locations ? locations.some((l) => /remote/i.test(l)) : undefined);
  const description_html =
    input.description_html !== undefined ? sanitizeHtml(input.description_html) : input.description !== undefined ? textToHtml(input.description) : undefined;
  const now = new Date().toISOString();

  const patch: Partial<Job> = {
    ...(input.title !== undefined && { title: input.title.trim() }),
    ...(input.department !== undefined && { department: input.department.trim() }),
    ...(locations !== undefined && { locations: locations.filter((l) => !/remote/i.test(l)) }),
    ...(remote !== undefined && { remote }),
    ...((input.type ?? input.employment_type) !== undefined && { employment_type: mapEmploymentType(input.type ?? input.employment_type) }),
    ...(description_html !== undefined && { description_html }),
    ...(input.level !== undefined && { level: input.level }),
    ...(input.experience_min !== undefined && { experience_min: input.experience_min }),
    ...(input.experience_max !== undefined && { experience_max: input.experience_max }),
    ...(input.salary_min_lpa !== undefined && { salary_min_lpa: input.salary_min_lpa }),
    ...(input.salary_max_lpa !== undefined && { salary_max_lpa: input.salary_max_lpa }),
    ...(input.show_salary !== undefined && { show_salary: input.show_salary }),
    ...(input.skills !== undefined && { skills: input.skills }),
    ...(input.valid_through !== undefined && { valid_through: input.valid_through }),
    ...(hiringManagerId !== undefined && { hiring_manager_id: hiringManagerId }),
    status,
  };

  if (existing) {
    if (status === 'published' && !existing.published_at) patch.published_at = now;
    if (patch.title && patch.title !== existing.title) patch.slug = await uniqueSlug(org.id, patch.title, existing.id);
    const job = (await db().update('jobs', existing.id, patch))!;
    if (existing.status !== 'closed' && status === 'closed') await emitWebhook(org.id, 'job.closed', { id: job.id, external_ref: externalRef });
    await audit(org.id, 'api', 'job.updated', job.id, { external_ref: externalRef });
    return { job, created: false };
  }

  const job = await db().insert('jobs', {
    org_id: org.id,
    external_ref: externalRef,
    slug: await uniqueSlug(org.id, input.title!),
    title: input.title!.trim(),
    department: input.department?.trim() || 'General',
    level: input.level ?? null,
    locations: patch.locations ?? [],
    remote: remote ?? false,
    employment_type: patch.employment_type ?? 'full_time',
    experience_min: input.experience_min ?? null,
    experience_max: input.experience_max ?? null,
    salary_min_lpa: input.salary_min_lpa ?? null,
    salary_max_lpa: input.salary_max_lpa ?? null,
    show_salary: input.show_salary ?? true,
    description_html: description_html ?? '',
    skills: input.skills ?? [],
    status,
    published_at: status === 'published' ? now : null,
    valid_through: input.valid_through ?? null,
    hiring_manager_id: hiringManagerId ?? null,
    updated_at: now,
  });
  await audit(org.id, 'api', 'job.created', job.id, { external_ref: externalRef });
  return { job, created: true };
}

/** Allow a small set of tags only, with zero attributes (handles whitespace and HTML5 '/' separators). */
export function sanitizeHtml(html: string): string {
  const allowed = new Set(['p', 'ul', 'ol', 'li', 'h3', 'h4', 'strong', 'em', 'b', 'i', 'br']);
  const stripped = html.replace(/<(script|style|iframe|object|embed|svg|math)[\s\S]*?<\/\1>/gi, '');
  let out = '';
  let i = 0;
  while (i < stripped.length) {
    const lt = stripped.indexOf('<', i);
    if (lt === -1) {
      out += stripped.slice(i).replace(/>/g, '&gt;');
      break;
    }
    out += stripped.slice(i, lt).replace(/>/g, '&gt;');
    const gt = stripped.indexOf('>', lt + 1);
    if (gt === -1) {
      out += '&lt;' + stripped.slice(lt + 1);
      break;
    }
    const rawTag = stripped.slice(lt + 1, gt);
    const m = /^(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)(?:[\s/]|$)/.exec(rawTag);
    if (m) {
      const closing = m[1] === '/';
      const name = m[2]!.toLowerCase();
      if (allowed.has(name)) {
        if (name === 'br') out += closing ? '' : '<br/>';
        else out += closing ? `</${name}>` : `<${name}>`;
      }
    }
    i = gt + 1;
  }
  return out;
}

export function publicJob(job: Job, careers: string) {
  return {
    id: job.id,
    external_ref: job.external_ref,
    title: job.title,
    slug: job.slug,
    department: job.department,
    level: job.level,
    locations: job.locations,
    remote: job.remote,
    employment_type: job.employment_type,
    experience_min: job.experience_min,
    experience_max: job.experience_max,
    salary_min_lpa: job.salary_min_lpa,
    salary_max_lpa: job.salary_max_lpa,
    show_salary: job.show_salary,
    status: job.status,
    published_at: job.published_at,
    valid_through: job.valid_through,
    url: `${careers}/jobs/${job.slug}`,
    updated_at: job.updated_at,
  };
}
