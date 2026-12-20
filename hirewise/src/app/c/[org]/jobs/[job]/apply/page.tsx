import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { orgBySlug, trackPageView } from '@/lib/services/core';
import { jobBySlug } from '@/lib/services/jobs';
import { APPLY_ERROR_TEXT, normaliseSource } from '@/lib/services/applications';
import { resolveReferralCode } from '@/lib/services/referrals';
import { refCookieName } from '@/lib/refcookie';
import { turnstileEnabled } from '@/lib/turnstile';
import { isJobExpired, locationLabel, initials } from '@/lib/format';
import { Icon } from '@/components/brand';
import { FileName } from '@/components/client';

type Props = { params: Promise<{ org: string; job: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata: Metadata = { robots: { index: false } };

export default async function ApplyPage({ params, searchParams }: Props) {
  const { org: o, job: j } = await params;
  const org = await orgBySlug(o);
  const job = org ? await jobBySlug(org.id, j) : null;
  if (!org || !job || job.status === 'draft') notFound();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const error = one('error') as keyof typeof APPLY_ERROR_TEXT;
  const jar = await cookies();
  const cookieRef = jar.get(refCookieName(org.slug))?.value ?? '';
  const ref = one('ref');
  const referrer = await resolveReferralCode(org.id, cookieRef || ref);
  const questions = (await db().list('screening_questions', { job_id: job.id })).sort((a, b) => a.position - b.position);
  const open = job.status === 'published' && !isJobExpired(job.valid_through, new Date());
  if (!error) await trackPageView(org.id, job.id, normaliseSource(referrer ? 'referral' : one('src')), 'apply_start');
  const ts = turnstileEnabled() ? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY : null;

  const sec = (n: string, title: string, sub?: string) => (
    <div className="fsec-title">
      <div className="n">{n}</div>
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
    </div>
  );

  return (
    <div className="apply-wrap">
      {ts && <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />}
      <div className="apply-head">
        <Link href={`/c/${org.slug}/jobs/${job.slug}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`} className="back-link rise">
          <Icon name="arrowLeft" size={14} /> Back to the role
        </Link>
        <h1 className="rise rise-1">Apply for {job.title}</h1>
        <p className="rise rise-2">
          {org.name} · {locationLabel(job)} · about three minutes, no account needed
        </p>
      </div>

      {referrer && (
        <div className="ref-banner rise rise-2" style={{ marginTop: 24 }}>
          <div className="avatar">{initials(referrer.person.name)}</div>
          <div style={{ fontSize: 14 }}>
            <b style={{ fontWeight: 600 }}>{referrer.person.name.split(' ')[0]} referred you.</b>
            <div className="secondary" style={{ fontSize: 13.5 }}>
              They’ll see whether your application is in process. Never your answers, and never any feedback.
            </div>
          </div>
        </div>
      )}

      {error && APPLY_ERROR_TEXT[error] && (
        <div className="alert alert-error rise" role="alert" style={{ marginTop: 20 }}>
          <Icon name="x" size={16} /> {APPLY_ERROR_TEXT[error]}
        </div>
      )}

      {!open ? (
        <div className="alert alert-info" style={{ marginTop: 24 }}>
          This role is no longer accepting applications.{' '}
          <Link href={`/c/${org.slug}#roles`} className="link">
            See open roles
          </Link>
        </div>
      ) : (
        <form action="/api/public/apply" method="post" encType="multipart/form-data" style={{ marginTop: 28 }}>
          <input type="hidden" name="org" value={org.slug} />
          <input type="hidden" name="job" value={job.slug} />
          <input type="hidden" name="ref" value={ref} />
          <input type="hidden" name="src" value={one('src')} />
          <input type="hidden" name="src_detail" value={one('src_detail')} />
          {/* Honeypot: hidden from people and screen readers; bots fill it in. */}
          <div className="hp" aria-hidden>
            <label>
              Company website
              <input type="text" name="company_website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <div className="fsec rise rise-2">
            {sec('01', 'About you', 'So the team can reach you.')}
            <div className="fsec-body">
              <label className="field">
                <span>Full name</span>
                <input className="input" name="name" required autoComplete="name" maxLength={120} />
              </label>
              <div className="grid-2">
                <label className="field">
                  <span>Email</span>
                  <input className="input" type="email" name="email" required autoComplete="email" inputMode="email" maxLength={200} />
                </label>
                <label className="field">
                  <span>Phone</span>
                  <input className="input" type="tel" name="phone" required autoComplete="tel" inputMode="tel" placeholder="+91 98xxx xxxxx" maxLength={30} />
                </label>
              </div>
              <label className="field">
                <span>Current city</span>
                <input className="input" name="city" required autoComplete="address-level2" placeholder="e.g. Pune" maxLength={80} />
              </label>
              <div className="grid-3">
                <label className="field">
                  <span>
                    LinkedIn <span className="hint">optional</span>
                  </span>
                  <input className="input" name="linkedin" inputMode="url" placeholder="linkedin.com/in/…" />
                </label>
                <label className="field">
                  <span>
                    GitHub <span className="hint">optional</span>
                  </span>
                  <input className="input" name="github" inputMode="url" placeholder="github.com/…" />
                </label>
                <label className="field">
                  <span>
                    Portfolio <span className="hint">optional</span>
                  </span>
                  <input className="input" name="portfolio" inputMode="url" placeholder="yoursite.com" />
                </label>
              </div>
            </div>
          </div>

          <div className="fsec rise rise-3">
            {sec('02', 'Resume', 'PDF or Word, up to 5 MB.')}
            <div className="fsec-body">
              <label className="file-drop">
                <span className="ico">
                  <Icon name="file" size={20} />
                </span>
                <b style={{ fontWeight: 600, fontSize: 14.5 }}>Choose your resume</b>
                <input
                  id="resume"
                  type="file"
                  name="resume"
                  required
                  aria-label="Resume"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                />
                <FileName inputId="resume" />
              </label>
            </div>
          </div>

          <div className="fsec rise rise-4">
            {sec('03', 'Notice and pay', 'Asked for every role in India. CTC in lakhs per annum.')}
            <div className="fsec-body">
              <div className="grid-3">
                <label className="field">
                  <span>Notice period (days)</span>
                  <input className="input" type="number" name="notice_days" min={0} max={365} inputMode="numeric" placeholder="60" />
                </label>
                <label className="field">
                  <span>Current CTC (₹ LPA)</span>
                  <input className="input" type="number" name="current_ctc_lpa" min={0} max={1000} step="0.1" inputMode="decimal" placeholder="18" />
                </label>
                <label className="field">
                  <span>Expected CTC (₹ LPA)</span>
                  <input className="input" type="number" name="expected_ctc_lpa" min={0} max={1000} step="0.1" inputMode="decimal" placeholder="24" />
                </label>
              </div>
            </div>
          </div>

          {questions.length > 0 && (
            <div className="fsec rise rise-5">
              {sec('04', 'From the team', 'A few questions about this role.')}
              <div className="fsec-body">
                {questions.map((q) => (
                  <label key={q.id} className="field">
                    <span>
                      {q.label}
                      {!q.required && <span className="hint">optional</span>}
                    </span>
                    {q.kind === 'yes_no' ? (
                      <select className="select" name={`q_${q.id}`} required={q.required} defaultValue="">
                        <option value="" disabled>
                          Choose…
                        </option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    ) : q.kind === 'choice' ? (
                      <select className="select" name={`q_${q.id}`} required={q.required} defaultValue="">
                        <option value="" disabled>
                          Choose…
                        </option>
                        {q.options.map((op) => (
                          <option key={op}>{op}</option>
                        ))}
                      </select>
                    ) : q.kind === 'number' || q.kind === 'notice_days' || q.kind === 'ctc' ? (
                      <input className="input" type="number" step="any" inputMode="decimal" name={`q_${q.id}`} required={q.required} />
                    ) : (
                      <textarea className="textarea" name={`q_${q.id}`} required={q.required} maxLength={2000} style={{ minHeight: 96 }} />
                    )}
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="submit-row rise rise-6">
            <label className="check" style={{ maxWidth: 520 }}>
              <input type="checkbox" name="consent" value="yes" required />
              <span>
                {org.name} may use the details and resume I share to consider me for this and similar roles, and keep them for {org.retention_months}{' '}
                months. I can ask for them to be deleted at any time.
              </span>
            </label>
            {ts && <div className="cf-turnstile" data-sitekey={ts} />}
            <button type="submit" className="btn btn-brand btn-lg">
              Submit application <Icon name="arrow" size={15} />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
