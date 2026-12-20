import { ADMIN_ROLES, requireRole } from '@/lib/auth';
import { db } from '@/lib/db';
import { timeAgo } from '@/lib/format';
import { PageHead } from '@/components/ui';

export default async function Outbox() {
  const session = await requireRole(ADMIN_ROLES);
  const emails = await db().list('outbox_emails', { org_id: session.org.id }, { orderBy: 'created_at', desc: true, limit: 50 });
  const now = new Date();
  return (
    <>
      <PageHead
        title="Email outbox"
        sub={
          process.env.RESEND_API_KEY
            ? 'A copy of every email Hirewise sent through Resend.'
            : 'No email provider is configured, so emails are kept here instead of being sent. Set RESEND_API_KEY to send them.'
        }
      />
      <div className="stack">
        {emails.map((e, i) => (
          <div key={e.id} className={`card card-pad rise rise-${Math.min(i + 1, 6)}`} style={{ display: 'grid', gap: 8 }}>
            <div className="between">
              <b style={{ fontWeight: 600 }}>{e.subject}</b>
              <span className="muted" style={{ fontSize: 12.5 }}>
                {timeAgo(e.created_at, now)}
              </span>
            </div>
            <div className="muted mono" style={{ fontSize: 12.5 }}>
              To: {e.to_email}
            </div>
            <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 14, color: 'var(--text-secondary)' }}>{e.body}</pre>
          </div>
        ))}
        {emails.length === 0 && (
          <div className="card empty">
            <h3>No emails yet</h3>
            <p>Apply to a job or refer someone and the emails will show up here.</p>
          </div>
        )}
      </div>
    </>
  );
}
