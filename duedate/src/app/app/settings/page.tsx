import { headers } from 'next/headers';
import Link from 'next/link';
import { can, requireSession } from '@/lib/auth';
import { db, usingSupabase } from '@/lib/data/db';
import { formatTimestamp } from '@/lib/dates';
import { ActionForm, Submit } from '@/components/action-form';
import { Icon } from '@/components/icons';
import { createIcal, runDailyNow, saveReminders } from '../actions';

export default async function General() {
  const s = await requireSession();
  const store = db();
  const [[os], tokens, entities] = await Promise.all([
    store.list('org_settings', { org_id: s.org.id }), store.list('ical_tokens', { org_id: s.org.id }), store.list('entities', { org_id: s.org.id }),
  ]);
  const offsets = os?.reminder_offsets ?? [7, 3, 1, 0];
  const h = await headers();
  const origin = process.env.DUEDATE_BASE_URL || `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
  const visible = tokens.filter((t) => t.user_id === null || t.user_id === s.user.id);
  const editable = can(s.role, 'settings');
  return (
    <div className="panel" style={{ padding: '0 22px' }}>
      {!editable && <div className="note" style={{ margin: '18px 0 0' }}><Icon name="lock" size={15} /><span>Only owners and admins can change these settings. You can still create your own calendar link.</span></div>}
      <div className="srow">
        <div><h3>Entities</h3><p>The legal companies Duedate tracks. Financial year is April to March, fixed.</p></div>
        <div className="srow-body">
          {entities.map((e) => (
            <div key={e.id} className="file-row">
              <span className="ws-mark" style={{ width: 32, height: 32 }}>{e.legal_name[0]}</span>
              <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontWeight: 600 }}>{e.legal_name}</b><div className="tiny muted mono truncate">PAN {e.pan ?? '—'} · TAN {e.tan ?? '—'} · PF {e.pf_code ?? '—'}</div></div>
              <Link href="/app/setup" className="btn btn-sm">Edit</Link>
            </div>
          ))}
          <div className="tiny faint">Data store: {usingSupabase() ? 'Supabase' : 'local demo (.data/db.json)'}</div>
        </div>
      </div>
      <div className="srow">
        <div><h3>Reminder schedule</h3><p>Owners are reminded before each due date. Overdue items also go to the reviewer and admins the day after.</p></div>
        <div className="srow-body">
          <ActionForm action={saveReminders} style={{ display: 'grid', gap: 12 }}>
            <fieldset disabled={!editable} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                {[7, 3, 1, 0].map((n) => <label key={n} className="check"><input type="checkbox" name={`t${n}`} defaultChecked={offsets.includes(n)} />{n === 0 ? 'On the due day' : `${n} day${n === 1 ? '' : 's'} before`}</label>)}
              </div>
              <label className="check"><input type="checkbox" name="digest" defaultChecked={os?.digest_enabled ?? true} />Weekly digest on Mondays at 09:00 IST <span className="faint">(planned)</span></label>
              <div><Submit className="btn">Save schedule</Submit></div>
            </fieldset>
          </ActionForm>
        </div>
      </div>
      {editable && (
        <div className="srow">
          <div><h3>Daily job</h3><p>Runs at 07:00 IST in production: generates new items, sends due reminders and fires webhooks.</p></div>
          <div className="srow-body">
            <form action={runDailyNow}><button className="btn" type="submit"><Icon name="clock" size={14} /> Run the daily job now</button></form>
          </div>
        </div>
      )}
      <div className="srow">
        <div><h3>Calendar feed</h3><p>A private iCal link for Google Calendar or Outlook. Treat it like a password.</p></div>
        <div className="srow-body">
          {visible.map((t) => (
            <div key={t.id} className="file-row"><span className="file-ico">ICS</span>
              <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontWeight: 600 }}>{t.user_id ? 'My items' : 'Whole organisation'}</b> <span className="tiny faint">· created {formatTimestamp(t.created_at)}</span><div className="mono tiny muted" style={{ overflowWrap: 'anywhere' }}>{origin}/api/ical/{t.token}.ics</div></div>
            </div>
          ))}
          <ActionForm action={createIcal} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <select className="select select-sm" name="scope" style={{ width: 200 }} aria-label="Feed scope"><option value="mine">Only my items</option><option value="org">Whole organisation</option></select>
            <Submit className="btn btn-sm"><Icon name="plus" size={13} /> Create link</Submit>
          </ActionForm>
        </div>
      </div>
    </div>
  );
}
