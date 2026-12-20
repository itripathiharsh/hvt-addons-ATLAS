import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { careersUrl, orgBySlug, trackPageView } from '@/lib/services/core';
import { jobBySlug } from '@/lib/services/jobs';
import { normaliseSource } from '@/lib/services/applications';
import { jobPostingJsonLd, serializeJsonLd } from '@/lib/jsonld';
import { EMPLOYMENT_LABEL, experienceRange, formatDate, isClosingSoon, isJobExpired, locationLabel, salaryRange, stripHtml } from '@/lib/format';
import { Icon } from '@/components/brand';
import { trackingQuery } from '@/components/careers';

type Props = { params: Promise<{ org: string; job: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function load(p: Props['params']) {
  const { org: o, job: j } = await p;
  const org = await orgBySlug(o);
  const job = org ? await jobBySlug(org.id, j) : null;
  return { org, job };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { org, job } = await load(params);
  if (!org || !job || job.status === 'draft') return {};
  const desc = `${job.title} at ${org.name} · ${locationLabel(job)}. ${stripHtml(job.description_html).slice(0, 140)}`;
  const url = `${careersUrl(org)}/jobs/${job.slug}`;
  return {
    title: `${job.title} · ${org.name}`,
    description: desc,
    alternates: { canonical: url },
    openGraph: { title: `${job.title} at ${org.name}`, description: desc, url, type: 'website' },
    twitter: { card: 'summary_large_image' },
    robots: job.status === 'published' ? undefined : { index: false },
  };
}

export default async function JobPage({ params, searchParams }: Props) {
  const { org, job } = await load(params);
  if (!org || !job || job.status === 'draft') notFound();
  const sp = await searchParams;
  const now = new Date();
  const open = job.status === 'published' && !isJobExpired(job.valid_through, now);
  const salary = salaryRange(job);
  const exp = experienceRange(job);
  const track = trackingQuery(sp);
  const url = `${careersUrl(org)}/jobs/${job.slug}`;
  const src = typeof sp.utm_source === 'string' ? sp.utm_source : typeof sp.src === 'string' ? sp.src : typeof sp.ref === 'string' ? 'referral' : '';
  await trackPageView(org.id, job.id, normaliseSource(src), 'view');
  const applyHref = `/c/${org.slug}/jobs/${job.slug}/apply${track}`;

  return (
    <>
      {open && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jobPostingJsonLd(job, org, url)) }} />}
      <section className="jp-head">
        <div className="wrap">
          <Link href={`/c/${org.slug}${track}#roles`} className="back-link rise">
            <Icon name="arrowLeft" size={14} /> All roles at {org.name}
          </Link>
          <div className="wrap-gap rise rise-1" style={{ marginTop: 10 }}>
            <span className="badge badge-brand">{job.department}</span>
            {isClosingSoon(job, now) && open && <span className="badge badge-amber">Closing {formatDate(job.valid_through)}</span>}
            {!open && <span className="badge badge-red">No longer accepting applications</span>}
          </div>
          <h1 className="rise rise-2">{job.title}</h1>
          <div className="jp-meta rise rise-3">
            <span>
              <Icon name="pin" size={15} /> {locationLabel(job)}
            </span>
            <span>
              <Icon name="briefcase" size={15} /> {EMPLOYMENT_LABEL[job.employment_type]}
            </span>
            {exp && (
              <span>
                <Icon name="clock" size={15} /> {exp}
              </span>
            )}
            {salary && <span className="pay">{salary}</span>}
          </div>
        </div>
      </section>

      <section className="wrap">
        <div className="job-layout">
          <article className="prose rise rise-3" dangerouslySetInnerHTML={{ __html: job.description_html }} />
          <aside className="job-side rise rise-4">
            <div className="card" style={{ padding: 20, display: 'grid', gap: 16 }}>
              {open ? (
                <Link href={applyHref} className="btn btn-brand btn-lg" style={{ width: '100%' }}>
                  Apply for this role <Icon name="arrow" size={15} />
                </Link>
              ) : (
                <div className="alert alert-info">
                  This role has closed.{' '}
                  <Link href={`/c/${org.slug}#roles`} className="link">
                    See open roles
                  </Link>
                </div>
              )}
              <dl className="facts">
                <div>
                  <dt>Team</dt>
                  <dd>{job.department}</dd>
                </div>
                <div>
                  <dt>Location</dt>
                  <dd>{locationLabel(job)}</dd>
                </div>
                <div>
                  <dt>Type</dt>
                  <dd>{EMPLOYMENT_LABEL[job.employment_type]}</dd>
                </div>
                {exp && (
                  <div>
                    <dt>Experience</dt>
                    <dd>{exp}</dd>
                  </div>
                )}
                {salary && (
                  <div>
                    <dt>Salary</dt>
                    <dd>{salary}</dd>
                  </div>
                )}
                <div>
                  <dt>Posted</dt>
                  <dd>{formatDate(job.published_at)}</dd>
                </div>
                {job.valid_through && (
                  <div>
                    <dt>Apply by</dt>
                    <dd>{formatDate(job.valid_through)}</dd>
                  </div>
                )}
              </dl>
              {job.skills.length > 0 && (
                <div>
                  <div className="label" style={{ marginBottom: 8 }}>
                    What you’ll use
                  </div>
                  <div className="chips">
                    {job.skills.map((s) => (
                      <span key={s} className="chip">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <p className="muted" style={{ fontSize: 13, padding: '0 4px' }}>
              Applying takes about three minutes and needs no account. A person reads every application.
            </p>
          </aside>
        </div>
      </section>

      {open && (
        <div className="apply-bar">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{job.title}</div>
            <div className="muted tnum" style={{ fontSize: 12.5 }}>
              {salary ?? locationLabel(job)}
            </div>
          </div>
          <Link href={applyHref} className="btn btn-brand" style={{ flex: 'none' }}>
            Apply <Icon name="arrow" size={14} />
          </Link>
        </div>
      )}
    </>
  );
}
