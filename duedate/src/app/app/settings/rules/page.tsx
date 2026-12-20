import { saveDefaultOwners } from '../../actions';
import { can, requireSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { CATEGORY_LABELS } from '@/lib/engine/starter-pack';
import { applicabilityFor } from '@/lib/services/org';
import { orgMembers } from '@/lib/services/repo';
import { ActionForm, Submit } from '@/components/action-form';

export default async function DefaultOwners() {
  const s = await requireSession();
  const [entity] = await db().list('entities', { org_id: s.org.id });
  const [rows, members, settings] = await Promise.all([
    entity ? applicabilityFor(s.org.id, entity) : Promise.resolve([]), orgMembers(s.org.id), db().list('org_rule_settings', { org_id: s.org.id }),
  ]);
  const active = rows.filter((r) => r.enabled && r.rule.frequency !== 'event');
  const editable = can(s.role, 'assign');
  return (
    <ActionForm action={saveDefaultOwners} className="panel" style={{ overflow: 'hidden' }}>
      <div className="panel-head"><h2>Default owner and reviewer per rule</h2><span className="sub">New obligations are assigned automatically</span></div>
      {!editable && <div className="note" style={{ margin: 14 }}>Only owners and admins can change default owners. You’re viewing them read-only.</div>}
      <fieldset disabled={!editable} style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Rule</th><th className="hide-sm">Category</th><th>Owner · files it</th><th>Reviewer · checks it</th></tr></thead>
          <tbody>
            {active.map((r) => {
              const st = settings.find((x) => x.rule_key === r.rule.key);
              return (
                <tr key={r.rule.key}>
                  <td><span className="t-title">{r.rule.title}</span></td>
                  <td className="hide-sm small muted">{CATEGORY_LABELS[r.rule.category]}</td>
                  <td><select className="select select-sm" aria-label={`Owner for ${r.rule.title}`} name={`owner_${r.rule.key}`} defaultValue={st?.default_owner_id ?? ''}><option value="">Unassigned</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></td>
                  <td><select className="select select-sm" aria-label={`Reviewer for ${r.rule.title}`} name={`reviewer_${r.rule.key}`} defaultValue={st?.default_reviewer_id ?? ''}><option value="">None</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
        <div className="panel-foot">
          <label className="check small"><input type="checkbox" name="apply_open" />Also reassign open items</label>
          <Submit>Save default owners</Submit>
        </div>
      </fieldset>
    </ActionForm>
  );
}
