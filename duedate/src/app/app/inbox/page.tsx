import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { formatTimestamp } from '@/lib/dates';
import { Icon } from '@/components/icons';
import { Empty, PageHead } from '@/components/ui';
import { markAllRead } from '../actions';

export default async function Inbox() {
  const s = await requireSession();
  const notes = (await db().list('notifications', { org_id: s.org.id, user_id: s.user.id })).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const unread = notes.filter((n) => !n.read_at).length;
  return (
    <>
      <PageHead
        eyebrow="Inbox"
        title={`Reminders for ${s.user.name.split(' ')[0]}`}
        sub="Owners get reminders 7, 3 and 1 days before, and on the due day. Overdue items also go to the reviewer and admins. Email goes out when SMTP is set up."
        actions={unread > 0 ? <form action={markAllRead}><button className="btn" type="submit"><Icon name="check" size={14} /> Mark all read</button></form> : undefined}
      />
      <div className="panel" style={{ overflow: 'hidden' }}>
        {notes.length === 0 && <Empty icon="inbox" title="You’re all caught up">Reminders for items you own appear here.</Empty>}
        {notes.map((n, i) => {
          const overdue = n.kind.endsWith('overdue');
          return (
            <Link key={n.id} href={n.obligation_id ? `/app/obligations/${n.obligation_id}` : '/app'} className="app-row rise" style={{ gridTemplateColumns: '28px minmax(0,1fr) auto', alignItems: 'center', ['--i' as string]: Math.min(i, 10), opacity: n.read_at ? 0.6 : 1 }}>
              <span style={{ width: 28, height: 28, borderRadius: 8, display: 'grid', placeItems: 'center', background: overdue ? 'var(--red-tint)' : 'var(--paper-2)', color: overdue ? 'var(--red)' : 'var(--ink-3)', border: `1px solid ${overdue ? 'var(--red-line)' : 'var(--line)'}` }}>
                <Icon name={overdue ? 'alert' : 'bell'} size={14} />
              </span>
              <div style={{ minWidth: 0 }}><div className="t-title truncate" style={{ fontWeight: n.read_at ? 500 : 600 }}>{n.title}</div><div className="tiny muted truncate">{n.body}</div></div>
              <div className="tiny faint nowrap num" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{formatTimestamp(n.created_at)}{n.emailed ? ' · emailed' : ''}{!n.read_at && <span className="pill t-ok plain">New</span>}</div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
