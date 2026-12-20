import Link from 'next/link';
import { notFound } from 'next/navigation';
import { can, canFile, requireSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { formatDate, formatTimestamp, relativeDays, todayIST } from '@/lib/dates';
import { CATEGORY_LABELS } from '@/lib/engine/starter-pack';
import { STATE_NAMES } from '@/lib/engine/rules';
import { obligationView, orgMembers } from '@/lib/services/repo';
import { estimatePenalty, inr } from '@/lib/services/penalty';
import { signedFileUrl } from '@/lib/signed-url';
import { OPEN } from '@/lib/status';
import { ActionForm, Dropzone, Submit } from '@/components/action-form';
import { Icon } from '@/components/icons';
import { Avatar, Person, StatusBadge, VerifyBadge, VerifyNote } from '@/components/ui';
import { addComment, assignObligation, fileObligation, reopenObligation, skipObligation, startObligation, unlockObligation, verifyObligation } from '../../actions';

const ACTIONS: Record<string, string> = {
  'obligation.filed': 'Marked filed', 'obligation.late_filed': 'Marked filed, late', 'obligation.verified': 'Verified and locked',
  'obligation.started': 'Started work', 'obligation.unlocked': 'Unlocked', 'obligation.assigned': 'Changed owner or reviewer',
  'obligation.extended': 'Due date extended', 'obligation.not_applicable': 'Marked not applicable', 'obligation.skipped': 'Skipped',
  'obligation.reopened': 'Reopened', 'proof.uploaded': 'Uploaded proof',
};

export default async function ObligationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const o = await obligationView(s.org.id, id);
  if (!o) notFound();
  const today = todayIST();
  const store = db();
  const [proofs, comments, history, members, ext] = await Promise.all([
    store.list('obligation_files', { obligation_id: o.id }), store.list('obligation_comments', { obligation_id: o.id }),
    store.list('audit_log', { org_id: s.org.id, entity_id: o.id }), orgMembers(s.org.id),
    store.list('rule_extensions', { rule_key: o.rule_key, period_label: o.period_label }),
  ]);
  const nameOf = (uid: string | null) => members.find((m) => m.id === uid)?.name ?? (uid?.startsWith('api:') ? 'API (Atlas)' : '—');
  const isOpen = OPEN.includes(o.status);
  const isFiled = o.status === 'filed' || o.status === 'late_filed';
  const mayFile = canFile(s.role, s.user.id, o.owner_id) && !o.locked && (isOpen || isFiled);
  const mayVerify = can(s.role, 'verify') && isFiled && (o.filed_by !== s.user.id || s.role === 'owner');
  const penalty = (o.display === 'overdue' || o.status === 'late_filed' || (o.delay_days ?? 0) > 0) ? estimatePenalty(o.rule.penalty, o, today) : null;
  const sortedHistory = [...history].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const sortedComments = [...comments].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));

  const dueLine = isOpen ? relativeDays(o.due_date, today)
    : o.filed_on ? `Filed ${formatDate(o.filed_on, { year: false })}${o.delay_days ? ` · ${o.delay_days} day${o.delay_days === 1 ? '' : 's'} late` : ' · on time'}`
    : o.status_reason ?? '';

  return (
    <>
      <div style={{ marginBottom: 16 }}>
        <Link href="/app/calendar?view=list" className="btn btn-sm btn-ghost" style={{ marginLeft: -10 }}><Icon name="arrowLeft" size={14} /> All obligations</Link>
      </div>
      <div className="page-head" style={{ marginBottom: 18 }}>
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow">
            <StatusBadge s={o.display} />
            <span className="chip">{CATEGORY_LABELS[o.rule.category]}</span>
            <span className="chip">{o.rule.state_code ? STATE_NAMES[o.rule.state_code] : 'National'}</span>
            {o.locked && <span className="chip"><Icon name="lock" size={11} /> Locked</span>}
          </div>
          <h1 className="page-title" data-testid="ob-title">{o.title}</h1>
          <p className="page-sub">{o.period_display} · {o.entity.legal_name} · {o.rule.form_name}</p>
        </div>
        {o.status === 'verified' && <span className="stamp"><Icon name="checkCircle" size={14} /> Verified {formatDate(o.verified_on, { year: false })}</span>}
      </div>

      <div className="facts rise" style={{ marginBottom: 20 }}>
        <div>
          <span className="caps">Due</span>
          <div className="big">{formatDate(o.due_date)}</div>
          {o.original_due_date && <span className="strike">{formatDate(o.original_due_date)}</span>}
          <div className={`rel ${o.display === 'overdue' ? 'danger' : ''}`}>{dueLine}</div>
        </div>
        <div><span className="caps">Period</span><div className="big">{o.period_display.replace(/ \(.*\)$/, '')}</div><div className="rel num">{formatDate(o.period_start, { year: false })} – {formatDate(o.period_end)}</div></div>
        <div><span className="caps">Owner</span><div style={{ marginTop: 6 }}><Person name={o.owner?.name} /></div><div className="rel">Files it</div></div>
        <div><span className="caps">Reviewer</span><div style={{ marginTop: 6 }}><Person name={o.reviewer?.name} /></div><div className="rel">Checks it</div></div>
      </div>

      <div className="detail">
        <div className="stack">
          <VerifyNote sourceUrl={o.rule.source_url} verifiedOn={o.rule.verified_on} />
          {o.original_due_date && ext[0] && (
            <div className="note"><Icon name="calendar" size={15} /><span>Extended from {formatDate(o.original_due_date, { year: false })} to {formatDate(o.due_date, { year: false })}. <a className="link" href={ext[0].circular_url} target="_blank" rel="noreferrer">Read the circular</a>{ext[0].note ? ` · ${ext[0].note}` : ''}</span></div>
          )}

          {penalty && (
            <section className="panel">
              <div className="panel-head"><h2>Penalty and interest</h2><span className="pill t-late plain">Estimate — confirm with your CA</span></div>
              <div className="panel-body" style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
                  <div><div className="caps">Days late</div><div className="serif num" style={{ fontSize: 30 }}>{penalty.days_late}</div></div>
                  {penalty.interest !== null && <div><div className="caps">Interest, est.</div><div className="serif num" style={{ fontSize: 30 }}>{inr(penalty.interest)}</div></div>}
                  {penalty.late_fee !== null && <div><div className="caps">Late fee, est.</div><div className="serif num" style={{ fontSize: 30 }}>{inr(penalty.late_fee)}</div></div>}
                </div>
                {penalty.interest === null && penalty.late_fee === null && <div className="secondary small">Add the amount when filing to see an interest estimate.</div>}
                <p className="muted small">{penalty.note} The rates are stored on the rule, which is still marked “To verify”.</p>
              </div>
            </section>
          )}

          <section className="panel">
            <div className="panel-head"><h2>Filing record</h2><VerifyBadge verifiedOn={o.rule.verified_on} /></div>
            <div className="panel-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
              <dl className="kv">
                <dt>Reference</dt><dd>{o.reference_no ? <span className="mono">{o.reference_no}</span> : <span className="faint">Not filed yet</span>}</dd>
                <dt>Amount paid</dt><dd className="num">{o.amount_paid !== null ? inr(o.amount_paid) : <span className="faint">—</span>}</dd>
                <dt>Filed</dt><dd>{o.filed_on ? <>{formatDate(o.filed_on)} by {nameOf(o.filed_by)}{o.delay_days ? <span className="pill t-late plain" style={{ marginLeft: 8 }}>{o.delay_days} day{o.delay_days === 1 ? '' : 's'} late</span> : null}</> : <span className="faint">—</span>}</dd>
                <dt>Verified</dt><dd>{o.verified_by ? <>{formatDate(o.verified_on)} by {nameOf(o.verified_by)}</> : <span className="faint">—</span>}</dd>
                {o.status_reason && <><dt>Note</dt><dd>{o.status_reason}</dd></>}
                <dt>Authority</dt><dd>{o.rule.authority}</dd>
                <dt>Portal</dt><dd><a className="link" href={o.rule.portal_url} target="_blank" rel="noreferrer">{o.rule.portal_url.replace(/^https?:\/\//, '')}</a></dd>
                <dt>Source</dt><dd><a className="link" href={o.rule.source_url} target="_blank" rel="noreferrer">{o.rule.source_url.replace(/^https?:\/\//, '')}</a> <span className="muted">· {o.rule.verified_on ? `checked ${formatDate(o.rule.verified_on)}` : 'not yet checked'}</span></dd>
                <dt>Rule</dt><dd className="mono small">{o.rule_key} · v{o.rule_version}</dd>
                {o.rule.notes && <><dt>Notes</dt><dd className="secondary">{o.rule.notes}</dd></>}
              </dl>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head"><h2>Proof</h2><span className="sub">Private · links expire after 10 minutes</span></div>
            <div className="panel-body" style={{ display: 'grid', gap: 8 }}>
              {proofs.length === 0 && <div className="faint small">No proof uploaded yet. The challan or acknowledgement goes here when the item is marked filed.</div>}
              {proofs.map((f) => (
                <a key={f.id} className="file-row" href={signedFileUrl(f.id)} target="_blank" rel="noreferrer" data-testid="proof-link">
                  <span className={`file-ico ${f.mime === 'application/pdf' ? 'pdf' : ''}`}>{f.mime === 'application/pdf' ? 'PDF' : 'IMG'}</span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="truncate" style={{ fontWeight: 550, fontSize: 13 }}>{f.file_name}</div>
                    <div className="tiny muted num">{(f.size / 1024).toFixed(0)} KB · {nameOf(f.uploaded_by)} · {formatTimestamp(f.created_at)}</div>
                  </div>
                  <Icon name="external" size={14} className="faint" />
                </a>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head"><h2>Comments</h2><span className="sub">{sortedComments.length || 'None yet'}</span></div>
            <div className="panel-body" style={{ paddingTop: 6 }}>
              {sortedComments.map((c) => (
                <div key={c.id} className="comment">
                  <Avatar name={nameOf(c.user_id)} />
                  <div><div style={{ fontWeight: 600, fontSize: 13 }}>{nameOf(c.user_id)} <span className="faint tiny" style={{ fontWeight: 400 }}>{formatTimestamp(c.created_at)}</span></div><div className="secondary" style={{ marginTop: 2 }}>{c.body}</div></div>
                </div>
              ))}
              {can(s.role, 'comment') ? (
                <ActionForm action={addComment} reset style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                  <input type="hidden" name="id" value={o.id} />
                  <textarea className="textarea" name="body" placeholder="Add a note for the team, e.g. waiting on Pune attendance" required aria-label="Comment" />
                  <div><Submit className="btn btn-sm">Comment</Submit></div>
                </ActionForm>
              ) : <div className="faint small" style={{ marginTop: 8 }}>Viewers can read comments but not add them.</div>}
            </div>
          </section>
        </div>

        <aside className="detail-aside">
          {mayFile && (
            <section className="panel rise" id="file">
              <div className="panel-head">
                <h2>{isFiled ? 'Update the filing' : 'Mark filed'}</h2>
                {o.status === 'upcoming' && (
                  <ActionForm action={startObligation}><input type="hidden" name="id" value={o.id} /><Submit className="btn btn-sm btn-ghost">Mark in progress</Submit></ActionForm>
                )}
              </div>
              <ActionForm action={fileObligation} className="panel-body" style={{ display: 'grid', gap: 12 }} id="file-form">
                <input type="hidden" name="id" value={o.id} />
                <div className="grid grid-2" style={{ gap: 10 }}>
                  <label className="field"><span>Filed on</span><input className="input" type="date" name="filed_on" defaultValue={o.filed_on ?? today} max={today} required /></label>
                  <label className="field"><span>Amount paid (₹)</span><input className="input num" name="amount_paid" inputMode="decimal" defaultValue={o.amount_paid ?? ''} placeholder="0 if nil" /></label>
                </div>
                <label className="field"><span>Reference no.</span><input className="input mono" name="reference_no" defaultValue={o.reference_no ?? ''} placeholder="Challan, acknowledgement or TRRN" required minLength={3} /></label>
                <div className="field"><span>Proof</span><Dropzone /></div>
                <Submit>Mark filed <span className="arrow">→</span></Submit>
                <p className="faint tiny">File on the official portal first: Duedate doesn’t file anything. A date after {formatDate(o.due_date, { year: false })} is recorded as late, with the delay in days.</p>
              </ActionForm>
            </section>
          )}
          {!mayFile && isOpen && (
            <div className="note"><Icon name="info" size={15} /><span>{o.owner ? `${o.owner.name} owns this item.` : 'Nobody owns this item yet.'} {s.role === 'preparer' ? 'Preparers can file only the items assigned to them.' : s.role === 'reviewer' ? 'You can verify it once it is filed.' : s.role === 'viewer' ? 'Your role is read-only.' : ''}</span></div>
          )}
          {mayVerify && (
            <section className="panel rise">
              <div className="panel-head"><h2>Review</h2><span className="sub">Locks the item</span></div>
              <div className="panel-body" style={{ display: 'grid', gap: 12 }}>
                <p className="secondary small">Check the reference and the proof against the portal. Once verified, only an admin can unlock it, and that is logged.</p>
                <ActionForm action={verifyObligation} style={{ display: 'grid' }}>
                  <input type="hidden" name="id" value={o.id} />
                  <Submit><Icon name="lock" size={14} /> Verify and lock</Submit>
                </ActionForm>
              </div>
            </section>
          )}
          {isFiled && !mayVerify && can(s.role, 'verify') && (
            <div className="note"><Icon name="info" size={15} /><span>You filed this, so someone else needs to verify it.</span></div>
          )}
          {o.locked && can(s.role, 'unlock') && (
            <section className="panel">
              <div className="panel-head"><h2>Unlock</h2><span className="sub">Admins only</span></div>
              <ActionForm action={unlockObligation} className="panel-body" style={{ display: 'grid', gap: 10 }}>
                <input type="hidden" name="id" value={o.id} />
                <label className="field"><span>Reason</span><input className="input" name="reason" placeholder="e.g. wrong challan attached" required minLength={5} /></label>
                <Submit className="btn btn-danger"><Icon name="unlock" size={14} /> Unlock</Submit>
              </ActionForm>
            </section>
          )}
          {o.locked && !can(s.role, 'unlock') && (
            <div className="note"><Icon name="lock" size={15} /><span>Verified and locked. Only an owner or admin can unlock it.</span></div>
          )}
          {can(s.role, 'assign') && !o.locked && (
            <section className="panel">
              <div className="panel-head"><h2>Assign</h2></div>
              <ActionForm action={assignObligation} className="panel-body" style={{ display: 'grid', gap: 10 }}>
                <input type="hidden" name="id" value={o.id} />
                <label className="field"><span>Owner <span className="hint">files it</span></span>
                  <select className="select" name="owner_id" defaultValue={o.owner_id ?? ''}><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
                <label className="field"><span>Reviewer <span className="hint">checks it</span></span>
                  <select className="select" name="reviewer_id" defaultValue={o.reviewer_id ?? ''}><option value="">None</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
                <div><Submit className="btn">Save assignment</Submit></div>
              </ActionForm>
            </section>
          )}
          {can(s.role, 'mark_na') && isOpen && (
            <details className="panel">
              <summary className="panel-head" style={{ cursor: 'pointer', borderBottom: 0 }}><h3>Not applicable, or a nil return?</h3><Icon name="chevronDown" size={15} className="faint" /></summary>
              <ActionForm action={skipObligation} className="panel-body" style={{ display: 'grid', gap: 10, paddingTop: 0 }}>
                <input type="hidden" name="id" value={o.id} />
                <select className="select" name="kind" defaultValue="skipped" aria-label="Kind"><option value="skipped">Skip (e.g. nil return)</option><option value="not_applicable">Not applicable</option></select>
                <input className="input" name="reason" placeholder="Reason" required minLength={3} aria-label="Reason" />
                <div><Submit className="btn">Save</Submit></div>
              </ActionForm>
            </details>
          )}
          {can(s.role, 'mark_na') && (o.status === 'not_applicable' || o.status === 'skipped') && (
            <ActionForm action={reopenObligation} className="panel panel-body"><input type="hidden" name="id" value={o.id} /><Submit className="btn">Reopen this item</Submit></ActionForm>
          )}

          <section className="panel">
            <div className="panel-head"><h2>History</h2><span className="sub">Append-only</span></div>
            <div className="panel-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
              {sortedHistory.length === 0 ? <div className="faint small" style={{ padding: '12px 0' }}>No changes yet.</div> : (
                <div className="timeline">
                  {sortedHistory.map((h) => (
                    <div key={h.id} className={`tl ${h.action === 'obligation.verified' ? 'ok' : h.action.includes('late') ? 'late' : ''}`}>
                      <span className="pin" />
                      <div>
                        <b>{ACTIONS[h.action] ?? h.action}</b> <span className="muted">· {h.actor_label}</span>
                        <div className="when">{formatTimestamp(h.created_at)}{h.action === 'obligation.unlocked' && h.after ? ` · ${(h.after as { status_reason?: string }).status_reason ?? ''}` : ''}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
