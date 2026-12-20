import Link from 'next/link';
import { HIRING_ROLES, JOB_EDIT_ROLES, can, requireRole } from '@/lib/auth';
import { db } from '@/lib/db';
import { visibleJobs } from '@/lib/scope';
import { isoDay } from '@/lib/domain/attribution';
import { EMPLOYMENT_LABEL, formatDate, isClosingSoon, locationLabel, salaryRange } from '@/lib/format';
import { Icon } from '@/components/brand';
import { MiniBars } from '@/components/charts';
import { EmptyState, PageHead } from '@/components/ui';
import type { JobStatus } from '@/lib/types';

const STATUS_BADGE: Record<JobStatus, string> = { draft: '', published: 'badge-green', paused: 'badge-amber', closed: 'badge-red' };
const STATUS_LABEL: Record<JobStatus, string> = { draft: 'Draft', published: 'Live', paused: 'Paused', closed: 'Closed' };

export default async function Jobs({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const session = await requireRole(HIRING_ROLES);
  const sp = await searchParams;
  const all = await visibleJobs(session);
  const jobs = sp.status ? all.filter((j) => j.status === sp.status) : all;
  const [applicants, views] = await Promise.all([db().list('applicants', { org_id: session.org.id }), db().list('page_views', { org_id: session.org.id })]);
  const now = new Date();
  const days = Array.from({ length: 14 }, (_, i) => isoDay(new Date(now.getTime() - (13 - i) * 86_400_000)));
  const editable = can(session, JOB_EDIT_ROLES);
  const tabs: { key?: JobStatus; label: string }[] = [{ label: 'All' }, { key: 'published', label: 'Live' }, { key: 'draft', label: 'Drafts' }, { key: 'paused', label: 'Paused' }, { key: 'closed', label: 'Closed' }];

  return (
    <>
      <PageHead title={editable ? 'Jobs' : 'My jobs'} sub="Live roles appear on the careers site and in Google’s job search, with JobPosting data on every page.">
        {editable && (
          <Link href="/app/jobs/new" className="btn btn-primary">
            <Icon name="plus" size={15} /> New job
          </Link>
        )}
      </PageHead>
      <nav className="tabs rise rise-1" aria-label="Filter by status" style={{ marginBottom: 14 }}>
        {tabs.map((t) => (
          <Link key={t.label} href={t.key ? `/app/jobs?status=${t.key}` : '/app/jobs'} className={(sp.status ?? undefined) === t.key ? 'on' : ''}>
            {t.label} <span className="n">{t.key ? all.filter((j) => j.status === t.key).length : all.length}</span>
          </Link>
        ))}
      </nav>
      <div className="card rise rise-2" style={{ overflow: 'hidden' }}>
        {jobs.length === 0 ? (
          <EmptyState icon={<Icon name="briefcase" size={18} />} title={all.length ? 'No jobs with this status' : 'No jobs yet'} body={all.length ? 'Pick another tab above.' : session.role === 'hiring_manager' ? 'Roles you are the hiring manager for will show up here.' : 'Create one here, or open a role in Atlas and it syncs over.'}>
            {editable && !all.length && (
              <Link href="/app/jobs/new" className="btn btn-primary btn-sm">
                <Icon name="plus" size={14} /> New job
              </Link>
            )}
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Views, 14 days</th>
                  <th className="r">Applicants</th>
                  <th className="r">Conversion</th>
                  <th>Closes</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => {
                  const jv = views.filter((x) => x.job_id === j.id);
                  const v = jv.reduce((s, x) => s + x.views, 0);
                  const apps = applicants.filter((a) => a.job_id === j.id).length;
                  const series = days.map((d) => jv.filter((x) => x.day === d).reduce((s, x) => s + x.views, 0));
                  return (
                    <tr key={j.id}>
                      <td style={{ minWidth: 260 }}>
                        <Link href={`/app/jobs/${j.id}`} className="cell-link">
                          {j.title}
                        </Link>
                        <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                          {j.department} · {locationLabel(j)} · {EMPLOYMENT_LABEL[j.employment_type]}
                          {salaryRange(j) ? ` · ${salaryRange(j)}` : ''}
                        </div>
                      </td>
                      <td>
                        <div className="wrap-gap" style={{ gap: 4 }}>
                          <span className={`badge badge-dot ${STATUS_BADGE[j.status]}`}>{STATUS_LABEL[j.status]}</span>
                          {j.status === 'published' && isClosingSoon(j, now) && <span className="badge badge-amber">Closing soon</span>}
                          {j.external_ref && (
                            <span className="badge badge-outline" title={`Atlas job ${j.external_ref}`}>
                              Atlas
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ width: 150 }}>
                        <div className="row" style={{ gap: 10 }}>
                          <div style={{ width: 70 }}>
                            <MiniBars values={series} label={`Daily views for ${j.title}`} />
                          </div>
                          <span className="tnum muted">{v.toLocaleString('en-IN')}</span>
                        </div>
                      </td>
                      <td className="r">
                        <Link href={`/app/inbox?job=${j.id}&tab=all`} className="cell-link">
                          {apps}
                        </Link>
                      </td>
                      <td className="r muted">{v ? `${((apps / v) * 100).toFixed(1)}%` : '—'}</td>
                      <td className="muted tnum" style={{ whiteSpace: 'nowrap' }}>
                        {j.valid_through ? formatDate(j.valid_through) : 'No end date'}
                      </td>
                      <td className="r">
                        {j.status !== 'draft' && (
                          <a href={`/c/${session.org.slug}/jobs/${j.slug}`} target="_blank" rel="noopener" className="btn btn-quiet btn-sm btn-icon" aria-label={`View ${j.title} on the careers site`} title="View on careers site">
                            <Icon name="external" size={14} />
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
