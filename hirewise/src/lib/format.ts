import type { EmploymentType, Job } from './types';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });

export function formatINR(amount: number): string {
  return inr.format(amount);
}

export function formatLPA(n: number): string {
  return num.format(n);
}

/** "₹28–42 LPA" or null when salary is hidden or missing. */
export function salaryRange(job: Pick<Job, 'salary_min_lpa' | 'salary_max_lpa' | 'show_salary'>): string | null {
  if (!job.show_salary) return null;
  const { salary_min_lpa: min, salary_max_lpa: max } = job;
  if (min == null && max == null) return null;
  if (min != null && max != null && min !== max) return `₹${formatLPA(min)}–${formatLPA(max)} LPA`;
  return `₹${formatLPA((min ?? max)!)} LPA`;
}

export function experienceRange(job: Pick<Job, 'experience_min' | 'experience_max'>): string | null {
  const { experience_min: a, experience_max: b } = job;
  if (a == null && b == null) return null;
  if (a === 0 && (b ?? 0) <= 1) return 'Freshers welcome';
  if (a != null && b != null) return `${a}–${b} yrs`;
  return a != null ? `${a}+ yrs` : `Up to ${b} yrs`;
}

export const EMPLOYMENT_LABEL: Record<EmploymentType, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  intern: 'Internship',
  contract: 'Contract',
};

export function locationLabel(job: Pick<Job, 'locations' | 'remote'>): string {
  const parts = [...job.locations];
  if (job.remote) parts.push('Remote');
  return parts.join(' · ') || 'Remote';
}

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return dateFmt.format(new Date(iso.length === 10 ? iso + 'T00:00:00Z' : iso));
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return shortFmt.format(new Date(iso.length === 10 ? iso + 'T00:00:00Z' : iso));
}

export function timeAgo(iso: string, now = new Date()): string {
  const s = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} d ago`;
  return formatDate(iso);
}

/** Treat date-only YYYY-MM-DD as end of day IST (23:59:59.999+05:30) so closing day stays open. */
export function validThroughMs(validThrough: string | null | undefined): number | null {
  if (!validThrough) return null;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(validThrough) ? `${validThrough}T23:59:59.999+05:30` : validThrough;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

export function isJobExpired(validThrough: string | null | undefined, now = new Date()): boolean {
  const ms = validThroughMs(validThrough);
  return ms !== null && ms < now.getTime();
}

export function isClosingSoon(job: Pick<Job, 'valid_through'>, now = new Date(), days = 7): boolean {
  const ms = validThroughMs(job.valid_through);
  if (ms === null) return false;
  const left = ms - now.getTime();
  return left > 0 && left < days * 86_400_000;
}

export function isRealCalendarDate(d: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const [y, m, day] = d.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, day!));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m! - 1 && dt.getUTCDate() === day;
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

/** Very small, safe text → HTML for job descriptions: paragraphs, "- " bullets, "## " headings. */
export function textToHtml(text: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let para: string[] = [];
  let bullets: string[] = [];
  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${para.map(esc).join('<br/>')}</p>`);
      para = [];
    }
  };
  const flushBullets = () => {
    if (bullets.length) {
      out.push(`<ul>${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`);
      bullets = [];
    }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushPara();
      flushBullets();
    } else if (/^##\s+/.test(line)) {
      flushPara();
      flushBullets();
      out.push(`<h3>${esc(line.replace(/^##\s+/, ''))}</h3>`);
    } else if (/^[-*]\s+/.test(line)) {
      flushPara();
      bullets.push(line.replace(/^[-*]\s+/, ''));
    } else {
      flushBullets();
      para.push(raw);
    }
  }
  flushPara();
  flushBullets();
  return out.join('');
}

/** Reverse of textToHtml, for the editor. */
export function htmlToText(html: string): string {
  return html
    .replace(/<h3>(.*?)<\/h3>/g, '## $1\n\n')
    .replace(/<ul>(.*?)<\/ul>/g, (_, inner: string) => inner.replace(/<li>(.*?)<\/li>/g, '- $1\n') + '\n')
    .replace(/<p>(.*?)<\/p>/g, (_, inner: string) => inner.replace(/<br\/?>/g, '\n') + '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .trim();
}

export function stripHtml(html: string): string {
  return htmlToText(html).replace(/\n+/g, ' ').replace(/^## /gm, '').replace(/- /g, '').trim();
}
