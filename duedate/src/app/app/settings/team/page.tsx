import { ROLE_LABELS, requireSession } from '@/lib/auth';
import { orgMembers } from '@/lib/services/repo';
import { Icon } from '@/components/icons';
import { Avatar } from '@/components/ui';

const CAN: Record<string, string> = {
  owner: 'Everything, billing, delete organisation', admin: 'Settings, entities, rules on or off, assign, verify',
  preparer: 'File items assigned to them, upload proof', reviewer: 'Verify filed items',
  ca: 'File and verify; no settings', viewer: 'Read-only (founders, auditors)',
};

export default async function Team() {
  const s = await requireSession();
  const members = await orgMembers(s.org.id);
  return (
    <div className="stack">
      <section className="panel" style={{ overflow: 'hidden' }}>
        <div className="panel-head"><h2>People</h2><span className="sub">{members.length} member{members.length === 1 ? '' : 's'}</span></div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Name</th><th className="hide-sm">Email</th><th>Role</th><th className="hide-sm">Can do</th></tr></thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td><span className="who"><Avatar name={m.name} large /><span style={{ minWidth: 0 }}><span className="t-title">{m.name}</span>{m.id === s.user.id && <span className="faint"> · you</span>}<div className="t-sub">{m.title}</div></span></span></td>
                  <td className="hide-sm mono small muted">{m.email}</td>
                  <td><span className="chip">{ROLE_LABELS[m.role]}</span></td>
                  <td className="hide-sm small secondary">{CAN[m.role]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="note"><Icon name="info" size={15} /><span>Inviting people by email, including your CA with the “CA” role, needs Supabase Auth, which isn’t wired in this local demo yet. The five demo people above show each role.</span></div>
    </div>
  );
}
