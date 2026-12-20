import Link from 'next/link';
import { redirect } from 'next/navigation';
import { HIRING_ROLES, can, requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { visibleApplicants, visibleJobs } from '@/lib/scope';
import { formatDate, formatINR, initials, isClosingSoon, timeAgo } from '@/lib/format';
import { isoDay } from '@/lib/domain/attribution';
import { Icon } from '@/components/brand';
import { HBars, LineChart, MiniBars } from '@/components/charts';
import { ApplicantStatusBadge, EmptyState, PageHead, SOURCE_LABEL, SourceBadge } from '@/components/ui';
import type { Source } from '@/lib/types';

const hourIST = (d: Date) => Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(d));

export default async function Overview({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const session = await requireSession();
  if (!can(session, HIRING_ROLES)) redirect('/app/referrals/mine');
  const sp = await searchParams;
  const { org } = session;
  const jobs = await visibleJobs(session);
  const applicants = await visibleApplicants(session, jobs);
  const jobIds = new Set(jobs.map((j) => j.id));
  const [views, allReferrals] = await Promise.all([db().list('page_views', { org_id: org.id }), db().list('referrals', { org_id: org.id })]);
  // Hiring managers only see referrals for their own roles.
  const referrals = session.role === 'hiring_manager' ? allReferrals.filter((r) => r.job_id && jobIds.has(r.job_id)) : allReferrals;
  const now = new Date();
  const today = isoDay(now);
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const twoWeeks = isoDay(new Date(now.getTime() - 13 * 86_400_000));
  const open = jobs.filter((j) => j.status === 'published');
  const thisWeek = applicants.filter((a) => a.created_at >= weekAgo);
  const waiting = applicants.filter((a) => a.status === 'received');
  const jobViews = views.filter((v) => v.job_id && jobIds.has(v.job_id) && v.day >= twoWeeks);
  const totalViews = jobViews.reduce((s, v) => s + v.views, 0);
  const applyStarts = jobViews.reduce((s, v) => s + v.apply_starts, 0);
  const recentApps = applicants.filter((a) => a.created_at.slice(0, 10) >= twoWeeks).length;
  const refHires = referrals.filter((r) => ['hired', 'bonus_pending', 'bonus_paid'].includes(r.status));
  const pendingBonus = referrals.filter((r) => r.status === 'bonus_pending');
  const dueNow = pendingBonus.filter((r) => r.bonus_payable_on && r.bonus_payable_on <= today);
  const closing = open.filter((j) => isClosingSoon(j, now));

  const bySource = new Map<Source, number>();
  for (const a of applicants) bySource.set(a.source, (bySource.get(a.source) ?? 0) + 1);
  const sources = [...bySource.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => ({ label: SOURCE_LABEL[s], value: n }));

  const days: { day: string; value: number }[] = [];
  for (let d = 13; d >= 0; d--) {
    const day = isoDay(new Date(now.getTime() - d * 86_400_000));
    days.push({ day, value: jobViews.filter((v) => v.day === day).reduce((s, v) => s + v.views, 0) });
  }
  const h = hourIST(now);
  const pct = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(1)}%` : '—');

  const attention = [
    waiting.length > 0 && { icon: 'inbox' as const, text: `${waiting.length} new application${waiting.length === 1 ? '' : 's'} waiting for a first look`, href: '/app/inbox?tab=received', cta: 'Review' },
    dueNow.length > 0 && can(session, ['owner', 'admin']) && { icon: 'rupee' as const, text: `${dueNow.length} referral bonus${dueNow.length === 1 ? ' is' : 'es are'} past probation and ready to pay`, href: '/app/referrals?status=bonus_pending', cta: 'Pay' },
    ...closing.map((j) => ({ icon: 'clock' as const, text: `${j.title} stops taking applications on ${formatDate(j.valid_through)}`, href: `/app/jobs/${j.id}`, cta: 'Extend' })),
  ].filter(Boolean) as { icon: 'inbox' | 'rupee' | 'clock'; text: string; href: string; cta: string }[];

  return (
    <>
      {sp.denied && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          <Icon name="shield" size={16} /> Your role can’t open that page.
        </div>
      )}
      <PageHead
        title={`Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}, ${session.person.name.split(' ')[0]}`}
        sub={session.role === 'hiring_manager' ? `Your ${jobs.length} role${jobs.length === 1 ? '' : 's'} and the people who applied.` : `Hiring at ${org.name}, as of ${formatDate(now.toISOString())}.`}
      >
        <a href={`/c/${org.slug}`} target="_blank" rel="noopener" className="btn btn-ghost">
          <Icon name="external" size={14} /> Careers site
        </a>
        {session.role !== 'hiring_manager' && (
          <Link href="/app/jobs/new" className="btn btn-primary">
            <Icon name="plus" size={15} /> New job
          </Link>
        )}
      </PageHead>

      <div className="stats rise rise-1">
        {[
          { k: 'Open roles', v: open.length, d: `${jobs.length - open.length} draft, paused or closed` },
          { k: 'Applications, last 7 days', v: thisWeek.length, d: `${waiting.length} not opened yet` },
          { k: 'Hires from referrals', v: refHires.length, d: `from ${referrals.length} referrals` },
          { k: 'Bonuses pending', v: formatINR(pendingBonus.reduce((s, r) => s + (r.bonus_amount ?? 0), 0)), d: `${dueNow.length} due now · after probation` },
        ].map((s) => (
          <div key={s.k} className="stat">
            <div className="k">{s.k}</div>
            <div className="v">{s.v}</div>
            <div className="d">{s.d}</div>
          </div>
        ))}
      </div>

      <div className="two-col" style={{ marginTop: 16 }}>
        <section className="card rise rise-2">
          <div className="card-head">
            <div>
              <div className="card-title">Job page views</div>
              <div className="card-sub">Last 14 days, all your roles</div>
            </div>
            <span className="badge badge-outline tnum">{totalViews.toLocaleString('en-IN')} views</span>
          </div>
          <div style={{ padding: '14px 18px 4px' }}>
            <LineChart points={days} label="Job page views per day for the last 14 days" />
          </div>
          <div style={{ padding: '0 18px 18px' }}>
            <div className="funnel">
              <div>
                <div className="k">Views</div>
                <div className="v">{totalViews.toLocaleString('en-IN')}</div>
                <div className="p">14 days</div>
              </div>
              <div>
                <div className="k">Started applying</div>
                <div className="v">{applyStarts.toLocaleString('en-IN')}</div>
                <div className="p">{pct(applyStarts, totalViews)} of views</div>
              </div>
              <div>
                <div className="k">Applied</div>
                <div className="v">{recentApps}</div>
                <div className="p">{pct(recentApps, applyStarts)} of starts</div>
              </div>
            </div>
          </div>
        </section>

        <div className="stack">
          <section className="card rise rise-3">
            <div className="card-head">
              <div>
                <div className="card-title">Where applicants come from</div>
                <div className="card-sub">All time · {applicants.length} applicants</div>
              </div>
            </div>
            <div style={{ padding: 18 }}>
              {sources.length ? <HBars rows={sources} accent="Referral" /> : <EmptyState title="No applicants yet" body="Share a role and they’ll show up here, by source." />}
            </div>
          </section>
          <section className="card rise rise-4">
            <div className="card-head">
              <div className="card-title">Needs attention</div>
              <span className="card-sub tnum">{attention.length}</span>
            </div>
            {attention.length === 0 ? (
              <EmptyState icon={<Icon name="check" size={18} />} title="All clear" body="Nothing is waiting on you right now." />
            ) : (
              <div>
                {attention.map((a) => (
                  <Link key={a.text} href={a.href} className="irow" style={{ gridTemplateColumns: '20px minmax(0,1fr) auto', alignItems: 'center' }}>
                    <Icon name={a.icon} size={16} style={{ color: 'var(--ink-4)' }} />
                    <span style={{ fontSize: 13.5 }}>{a.text}</span>
                    <span className="link" style={{ fontSize: 12.5 }}>
                      {a.cta}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <div className="two-col" style={{ marginTop: 16 }}>
        <section className="card rise rise-4" style={{ overflow: 'hidden' }}>
          <div className="card-head">
            <div className="card-title">Latest applicants</div>
            <Link href="/app/inbox" className="btn btn-quiet btn-sm">
              Open inbox <Icon name="arrow" size={13} />
            </Link>
          </div>
          {applicants.length === 0 ? (
            <EmptyState icon={<Icon name="inbox" size={18} />} title="No applicants yet" body="When someone applies on the careers site, they land here with their resume." />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>Source</th>
                    <th>Status</th>
                    <th className="r">Applied</th>
                  </tr>
                </thead>
                <tbody>
                  {applicants.slice(0, 6).map((a) => (
                    <tr key={a.id}>
                      <td>
                        <Link href={`/app/inbox?id=${a.id}`} className="row" style={{ gap: 10 }}>
                          <span className="avatar">{initials(a.name)}</span>
                          <span style={{ minWidth: 0 }}>
                            <span className="cell-link" style={{ display: 'block', fontWeight: 550 }}>
                              {a.name}
                            </span>
                            <span className="muted" style={{ fontSize: 12.5 }}>
                              {jobs.find((j) => j.id === a.job_id)?.title}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <SourceBadge source={a.source} />
                      </td>
                      <td>
                        <ApplicantStatusBadge status={a.status} />
                      </td>
                      <td className="r muted">{timeAgo(a.created_at, now)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card rise rise-5">
          <div className="card-head">
            <div className="card-title">Open roles</div>
            <Link href="/app/jobs" className="btn btn-quiet btn-sm">
              All jobs <Icon name="arrow" size={13} />
            </Link>
          </div>
          {open.length === 0 ? (
            <EmptyState icon={<Icon name="briefcase" size={18} />} title="No open roles" body="Publish a job and it appears on the careers site and in Google’s job search." />
          ) : (
            open.slice(0, 6).map((j) => {
              const series = days.map((d) => views.filter((v) => v.job_id === j.id && v.day === d.day).reduce((s, v) => s + v.views, 0));
              const apps = applicants.filter((a) => a.job_id === j.id).length;
              return (
                <Link key={j.id} href={`/app/jobs/${j.id}`} className="irow" style={{ gridTemplateColumns: 'minmax(0,1fr) 72px 40px', alignItems: 'center' }}>
                  <span style={{ minWidth: 0 }}>
                    <span className="nm" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {j.title}
                    </span>
                    <span className="meta" style={{ display: 'block' }}>
                      {j.department}
                    </span>
                  </span>
                  <MiniBars values={series} label={`Daily views for ${j.title}`} />
                  <span className="tnum" style={{ textAlign: 'right', fontWeight: 600 }} title="Applicants">
                    {apps}
                  </span>
                </Link>
              );
            })
          )}
        </section>
      </div>
    </>
  );
}
