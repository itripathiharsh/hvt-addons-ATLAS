import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { orgBySlug } from '@/lib/services/core';
import { jobBySlug, publishedJobs } from '@/lib/services/jobs';
import { resolveReferralCode } from '@/lib/services/referrals';
import { EMPLOYMENT_LABEL, initials, locationLabel, salaryRange } from '@/lib/format';
import { Icon } from '@/components/brand';
import { JobRow } from '@/components/careers';

type Props = { params: Promise<{ org: string; code: string; job?: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { org: o, code, job: j } = await params;
  const org = await orgBySlug(o);
  const r = org ? await resolveReferralCode(org.id, code) : null;
  const found = org && j?.[0] ? await jobBySlug(org.id, j[0]) : null;
  const job = found && found.status !== 'draft' ? found : null;
  if (!org || !r) return {};
  const first = r.person.name.split(' ')[0];
  return {
    title: job ? `${first} referred you for ${job.title} at ${org.name}` : `${first} invited you to ${org.name}`,
    robots: { index: false },
  };
}

/** "Ananya referred you". The middleware has already set the first-touch cookie. */
export default async function ReferralLanding({ params }: Props) {
  const { org: o, code, job: j } = await params;
  const org = await orgBySlug(o);
  if (!org) notFound();
  const r = await resolveReferralCode(org.id, code);
  if (!r) notFound();
  await db().update('referral_links', r.link.id, { clicks: r.link.clicks + 1 });
  // Drafts are never public: a link to an unpublished role behaves like a link to the company.
  const found = j?.[0] ? await jobBySlug(org.id, j[0]) : null;
  const job = found && found.status !== 'draft' ? found : null;
  const jobs = job && job.status === 'published' ? [] : await publishedJobs(org.id);
  const first = r.person.name.split(' ')[0];
  const q = `?ref=${encodeURIComponent(r.link.code)}`;
  const now = new Date();

  return (
    <>
      <section className="c-hero" style={{ paddingBottom: 40 }}>
        <div className="wrap" style={{ maxWidth: 860 }}>
          <div className="ref-banner rise" style={{ display: 'inline-flex', paddingRight: 22, maxWidth: '100%' }}>
            <div className="avatar avatar-lg" style={{ background: 'var(--brand)' }}>
              {initials(r.person.name)}
            </div>
            <div>
              <b style={{ fontWeight: 600 }}>{r.person.name}</b>
              <div className="secondary" style={{ fontSize: 14 }}>
                {r.person.department ? `${r.person.department} · ` : ''}
                {org.name}
              </div>
            </div>
          </div>
          <h1 className="rise rise-1" style={{ marginTop: 24 }}>
            {job ? (
              <>
                {first} referred you for <span style={{ color: 'var(--brand)' }}>{job.title}</span>.
              </>
            ) : (
              <>
                {first} thinks you’d love working at <span style={{ color: 'var(--brand)' }}>{org.name}</span>.
              </>
            )}
          </h1>
          <p className="lede rise rise-2">{org.tagline}</p>
          {job && job.status === 'published' && (
            <div className="card card-pad rise rise-3" style={{ marginTop: 28, display: 'grid', gap: 14 }}>
              <div className="wrap-gap" style={{ color: 'var(--ink-2)', gap: 16, fontSize: 14 }}>
                <span className="row" style={{ gap: 6 }}>
                  <Icon name="pin" size={15} /> {locationLabel(job)}
                </span>
                <span>{EMPLOYMENT_LABEL[job.employment_type]}</span>
                {salaryRange(job) && <b style={{ color: 'var(--ink)', fontWeight: 600 }}>{salaryRange(job)}</b>}
              </div>
              <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
                <Link href={`/c/${org.slug}/jobs/${job.slug}/apply${q}`} className="btn btn-brand btn-lg">
                  Apply now <Icon name="arrow" size={16} />
                </Link>
                <Link href={`/c/${org.slug}/jobs/${job.slug}${q}`} className="btn btn-ghost btn-lg">
                  Read about the role
                </Link>
              </div>
            </div>
          )}
          <p className="muted rise rise-4" style={{ marginTop: 18, fontSize: 13.5 }}>
            {first} gets credit if you apply in the next {org.referral_window_days} days. They’ll see whether your application is in process,
            never your answers or feedback.
          </p>
        </div>
      </section>
      {jobs.length > 0 && (
        <section className="c-section" style={{ paddingTop: 8 }}>
          <div className="wrap" style={{ maxWidth: 860 }}>
            <h2 style={{ marginBottom: 12 }}>{job ? 'That role has closed, but these are open' : 'Open roles'}</h2>
            <div className="job-list">
              {jobs.map((x) => (
                <JobRow key={x.id} job={x} href={`/c/${org.slug}/jobs/${x.slug}${q}`} now={now} />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
