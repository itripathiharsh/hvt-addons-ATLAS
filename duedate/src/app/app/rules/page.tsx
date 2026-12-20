import { requireSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { diffDays, formatDate, todayIST } from '@/lib/dates';
import { CATEGORY_LABELS, NO_PT_STATES } from '@/lib/engine/starter-pack';
import { STATE_NAMES, type DueRule } from '@/lib/engine/rules';
import { latestRules } from '@/lib/services/generator';
import { ActionForm, Submit } from '@/components/action-form';
import { PageHead, VerifyBadge } from '@/components/ui';
import { Icon } from '@/components/icons';
import { addExtension } from '../actions';

function describeDue(r: DueRule): string {
  switch (r.type) {
    case 'day_of_next_month': return `${r.day === 'last' ? 'Last day' : `Day ${r.day}`} of the next month${r.exceptions?.length ? `; ${r.exceptions.map((e) => `period month ${e.period_month} → ${e.date}`).join(', ')}` : ''}`;
    case 'quarter_end_offset': return `Q1 ${r.quarters.Q1} · Q2 ${r.quarters.Q2} · Q3 ${r.quarters.Q3} · Q4 ${r.quarters.Q4}${r.anchor === 'period_start' ? ' (inside the quarter)' : ''}`;
    case 'fixed_annual': return `Every year on ${r.date}`;
    case 'half_yearly': return `H1 ${r.dates[0]} · H2 ${r.dates[1]}`;
    case 'event': return 'Event-based (no fixed date)';
  }
}

export default async function Rules() {
  const s = await requireSession();
  const store = db();
  const [all, packs, exts] = await Promise.all([store.list('rules'), store.list('rule_packs'), store.list('rule_extensions')]);
  const rules = latestRules(all).sort((a, b) => a.pack_id.localeCompare(b.pack_id) || a.title.localeCompare(b.title));
  const today = todayIST();
  const needsReview = rules.filter((r) => !r.verified_on || diffDays(r.verified_on, today) > 180);
  const obs = await store.list('obligations', { org_id: s.org.id });
  return (
    <>
      <PageHead
        eyebrow="Rule library"
        title="Rules are data, each with its source"
        sub={<>Every deadline comes from a rule below and <span className="mono">computeDueDate</span>. Editing a rule creates a new version; past obligations keep theirs.</>}
        actions={<span className="pill t-warn"><span className="dot" />{needsReview.length} of {rules.length} need review</span>}
      />
      <div className="note warn" style={{ marginBottom: 20 }}>
        <Icon name="info" size={15} />
        <span><b>None of the starter rules has been checked yet.</b> Each shows “To verify — check the official source” and has to be checked against the linked source before you rely on it. Rules not checked in the last 180 days are flagged. {Object.values(NO_PT_STATES).join(' and ')} have no professional tax.</span>
      </div>
      {packs.filter((p) => rules.some((r) => r.pack_id === p.id)).map((p) => (
        <section key={p.id} className="panel" style={{ marginBottom: 16, overflow: 'hidden' }}>
          <div className="panel-head"><h2>{p.name}</h2><span className="sub">{rules.filter((r) => r.pack_id === p.id).length} rules</span></div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Rule</th><th className="hide-sm">Frequency</th><th>Due rule</th><th className="hide-sm">Scope</th><th className="hide-sm">Source</th><th className="right">Checked</th></tr></thead>
              <tbody>
                {rules.filter((r) => r.pack_id === p.id).map((r) => (
                  <tr key={r.id}>
                    <td><span className="t-title">{r.title}</span><div className="t-sub mono">{r.key} · v{r.version} · {r.authority}</div></td>
                    <td className="hide-sm nowrap small secondary">{r.frequency.replace('_', '-')}</td>
                    <td className="small secondary">{describeDue(r.due_rule)}</td>
                    <td className="hide-sm nowrap small secondary">{r.state_code ? STATE_NAMES[r.state_code] : 'National'}</td>
                    <td className="hide-sm small"><a className="link" href={r.source_url} target="_blank" rel="noreferrer">{r.source_url.replace(/^https?:\/\/(www\.)?/, '')}</a></td>
                    <td className="right"><VerifyBadge verifiedOn={r.verified_on} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      <section className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head"><h2>Government extensions</h2><span className="sub">Recorded once, applied to every matching obligation</span></div>
        <div className="panel-body" style={{ display: 'grid', gap: 14 }}>
          {exts.length === 0 && <div className="faint small">No extensions recorded.</div>}
          {exts.map((e) => (
            <div key={e.id} className="file-row"><Icon name="calendar" size={16} className="faint" /><div style={{ flex: 1, minWidth: 0 }}><b style={{ fontWeight: 600 }}>{rules.find((r) => r.key === e.rule_key)?.title ?? e.rule_key} · <span className="mono">{e.period_label}</span></b>
              <div className="tiny muted">Extended from {formatDate(e.original_due)} to {formatDate(e.new_due)} · <a className="link" href={e.circular_url} target="_blank" rel="noreferrer">circular</a>{e.note ? ` · ${e.note}` : ''}</div></div></div>
          ))}
          {s.role === 'owner' && (
            <ActionForm action={addExtension} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'end' }}>
              <label className="field"><span>Rule</span><select className="select" name="rule_key">{rules.filter((r) => r.frequency !== 'event').map((r) => <option key={r.key} value={r.key}>{r.title}</option>)}</select></label>
              <label className="field"><span>Period</span><select className="select" name="period_label">{[...new Set(obs.filter((o) => o.due_date >= today).map((o) => o.period_label))].sort().map((p) => <option key={p}>{p}</option>)}</select></label>
              <label className="field"><span>New due date</span><input className="input" type="date" name="new_due" required /></label>
              <label className="field"><span>Circular URL</span><input className="input" name="circular_url" placeholder="https://…" required /></label>
              <label className="field"><span>Note</span><input className="input" name="note" placeholder="e.g. CBDT circular" /></label>
              <Submit className="btn">Record extension</Submit>
            </ActionForm>
          )}
          {s.role === 'owner' && <div className="tiny faint">In production this is for the HVT super-admin only; the demo lets the owner try it.</div>}
        </div>
      </section>
    </>
  );
}
