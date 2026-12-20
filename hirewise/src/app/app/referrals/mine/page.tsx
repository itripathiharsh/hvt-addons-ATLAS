import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { publishedJobs } from '@/lib/services/jobs';
import { leaderboard, referralLinkFor, referralUrl } from '@/lib/services/referrals';
import { pickBonusRule, daysUntilPayable } from '@/lib/domain/bonus';
import { formatDate, formatINR, initials, locationLabel } from '@/lib/format';
import { Icon } from '@/components/brand';
import { CopyButton, FileName, SubmitButton } from '@/components/client';
import { EmptyState, PageHead, ReferralStatusBadge, ReferralTimeline } from '@/components/ui';
import { referAction } from '../../actions';

const ERRORS: Record<string, string> = {
  already_referred: 'Someone already referred this person in the last 90 days, so the credit stays with them.',
  already_applied: 'This person already applied on their own recently, so a referral can’t be credited.',
  self_referral: 'You can’t refer yourself.',
  invalid: 'Please enter your friend’s name and a valid email.',
  resume_too_large: 'That resume is over 5 MB.',
  resume_bad_type: 'Resumes must be PDF or DOCX.',
  resume_missing: 'The resume file was empty.',
};

export default async function MyReferrals({ searchParams }: { searchParams: Promise<{ referred?: string; error?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const { org, person } = session;
  const now = new Date();
  const [link, jobs, mine, rules, board] = await Promise.all([
    referralLinkFor(org, person),
    publishedJobs(org.id, now),
    db().list('referrals', { org_id: org.id, referrer_id: person.id }, { orderBy: 'created_at', desc: true }),
    db().list('bonus_rules', { org_id: org.id }),
    leaderboard(org.id, now),
  ]);
  const allJobs = await db().list('jobs', { org_id: org.id });
  const hires = mine.filter((r) => ['hired', 'bonus_pending', 'bonus_paid'].includes(r.status)).length;
  const earned = mine.filter((r) => r.status === 'bonus_paid').reduce((s, r) => s + (r.bonus_amount ?? 0), 0);
  const pending = mine.filter((r) => r.status === 'bonus_pending').reduce((s, r) => s + (r.bonus_amount ?? 0), 0);
  const general = referralUrl(org, link.code);
  const myRank = board.rows.findIndex((r) => r.personId === person.id);
  const generalText = `${org.name} is hiring. I work there and think you’d like it. Have a look at the open roles: ${general}`;

  return (
    <>
      <PageHead title="My referrals" sub={`Share a link, and you get the credit if they apply within ${org.referral_window_days} days of first hearing from you.`}>
        <a href="#refer" className="btn btn-primary">
          <Icon name="plus" size={15} /> Refer someone
        </a>
      </PageHead>
      {sp.referred && (
        <div className="alert alert-success rise" style={{ marginBottom: 14 }}>
          <Icon name="check" size={16} /> Sent. We emailed your friend an invitation from you, and their status will show below.
        </div>
      )}
      {sp.error && ERRORS[sp.error] && (
        <div className="alert alert-error rise" style={{ marginBottom: 14 }}>
          <Icon name="x" size={16} /> {ERRORS[sp.error]}
        </div>
      )}

      <div className="stats rise rise-1">
        {[
          { k: 'People referred', v: mine.length, d: `${link.clicks} clicks on your link` },
          { k: 'Hired', v: hires, d: hires ? `${Math.round((hires / Math.max(1, mine.length)) * 100)}% of your referrals` : 'none yet' },
          { k: 'Bonus pending', v: formatINR(pending), d: 'paid after probation' },
          { k: 'Bonus paid', v: formatINR(earned), d: myRank >= 0 ? `#${myRank + 1} on the leaderboard, ${board.quarter.label}` : 'all time' },
        ].map((s) => (
          <div key={s.k} className="stat">
            <div className="k">{s.k}</div>
            <div className="v">{s.v}</div>
            <div className="d">{s.d}</div>
          </div>
        ))}
      </div>

      <section className="card rise rise-2" style={{ marginTop: 16 }}>
        <div className="card-head">
          <div>
            <div className="card-title">Your links</div>
            <div className="card-sub">One for the whole company, and one for each open role. The share text is ready to send.</div>
          </div>
        </div>
        <div style={{ padding: 18, display: 'grid', gap: 12 }}>
          <div className="copy-box">
            <Icon name="link" size={14} />
            <code>{general}</code>
            <a className="btn btn-quiet btn-sm btn-icon" target="_blank" rel="noopener noreferrer" aria-label="Share on WhatsApp" title="Share on WhatsApp" href={`https://wa.me/?text=${encodeURIComponent(generalText)}`}>
              <Icon name="whatsapp" size={14} />
            </a>
            <CopyButton text={general} />
          </div>
          <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th className="r">Bonus if hired</th>
                  <th className="r">Share</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => {
                  const url = referralUrl(org, link.code, j);
                  const rule = pickBonusRule(rules, j);
                  const text = `We’re hiring a ${j.title} at ${org.name} (${locationLabel(j)}). I work here and I think you’d like it. Apply with my link: ${url}`;
                  return (
                    <tr key={j.id}>
                      <td>
                        <div style={{ fontWeight: 550 }}>{j.title}</div>
                        <div className="muted" style={{ fontSize: 12.5 }}>
                          {j.department} · {locationLabel(j)}
                        </div>
                      </td>
                      <td className="r tnum" style={{ whiteSpace: 'nowrap' }}>
                        {rule ? (
                          <>
                            <b style={{ fontWeight: 600 }}>{formatINR(rule.amount_inr)}</b>
                            <div className="muted" style={{ fontSize: 12 }}>
                              after {rule.probation_days} days
                            </div>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="r">
                        <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                          <a className="btn btn-quiet btn-sm btn-icon" target="_blank" rel="noopener noreferrer" aria-label={`Share ${j.title} on WhatsApp`} title="WhatsApp" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>
                            <Icon name="whatsapp" size={14} />
                          </a>
                          <a className="btn btn-quiet btn-sm btn-icon" target="_blank" rel="noopener noreferrer" aria-label={`Share ${j.title} on LinkedIn`} title="LinkedIn" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`}>
                            <Icon name="linkedin" size={14} />
                          </a>
                          <CopyButton text={url} label="Copy link" />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {jobs.length === 0 && <EmptyState title="No open roles right now" body="Your company link still works. It shows whatever is open when your friend clicks it." />}
          </div>
        </div>
      </section>

      <div className="two-col" style={{ marginTop: 16 }}>
        <section className="card rise rise-3" style={{ overflow: 'hidden' }}>
          <div className="card-head">
            <div>
              <div className="card-title">People you referred</div>
              <div className="card-sub">Where they are. Never interview feedback, and never why someone wasn’t selected.</div>
            </div>
          </div>
          {mine.length === 0 && (
            <EmptyState icon={<Icon name="gift" size={18} />} title="No referrals yet" body="Share a link above, or use the form to invite someone by email.">
              <a href="#refer" className="btn btn-ghost btn-sm">
                Refer someone
              </a>
            </EmptyState>
          )}
          {mine.map((r) => {
            const job = allJobs.find((j) => j.id === r.job_id);
            return (
              <div key={r.id} style={{ padding: '16px 18px', borderTop: '1px solid var(--line-soft)', display: 'grid', gap: 12 }}>
                <div className="between" style={{ alignItems: 'flex-start' }}>
                  <div className="row" style={{ gap: 10, minWidth: 0 }}>
                    <span className="avatar">{initials(r.candidate_name)}</span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600 }}>{r.candidate_name}</div>
                      <div className="muted" style={{ fontSize: 12.5 }}>
                        {job?.title ?? 'Any role'} · referred {formatDate(r.created_at)}
                      </div>
                    </div>
                  </div>
                  <ReferralStatusBadge status={r.status} />
                </div>
                <ReferralTimeline status={r.status} labels />
                {r.status === 'bonus_pending' && r.bonus_payable_on && (
                  <div className="alert alert-info" style={{ fontSize: 13 }}>
                    <Icon name="calendar" size={15} />
                    <span>
                      <b className="tnum">{formatINR(r.bonus_amount ?? 0)}</b> becomes payable on <b>{formatDate(r.bonus_payable_on)}</b>, when probation ends ({daysUntilPayable(r.bonus_payable_on, now)} days to go).
                    </span>
                  </div>
                )}
                {r.status === 'bonus_paid' && (
                  <div className="muted tnum" style={{ fontSize: 13 }}>
                    {formatINR(r.bonus_amount ?? 0)} paid on {formatDate(r.paid_on)}.
                  </div>
                )}
                {r.status === 'submitted' && (
                  <div className="muted" style={{ fontSize: 13 }}>
                    Waiting for {r.candidate_name.split(' ')[0]} to apply. Your credit holds until {formatDate(r.credited_until)}.
                  </div>
                )}
              </div>
            );
          })}
        </section>

        <div className="stack">
          <form id="refer" action={referAction} className="card form-section rise rise-4" style={{ scrollMarginTop: 72 }}>
            <div>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>Refer someone</h2>
              <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                We email them an invitation from you. They apply, and agree to the data terms, themselves.
              </p>
            </div>
            <div className="grid-2">
              <label className="field">
                <span>Their name</span>
                <input className="input" name="name" required maxLength={120} autoComplete="off" />
              </label>
              <label className="field">
                <span>Their email</span>
                <input className="input" type="email" name="email" required maxLength={200} autoComplete="off" />
              </label>
            </div>
            <label className="field">
              <span>Role</span>
              <select className="select" name="job_id" defaultValue="">
                <option value="">Any open role</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>
                Why they’d be great <span className="hint">optional, shared with recruiters</span>
              </span>
              <textarea className="textarea" name="note" maxLength={1000} style={{ minHeight: 76 }} />
            </label>
            <label className="field">
              <span>
                Their resume <span className="hint">optional</span>
              </span>
              <input id="ref-resume" type="file" name="resume" accept=".pdf,.docx" />
              <FileName inputId="ref-resume" />
            </label>
            <div>
              <SubmitButton pendingText="Sending…">Send invitation</SubmitButton>
            </div>
          </form>

          {org.leaderboard_enabled && (
            <section className="card rise rise-5">
              <div className="card-head">
                <div>
                  <div className="card-title">Top referrers</div>
                  <div className="card-sub">{board.quarter.label}</div>
                </div>
                <Link href="/app/leaderboard" className="btn btn-quiet btn-sm">
                  Leaderboard <Icon name="arrow" size={13} />
                </Link>
              </div>
              <div style={{ padding: '6px 0' }}>
                {board.rows.slice(0, 5).map((r, i) => (
                  <div key={r.personId} className="between" style={{ padding: '8px 18px', fontSize: 13.5 }}>
                    <span className="row" style={{ gap: 10 }}>
                      <span className="tnum faint" style={{ width: 14 }}>
                        {i + 1}
                      </span>
                      <span className="avatar avatar-sm">{initials(r.name)}</span>
                      {r.name}
                      {r.personId === person.id && <span className="badge badge-violet">You</span>}
                    </span>
                    <span className="muted tnum">
                      {r.hires} hired · {r.referrals} referred
                    </span>
                  </div>
                ))}
                {board.rows.length === 0 && <p className="muted" style={{ padding: '8px 18px' }}>No referrals this quarter yet.</p>}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
