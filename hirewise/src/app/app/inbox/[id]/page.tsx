import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ADMIN_ROLES, HIRING_ROLES, can, requireRole } from '@/lib/auth';
import { db } from '@/lib/db';
import { formatDate, formatINR, timeAgo } from '@/lib/format';
import { daysUntilPayable } from '@/lib/domain/bonus';
import { Icon } from '@/components/brand';
import { ApplicantStatusBadge, ReferralStatusBadge, SourceBadge } from '@/components/ui';
import { deleteApplicantAction, updateApplicantStatus } from '../../actions';
import type { ApplicantStatus } from '@/lib/types';

const ACTIONS: { status: ApplicantStatus; label: string; cls: string }[] = [
  { status: 'in_review', label: 'In review', cls: 'btn btn-ghost' },
  { status: 'shortlisted', label: 'Shortlist', cls: 'btn btn-primary' },
  { status: 'hired', label: 'Mark hired', cls: 'btn btn-success' },
  { status: 'rejected', label: 'Reject', cls: 'btn btn-danger' },
];

export default async function ApplicantPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ updated?: string }> }) {
  const session = await requireRole(HIRING_ROLES);
  const { id } = await params;
  const sp = await searchParams;
  const a = await db().get('applicants', id);
  if (!a || a.org_id !== session.org.id) notFound();
  const job = await db().get('jobs', a.job_id);
  if (session.role === 'hiring_manager' && job?.hiring_manager_id !== session.person.id) notFound();
  const questions = await db().list('screening_questions', { job_id: a.job_id });
  const referral = a.referral_id ? await db().get('referrals', a.referral_id) : null;
  const referrer = referral ? await db().get('people', referral.referrer_id) : null;
  const now = new Date();

  return (
    <>
      <Link href={`/app/inbox?id=${a.id}`} className="back-link">
        <Icon name="arrowLeft" size={14} /> Candidates
      </Link>
      {sp.updated && (
        <div className="alert alert-success rise" style={{ margin: '12px 0' }}>
          Status updated{sp.updated === 'hired' && referral ? '. The referral moved on too; see the referral card.' : '.'}
        </div>
      )}
      <div className="page-head rise">
        <div>
          <div className="row" style={{ gap: 12 }}>
            <h1>{a.name}</h1>
            <ApplicantStatusBadge status={a.status} />
          </div>
          <p>
            {job?.title} · applied {timeAgo(a.created_at, now)} · {a.city}
          </p>
        </div>
        <div className="actions">
          {ACTIONS.filter((x) => x.status !== a.status).map((x) => (
            <form key={x.status} action={updateApplicantStatus}>
              <input type="hidden" name="id" value={a.id} />
              <input type="hidden" name="status" value={x.status} />
              <button className={x.cls}>{x.label}</button>
            </form>
          ))}
        </div>
      </div>

      <div className="two-col">
        <div className="stack">
          <div className="card rise rise-1" style={{ overflow: 'hidden' }}>
            <div className="between card-pad" style={{ paddingBottom: 12 }}>
              <b style={{ fontWeight: 620 }} className="row">
                <Icon name="file" size={17} /> {a.resume_name ?? 'Resume'}
              </b>
              <a className="btn btn-ghost btn-sm" href={`/api/resume/applicant/${a.id}?download=1`}>
                Download
              </a>
            </div>
            {a.resume_mime === 'application/pdf' ? (
              <iframe title="Resume preview" src={`/api/resume/applicant/${a.id}`} style={{ width: '100%', height: 680, border: 0, borderTop: '1px solid var(--line)', background: 'var(--paper-2)', display: 'block' }} />
            ) : (
              <div className="empty" style={{ borderTop: '1px solid var(--line)' }}>
                Word documents can’t be previewed in the browser. Download it to read.
              </div>
            )}
          </div>
        </div>

        <div className="stack">
          <div className="card card-pad rise rise-2" style={{ display: 'grid', gap: 14 }}>
            <b style={{ fontWeight: 620 }}>Details</b>
            <dl className="facts" style={{ margin: 0 }}>
              <div>
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${a.email}`}>{a.email}</a>
                </dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{a.phone}</dd>
              </div>
              <div>
                <dt>Notice period</dt>
                <dd>{a.notice_days != null ? `${a.notice_days} days` : '—'}</dd>
              </div>
              <div>
                <dt>Current CTC</dt>
                <dd>{a.current_ctc_lpa != null ? `₹${a.current_ctc_lpa} LPA` : '—'}</dd>
              </div>
              <div>
                <dt>Expected CTC</dt>
                <dd>{a.expected_ctc_lpa != null ? `₹${a.expected_ctc_lpa} LPA` : '—'}</dd>
              </div>
              <div>
                <dt>Source</dt>
                <dd>
                  <SourceBadge source={a.source} detail={a.source !== 'referral' ? a.source_detail : null} />
                </dd>
              </div>
              {a.external_ref && (
                <div>
                  <dt>Atlas candidate</dt>
                  <dd className="mono">{a.external_ref}</dd>
                </div>
              )}
            </dl>
            <div className="wrap-gap">
              {a.links.linkedin && (
                <a className="btn btn-ghost btn-sm" href={a.links.linkedin} target="_blank" rel="noopener noreferrer">
                  <Icon name="linkedin" size={14} /> LinkedIn
                </a>
              )}
              {a.links.github && (
                <a className="btn btn-ghost btn-sm" href={a.links.github} target="_blank" rel="noopener noreferrer">
                  GitHub
                </a>
              )}
              {a.links.portfolio && (
                <a className="btn btn-ghost btn-sm" href={a.links.portfolio} target="_blank" rel="noopener noreferrer">
                  Portfolio
                </a>
              )}
            </div>
            {a.flags.length > 0 && (
              <div className="alert alert-warn">
                <Icon name="flag" size={15} />
                <div>{a.flags.join(' · ')}</div>
              </div>
            )}
          </div>

          {referral && (
            <div className="card card-pad rise rise-3" style={{ display: 'grid', gap: 12, borderColor: 'var(--lilac-200)' }}>
              <div className="between">
                <b style={{ fontWeight: 620 }} className="row">
                  <Icon name="gift" size={17} /> Referral
                </b>
                <ReferralStatusBadge status={referral.status} />
              </div>
              <p className="secondary" style={{ fontSize: 14 }}>
                Referred by <b>{referrer?.name ?? 'a former employee'}</b> on {formatDate(referral.created_at)}. Credit holds until{' '}
                {formatDate(referral.credited_until)}.
              </p>
              {referral.status === 'bonus_pending' && referral.bonus_payable_on && (
                <div className="alert alert-info">
                  Bonus of {formatINR(referral.bonus_amount ?? 0)} pending until {formatDate(referral.bonus_payable_on)} (day{' '}
                  {Math.round((Date.parse(referral.bonus_payable_on) - Date.parse(referral.hired_on!)) / 86_400_000)} after joining,{' '}
                  {daysUntilPayable(referral.bonus_payable_on, now)} days to go).
                </div>
              )}
              {referral.note && <p style={{ fontSize: 14, fontStyle: 'italic' }}>“{referral.note}”</p>}
            </div>
          )}

          {questions.length > 0 && (
            <div className="card card-pad rise rise-4" style={{ display: 'grid', gap: 12 }}>
              <b style={{ fontWeight: 620 }}>Screening answers</b>
              {questions.map((q) => (
                <div key={q.id}>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {q.label}
                  </div>
                  <div style={{ marginTop: 2 }}>{a.answers[q.id] || <span className="muted">No answer</span>}</div>
                </div>
              ))}
            </div>
          )}

          <div className="card card-pad rise rise-5" style={{ fontSize: 13, color: 'var(--text-muted)', display: 'grid', gap: 8 }}>
            <div>
              Consent given {formatDate(a.consent_at)} · kept until {formatDate(a.retain_until)}
            </div>
            {can(session, ADMIN_ROLES) && (
              <form action={deleteApplicantAction}>
                <input type="hidden" name="id" value={a.id} />
                <button className="btn btn-danger btn-sm">
                  <Icon name="trash" size={14} /> Delete applicant data now
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
