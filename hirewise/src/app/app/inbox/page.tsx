import Link from 'next/link';
import { HIRING_ROLES, requireRole } from '@/lib/auth';
import { db } from '@/lib/db';
import { visibleApplicants, visibleJobs } from '@/lib/scope';
import { formatDate, formatINR, initials, timeAgo } from '@/lib/format';
import { daysUntilPayable } from '@/lib/domain/bonus';
import { ApplicantStatusBadge, EmptyState, PageHead, ReferralStatusBadge, SourceBadge } from '@/components/ui';
import { Icon } from '@/components/brand';
import { updateApplicantStatus } from '../actions';
import type { ApplicantStatus } from '@/lib/types';

const TABS: { key: string; label: string; match: (s: ApplicantStatus) => boolean }[] = [
  { key: 'active', label: 'Active', match: (s) => ['received', 'in_review', 'shortlisted'].includes(s) },
  { key: 'received', label: 'New', match: (s) => s === 'received' },
  { key: 'shortlisted', label: 'Shortlisted', match: (s) => s === 'shortlisted' },
  { key: 'hired', label: 'Hired', match: (s) => s === 'hired' },
  { key: 'rejected', label: 'Closed', match: (s) => s === 'rejected' || s === 'withdrawn' },
  { key: 'all', label: 'All', match: () => true },
];

const ACTIONS: { status: ApplicantStatus; label: string; cls: string }[] = [
  { status: 'in_review', label: 'In review', cls: 'btn btn-ghost btn-sm' },
  { status: 'shortlisted', label: 'Shortlist', cls: 'btn btn-primary btn-sm' },
  { status: 'hired', label: 'Mark hired', cls: 'btn btn-success btn-sm' },
  { status: 'rejected', label: 'Reject', cls: 'btn btn-danger btn-sm' },
];

type SP = { job?: string; tab?: string; deleted?: string; id?: string; q?: string };

export default async function Inbox({ searchParams }: { searchParams: Promise<SP> }) {
  const session = await requireRole(HIRING_ROLES);
  const sp = await searchParams;
  const jobs = await visibleJobs(session);
  const all = await visibleApplicants(session, jobs);
  const [people, referrals] = await Promise.all([db().list('people'), db().list('referrals', { org_id: session.org.id })]);
  const q = (sp.q ?? '').trim().toLowerCase();
  const inScope = all.filter((a) => (!sp.job || a.job_id === sp.job) && (!q || `${a.name} ${a.email} ${a.city}`.toLowerCase().includes(q)));
  // Opening a candidate by id (from ⌘K or the overview) switches to "All" if they are not in the current tab.
  const requested = sp.id ? all.find((a) => a.id === sp.id) : undefined;
  let tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0]!;
  if (requested && !tab.match(requested.status) && !sp.tab) tab = TABS[TABS.length - 1]!;
  const rows = inScope.filter((a) => tab.match(a.status));
  const selected = (requested && rows.find((a) => a.id === requested.id)) ?? rows[0] ?? null;
  const now = new Date();

  const qs = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    const merged: SP = { job: sp.job, tab: tab.key === 'active' ? undefined : tab.key, q: sp.q, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : '';
  };

  const job = selected ? jobs.find((j) => j.id === selected.job_id) : null;
  const referral = selected?.referral_id ? referrals.find((r) => r.id === selected.referral_id) : null;
  const referrer = referral ? people.find((p) => p.id === referral.referrer_id) : null;
  const questions = selected ? (await db().list('screening_questions', { job_id: selected.job_id })).sort((a, b) => a.position - b.position) : [];
  const back = `/app/inbox${qs({ id: selected?.id })}`;

  return (
    <>
      <PageHead title="Candidates" sub="Everyone who applied, where they came from, and a quick first decision. The full pipeline lives in Atlas Hiring.">
        <a className="btn btn-ghost" href={`/c/${session.org.slug}`} target="_blank" rel="noopener">
          <Icon name="external" size={14} /> Careers site
        </a>
      </PageHead>
      {sp.deleted && (
        <div className="alert alert-success" style={{ marginBottom: 14 }}>
          <Icon name="check" size={16} /> The applicant and their resume were deleted, and the deletion was logged.
        </div>
      )}

      <nav className="tabs rise rise-1" aria-label="Filter by status">
        {TABS.map((t) => (
          <Link key={t.key} href={`/app/inbox${qs({ tab: t.key === 'active' ? undefined : t.key })}`} className={t.key === tab.key ? 'on' : ''}>
            {t.label} <span className="n">{inScope.filter((a) => t.match(a.status)).length}</span>
          </Link>
        ))}
      </nav>

      <div className="card inbox rise rise-2" style={{ marginTop: 14 }}>
        <div className="inbox-list">
          <form method="get" className="inbox-tools">
            {tab.key !== 'active' && <input type="hidden" name="tab" value={tab.key} />}
            <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
              <Icon name="search" size={14} style={{ position: 'absolute', left: 9, top: 8, color: 'var(--ink-4)' }} />
              <input name="q" defaultValue={sp.q ?? ''} className="input input-sm" placeholder="Name, email or city" aria-label="Search candidates" style={{ paddingLeft: 28 }} />
            </div>
            <select name="job" defaultValue={sp.job ?? ''} className="select input-sm" style={{ width: 'auto', maxWidth: 190 }} aria-label="Filter by job">
              <option value="">All roles</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
            <button className="btn btn-ghost btn-sm">Apply</button>
          </form>
          <div className="inbox-rows">
            {rows.map((a) => {
              const j = jobs.find((x) => x.id === a.job_id);
              const ref = a.referral_id ? referrals.find((r) => r.id === a.referral_id) : null;
              const by = ref ? people.find((p) => p.id === ref.referrer_id) : null;
              return (
                <Link key={a.id} href={`/app/inbox${qs({ id: a.id })}#preview`} scroll={false} className={`irow${selected?.id === a.id ? ' sel' : ''}`} aria-current={selected?.id === a.id ? 'true' : undefined}>
                  <span className="avatar">{initials(a.name)}</span>
                  <span style={{ minWidth: 0 }}>
                    <span className="nm">
                      {a.status === 'received' && <i className="new" aria-label="New" />}
                      {a.name}
                    </span>
                    <span className="meta" style={{ display: 'block' }}>
                      {j?.title} · {a.city}
                    </span>
                    <span className="tags">
                      <SourceBadge source={a.source} detail={by ? by.name.split(' ')[0] : null} />
                      {a.status !== 'received' && <ApplicantStatusBadge status={a.status} />}
                      {a.flags.length > 0 && (
                        <span className="badge badge-amber" title={a.flags.join(', ')}>
                          <Icon name="flag" size={11} /> Flag
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="when">{timeAgo(a.created_at, now)}</span>
                </Link>
              );
            })}
            {rows.length === 0 && (
              <EmptyState icon={<Icon name="inbox" size={18} />} title={q || sp.job ? 'No one matches' : 'Nothing in this view'} body={q || sp.job ? 'Try a different name, or clear the role filter.' : 'New applications from the careers site land here.'}>
                {(q || sp.job) && (
                  <Link className="btn btn-ghost btn-sm" href={`/app/inbox${tab.key === 'active' ? '' : `?tab=${tab.key}`}`}>
                    Clear filters
                  </Link>
                )}
              </EmptyState>
            )}
          </div>
        </div>

        <section className="preview" id="preview" aria-label="Candidate preview">
          {!selected ? (
            <EmptyState icon={<Icon name="user" size={18} />} title="Pick a candidate" body="Their details, resume and referral show up here." />
          ) : (
            <>
              <div className="preview-head">
                <div className="between" style={{ alignItems: 'flex-start' }}>
                  <div className="row" style={{ gap: 12, minWidth: 0 }}>
                    <span className="avatar avatar-lg">{initials(selected.name)}</span>
                    <div style={{ minWidth: 0 }}>
                      <h2>{selected.name}</h2>
                      <div className="muted" style={{ fontSize: 13 }}>
                        {job?.title} · applied {timeAgo(selected.created_at, now)}
                      </div>
                    </div>
                  </div>
                  <Link href={`/app/inbox/${selected.id}`} className="btn btn-quiet btn-sm" title="Open the full page">
                    Full page <Icon name="external" size={12} />
                  </Link>
                </div>
                <div className="wrap-gap">
                  <ApplicantStatusBadge status={selected.status} />
                  {ACTIONS.filter((x) => x.status !== selected.status).map((x) => (
                    <form key={x.status} action={updateApplicantStatus}>
                      <input type="hidden" name="id" value={selected.id} />
                      <input type="hidden" name="status" value={x.status} />
                      <input type="hidden" name="back" value={back} />
                      <button className={x.cls}>{x.label}</button>
                    </form>
                  ))}
                </div>
              </div>
              <div className="preview-body">
                <div className="kv">
                  <div>
                    <div className="k">Notice</div>
                    <div className="v">{selected.notice_days != null ? `${selected.notice_days} days` : '—'}</div>
                  </div>
                  <div>
                    <div className="k">Current CTC</div>
                    <div className="v">{selected.current_ctc_lpa != null ? `₹${selected.current_ctc_lpa} LPA` : '—'}</div>
                  </div>
                  <div>
                    <div className="k">Expected CTC</div>
                    <div className="v">{selected.expected_ctc_lpa != null ? `₹${selected.expected_ctc_lpa} LPA` : '—'}</div>
                  </div>
                  <div>
                    <div className="k">Email</div>
                    <div className="v">
                      <a href={`mailto:${selected.email}`} className="link" style={{ fontWeight: 500 }}>
                        {selected.email}
                      </a>
                    </div>
                  </div>
                  <div>
                    <div className="k">Phone</div>
                    <div className="v">{selected.phone}</div>
                  </div>
                  <div>
                    <div className="k">City</div>
                    <div className="v">{selected.city}</div>
                  </div>
                </div>

                {selected.flags.length > 0 && (
                  <div className="alert alert-warn">
                    <Icon name="flag" size={15} /> {selected.flags.join(' · ')}
                  </div>
                )}

                {referral && (
                  <div className="ref-banner" style={{ ['--brand' as string]: 'var(--violet)' }}>
                    <span className="avatar">{initials(referrer?.name ?? '?')}</span>
                    <div style={{ minWidth: 0, flex: 1, fontSize: 13.5 }}>
                      <div className="between">
                        <b style={{ fontWeight: 600 }}>Referred by {referrer?.name ?? 'a former employee'}</b>
                        <ReferralStatusBadge status={referral.status} />
                      </div>
                      <div className="muted" style={{ marginTop: 2 }}>
                        {referral.status === 'bonus_pending' && referral.bonus_payable_on
                          ? `${formatINR(referral.bonus_amount ?? 0)} payable from ${formatDate(referral.bonus_payable_on)} · ${daysUntilPayable(referral.bonus_payable_on, now)} days to go`
                          : `Credit holds until ${formatDate(referral.credited_until)}`}
                      </div>
                    </div>
                  </div>
                )}

                {questions.length > 0 && (
                  <div>
                    <div className="section-label">Screening answers</div>
                    <dl className="facts">
                      {questions.map((qq) => (
                        <div key={qq.id} style={{ display: 'grid', gap: 2 }}>
                          <dt style={{ fontSize: 12.5 }}>{qq.label}</dt>
                          <dd style={{ textAlign: 'left' }}>{selected.answers[qq.id] || <span className="faint">No answer</span>}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                <div>
                  <div className="between" style={{ marginBottom: 8 }}>
                    <div className="section-label" style={{ margin: 0 }}>
                      Resume
                    </div>
                    <a className="btn btn-quiet btn-sm" href={`/api/resume/applicant/${selected.id}?download=1`}>
                      <Icon name="file" size={13} /> Download
                    </a>
                  </div>
                  {selected.resume_mime === 'application/pdf' ? (
                    <iframe className="resume-frame" title={`Resume of ${selected.name}`} src={`/api/resume/applicant/${selected.id}#view=FitH&toolbar=0`} loading="lazy" />
                  ) : (
                    <div className="card empty" style={{ padding: 24 }}>
                      Word files can’t be previewed in the browser. Download it to read.
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
