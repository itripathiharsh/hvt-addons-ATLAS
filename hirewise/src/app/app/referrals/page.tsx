import { ADMIN_ROLES, requireRole } from '@/lib/auth';
import { db } from '@/lib/db';
import { financialYear } from '@/lib/domain/bonus';
import { isoDay } from '@/lib/domain/attribution';
import { formatDate, formatINR } from '@/lib/format';
import { Icon } from '@/components/brand';
import { SubmitButton } from '@/components/client';
import { EmptyState, PageHead, REFERRAL_STATUS_LABEL, ReferralStatusBadge } from '@/components/ui';
import { HBars } from '@/components/charts';
import { deleteBonusRule, markPaidAction, saveBonusRule } from '../actions';

export default async function Programme({ searchParams }: { searchParams: Promise<{ paid?: string; error?: string; status?: string }> }) {
  const session = await requireRole(ADMIN_ROLES);
  const sp = await searchParams;
  const { org } = session;
  const [referrals, people, jobs, rules] = await Promise.all([
    db().list('referrals', { org_id: org.id }, { orderBy: 'created_at', desc: true }),
    db().list('people'),
    db().list('jobs', { org_id: org.id }),
    db().list('bonus_rules', { org_id: org.id }),
  ]);
  const now = new Date();
  const fy = financialYear(now);
  const paidFy = referrals.filter((r) => r.status === 'bonus_paid' && r.paid_on && r.paid_on >= fy.start).reduce((s, r) => s + (r.bonus_amount ?? 0), 0);
  const pending = referrals.filter((r) => r.status === 'bonus_pending');
  const due = pending.filter((r) => r.bonus_payable_on && r.bonus_payable_on <= isoDay(now));
  const hires = referrals.filter((r) => ['hired', 'bonus_pending', 'bonus_paid'].includes(r.status));
  const rows = sp.status ? referrals.filter((r) => r.status === sp.status) : referrals;

  return (
    <>
      <PageHead title="Referral programme" sub="Every referral, who gets the credit, and what is owed. Bonuses become payable once probation ends.">
        <a href="#rules" className="btn btn-ghost">
          <Icon name="rupee" size={14} /> Bonus rules
        </a>
      </PageHead>
      {sp.paid && (
        <div className="alert alert-success" style={{ marginBottom: 14 }}>
          <Icon name="check" size={16} /> Marked as paid and logged in the audit trail.
        </div>
      )}

      <div className="stats">
        {[
          { k: 'Referrals', v: referrals.length, d: `${referrals.filter((r) => ['submitted', 'in_process'].includes(r.status)).length} active` },
          { k: 'Hires from referrals', v: hires.length, d: referrals.length ? `${Math.round((hires.length / referrals.length) * 100)}% of referrals` : '—' },
          { k: 'Pending bonuses', v: formatINR(pending.reduce((s, r) => s + (r.bonus_amount ?? 0), 0)), d: `${due.length} due now` },
          { k: `Paid in ${fy.label}`, v: formatINR(paidFy), d: 'bonus spend' },
        ].map((s, i) => (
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
            <div className="card-title">Programme funnel</div>
            <div className="card-sub">All referrals so far, by how far they got</div>
          </div>
        </div>
        <div style={{ padding: 18 }}>
          <HBars
            accent="Hired"
            rows={[
              { label: 'Referred', value: referrals.length },
              { label: 'Applied', value: referrals.filter((r) => r.applicant_id).length },
              { label: 'Hired', value: hires.length },
              { label: 'Bonus paid', value: referrals.filter((r) => r.status === 'bonus_paid').length },
            ]}
          />
        </div>
      </section>

      <div className="card rise rise-3" style={{ marginTop: 16, overflow: 'hidden' }}>
        <div className="card-head">
          <div className="card-title">All referrals</div>
          <form method="get" className="row">
            <select name="status" className="select input-sm" defaultValue={sp.status ?? ''} style={{ width: 170 }} aria-label="Status">
              <option value="">All statuses</option>
              {(Object.keys(REFERRAL_STATUS_LABEL) as (keyof typeof REFERRAL_STATUS_LABEL)[]).map((k) => (
                <option key={k} value={k}>
                  {REFERRAL_STATUS_LABEL[k]}
                </option>
              ))}
            </select>
            <button className="btn btn-ghost btn-sm">Filter</button>
          </form>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Referred by</th>
                <th>Role</th>
                <th>Status</th>
                <th className="r">Bonus</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const p = people.find((x) => x.id === r.referrer_id);
                const j = jobs.find((x) => x.id === r.job_id);
                const isDue = r.status === 'bonus_pending' && r.bonus_payable_on && r.bonus_payable_on <= isoDay(now);
                return (
                  <tr key={r.id}>
                    <td>
                      <div style={{ fontWeight: 560 }}>{r.candidate_name}</div>
                      <div className="muted" style={{ fontSize: 12.5 }}>
                        {r.candidate_email} · credit until {formatDate(r.credited_until)}
                      </div>
                    </td>
                    <td>{p?.name ?? '—'}</td>
                    <td className="secondary">{j?.title ?? 'Any role'}</td>
                    <td>
                      <ReferralStatusBadge status={r.status} />
                      {r.resume_path && (
                        <a href={`/api/resume/referral/${r.id}`} target="_blank" className="btn btn-quiet btn-sm" style={{ marginLeft: 4 }}>
                          <Icon name="file" size={13} />
                        </a>
                      )}
                    </td>
                    <td className="r">
                      {r.bonus_amount ? (
                        <>
                          <div style={{ fontWeight: 560 }}>{formatINR(r.bonus_amount)}</div>
                          <div className="muted" style={{ fontSize: 12.5 }}>
                            {r.status === 'bonus_paid' ? `paid ${formatDate(r.paid_on)}` : isDue ? 'due now' : `from ${formatDate(r.bonus_payable_on)}`}
                          </div>
                        </>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {r.status === 'bonus_pending' && (
                        <form action={markPaidAction}>
                          <input type="hidden" name="id" value={r.id} />
                          <button className={isDue ? 'btn btn-success btn-sm' : 'btn btn-ghost btn-sm'} title={isDue ? '' : 'Probation has not ended yet'}>
                            Mark paid
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {rows.length === 0 && (
        <div className="card" style={{ marginTop: -1 }}>
          <EmptyState title="No referrals with this status" body="Pick another status, or share the referral links from My referrals." />
        </div>
      )}

      <div className="card form-section rise rise-4" id="rules" style={{ marginTop: 16 }}>
        <h2>Bonus rules</h2>
        <p className="muted" style={{ fontSize: 13.5, marginTop: -8 }}>
          The most specific rule wins (department + level, then department, then level, then the default). Caps are per employee per
          financial year (April–March).
        </p>
        {sp.error === 'amount' && <div className="alert alert-error">Enter a bonus amount in rupees.</div>}
        <table className="table">
          <thead>
            <tr>
              <th>Applies to</th>
              <th>Amount</th>
              <th>Payable after</th>
              <th>Cap per employee</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rules
              .sort((a, b) => (b.department ? 2 : 0) + (b.level ? 1 : 0) - ((a.department ? 2 : 0) + (a.level ? 1 : 0)))
              .map((r) => (
                <tr key={r.id}>
                  <td>{[r.department, r.level].filter(Boolean).join(' · ') || <span className="badge">Default</span>}</td>
                  <td className="tnum" style={{ fontWeight: 560 }}>{formatINR(r.amount_inr)}</td>
                  <td>{r.probation_days} days</td>
                  <td>{r.cap_per_employee != null ? formatINR(r.cap_per_employee) : 'No cap'}</td>
                  <td style={{ textAlign: 'right' }}>
                    <form action={deleteBonusRule}>
                      <input type="hidden" name="id" value={r.id} />
                      <button className="btn btn-quiet btn-sm" aria-label="Delete rule">
                        <Icon name="trash" size={14} />
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        <form action={saveBonusRule} className="rule-form">
          <label className="field">
            <span>Department</span>
            <input className="input input-sm" name="department" placeholder="Any" />
          </label>
          <label className="field">
            <span>Level</span>
            <input className="input input-sm" name="level" placeholder="Any" />
          </label>
          <label className="field">
            <span>Amount (₹)</span>
            <input className="input input-sm" type="number" name="amount_inr" min={0} required placeholder="50000" />
          </label>
          <label className="field">
            <span>Probation days</span>
            <input className="input input-sm" type="number" name="probation_days" min={0} defaultValue={90} />
          </label>
          <label className="field">
            <span>Cap / FY (₹)</span>
            <input className="input input-sm" type="number" name="cap_per_employee" min={0} placeholder="No cap" />
          </label>
          <SubmitButton className="btn btn-ghost">Add rule</SubmitButton>
        </form>
      </div>
    </>
  );
}
