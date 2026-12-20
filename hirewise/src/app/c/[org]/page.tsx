import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { careersUrl, orgBySlug, trackPageView } from '@/lib/services/core';
import { publishedJobs } from '@/lib/services/jobs';
import { normaliseSource } from '@/lib/services/applications';
import { JobRow, trackingQuery } from '@/components/careers';
import { EMPLOYMENT_LABEL } from '@/lib/format';
import type { EmploymentType, Job } from '@/lib/types';

type Props = { params: Promise<{ org: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const org = await orgBySlug((await params).org);
  if (!org) return {};
  return {
    title: `Careers at ${org.name}`,
    description: org.tagline,
    alternates: { canonical: careersUrl(org) },
    openGraph: { title: `Careers at ${org.name}`, description: org.tagline, type: 'website' },
  };
}

export default async function CareersHome({ params, searchParams }: Props) {
  const org = await orgBySlug((await params).org);
  if (!org) notFound();
  const sp = await searchParams;
  const now = new Date();
  const all = await publishedJobs(org.id, now);
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const dept = one('department');
  const loc = one('location');
  const type = one('type');
  const jobs = all.filter(
    (j) => (!dept || j.department === dept) && (!loc || (loc === 'Remote' ? j.remote : j.locations.includes(loc))) && (!type || j.employment_type === type),
  );
  const departments = [...new Set(all.map((j) => j.department))].sort();
  const locations = [...new Set([...all.flatMap((j) => j.locations), ...(all.some((j) => j.remote) ? ['Remote'] : [])])];
  const types = [...new Set(all.map((j) => j.employment_type))] as EmploymentType[];
  const track = trackingQuery(sp);
  await trackPageView(org.id, null, normaliseSource(one('utm_source') || one('src') || (one('ref') ? 'referral' : '')), 'view');

  const groups = new Map<string, Job[]>();
  for (const j of jobs) groups.set(j.department, [...(groups.get(j.department) ?? []), j]);
  const filtered = !!(dept || loc || type);

  return (
    <>
      <section className="c-hero">
        <div className="wrap c-hero-grid">
          <div>
            <div className="c-kicker rise">
              <i aria-hidden /> Careers at {org.name}
            </div>
            <h1 className="rise rise-1">{org.tagline}</h1>
            <p className="lede rise rise-2">{org.about}</p>
            <div className="row rise rise-3" style={{ marginTop: 28, gap: 10, flexWrap: 'wrap' }}>
              <a href="#roles" className="btn btn-brand btn-lg">
                See {all.length} open role{all.length === 1 ? '' : 's'}
              </a>
              <a href="#life" className="btn btn-quiet btn-lg">
                How we work
              </a>
            </div>
            <div className="c-facts rise rise-4">
              <div>
                <b>{all.length}</b>
                <span>open roles</span>
              </div>
              <div>
                <b>{departments.length}</b>
                <span>teams hiring</span>
              </div>
              <div>
                <b>{org.locations.length}</b>
                <span>{org.locations.join(' and ')}</span>
              </div>
            </div>
          </div>
          <div className="c-cover rise rise-2" aria-hidden>
            <div className="c-cover-lines" />
            <div className="c-cover-cap">
              <b>{org.locations[0] ? `${org.locations[0]} studio` : org.name}</b>
              <span>
                {org.name}
                <br />
                {org.locations.join(' · ')}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="c-section" id="roles" style={{ paddingTop: 32, scrollMarginTop: 60 }}>
        <div className="wrap">
          <div className="c-section-head">
            <h2>Open roles</h2>
            <span className="muted tnum" style={{ fontSize: 14 }}>
              {filtered ? `${jobs.length} of ${all.length} shown` : `${all.length} role${all.length === 1 ? '' : 's'}`}
            </span>
          </div>
          {/* A plain GET form, so filtering works with JavaScript off. */}
          <form className="filters" method="get" action="#roles">
            <select className="select" name="department" defaultValue={dept} aria-label="Team">
              <option value="">All teams</option>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <select className="select" name="location" defaultValue={loc} aria-label="Location">
              <option value="">All locations</option>
              {locations.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            <select className="select" name="type" defaultValue={type} aria-label="Type">
              <option value="">All types</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {EMPLOYMENT_LABEL[t]}
                </option>
              ))}
            </select>
            {['ref', 'utm_source', 'src'].map((k) => (one(k) ? <input key={k} type="hidden" name={k} value={one(k)} /> : null))}
            <button className="btn btn-ink" type="submit">
              Filter
            </button>
            {filtered && (
              <a className="btn btn-quiet" href={`/c/${org.slug}${track}#roles`}>
                Clear
              </a>
            )}
          </form>
          {[...groups.entries()].map(([d, list]) => (
            <div key={d} className="job-group">
              <div className="job-group-head">
                <h3>{d}</h3>
                <span>{list.length}</span>
              </div>
              <div className="job-list">
                {list.map((j) => (
                  <JobRow key={j.id} job={j} href={`/c/${org.slug}/jobs/${j.slug}${track}`} now={now} />
                ))}
              </div>
            </div>
          ))}
          {jobs.length === 0 && (
            <div className="card empty">
              <h3>{filtered ? 'No roles match those filters' : 'No open roles right now'}</h3>
              <p>{filtered ? 'Try another team or location.' : `Check back soon, or ask someone at ${org.name} to refer you.`}</p>
            </div>
          )}
        </div>
      </section>

      <section className="c-section" id="life" style={{ background: 'var(--card)', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', scrollMarginTop: 60 }}>
        <div className="wrap c-life">
          <div>
            <div className="eyebrow" style={{ color: 'var(--brand)' }}>
              Life at {org.name}
            </div>
            <h2 className="c-h2" style={{ marginTop: 10 }}>
              Why people join
            </h2>
            {org.life_at && (
              <p className="pull" style={{ marginTop: 28 }}>
                {org.life_at}
              </p>
            )}
            {org.locations.length > 0 && (
              <div className="c-places">
                {org.locations.map((l) => (
                  <span key={l} className="chip">
                    {l}
                  </span>
                ))}
                {all.some((j) => j.remote) && <span className="chip">Remote in India</span>}
              </div>
            )}
          </div>
          <div className="perks">
            {org.perks.map((p, i) => (
              <div key={p.title} className="perk">
                <span className="n">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h3>{p.title}</h3>
                  {p.body && <p>{p.body}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
