import { ADMIN_ROLES, requireRole } from '@/lib/auth';
import { db } from '@/lib/db';
import { appUrl } from '@/lib/security';
import { WEBHOOK_EVENTS } from '@/lib/services/core';
import { formatDate, timeAgo } from '@/lib/format';
import { Icon } from '@/components/brand';
import { PageHead } from '@/components/ui';
import { deleteWebhook, revokeApiKey } from '../../actions';
import { AddWebhookForm, CreateKeyForm } from './forms';

export default async function ApiSettings() {
  const session = await requireRole(ADMIN_ROLES);
  const { org } = session;
  const [keys, endpoints, deliveries, people] = await Promise.all([
    db().list('api_keys', { org_id: org.id }, { orderBy: 'created_at', desc: true }),
    db().list('webhook_endpoints', { org_id: org.id }),
    db().list('webhook_deliveries', { org_id: org.id }, { orderBy: 'created_at', desc: true, limit: 10 }),
    db().list('people'),
  ]);
  const base = appUrl();
  const now = new Date();

  return (
    <>
      <PageHead title="API keys & webhooks" sub="How Atlas (or anything else) talks to Hirewise. Keys are stored hashed and shown once." />

      <div className="card form-section rise rise-1">
        <div>
          <h2 className="row" style={{ fontSize: 15 }}>
            <Icon name="key" size={16} /> API keys
          </h2>
          <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
            Send <span className="mono">Authorization: Bearer hw_live_…</span>. A key is shown once when you create it; we only keep its SHA-256 hash.
          </p>
        </div>
        <CreateKeyForm />
        <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)' }}>
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Key</th>
              <th>Created</th>
              <th>Last used</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.id} style={k.revoked_at ? { opacity: 0.55 } : undefined}>
                <td style={{ fontWeight: 560 }}>{k.name}</td>
                <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                  {k.prefix}…{k.last4}
                </td>
                <td className="muted">
                  {formatDate(k.created_at)} · {people.find((p) => p.id === k.created_by)?.name.split(' ')[0] ?? 'system'}
                </td>
                <td className="muted">{k.last_used_at ? timeAgo(k.last_used_at, now) : 'Never'}</td>
                <td style={{ textAlign: 'right' }}>
                  {k.revoked_at ? (
                    <span className="badge badge-red">Revoked</span>
                  ) : (
                    <form action={revokeApiKey}>
                      <input type="hidden" name="id" value={k.id} />
                      <button className="btn btn-danger btn-sm">Revoke</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {keys.length === 0 && <p className="muted" style={{ padding: 14 }}>No keys yet. Create one to connect Atlas.</p>}
        </div>
        <pre className="code">
          <span className="c"># Try it</span>
          {'\n'}curl {base}/api/v1/me -H <span className="s">&quot;Authorization: Bearer hw_live_…&quot;</span>
          {'\n'}curl <span className="s">&quot;{base}/api/v1/applicants?since=2026-12-01&quot;</span> -H <span className="s">&quot;Authorization: Bearer hw_live_…&quot;</span>
        </pre>
      </div>

      <div className="card form-section rise rise-2" style={{ marginTop: 16 }}>
        <h2 className="row" style={{ fontSize: 15 }}>
          <Icon name="plug" size={16} /> Webhooks
        </h2>
        <p className="muted" style={{ fontSize: 13.5, marginTop: -8 }}>
          Each delivery is a POST with a JSON body, signed as <span className="mono">X-Hirewise-Signature: sha256=&lt;HMAC of the body&gt;</span>. Failed
          deliveries are retried 3 times (after 1, 4 and 16 seconds).
        </p>
        {endpoints.map((e) => (
          <div key={e.id} className="between" style={{ padding: '10px 0', borderBottom: '1px solid var(--line-soft)' }}>
            <div style={{ minWidth: 0 }}>
              <div className="mono" style={{ wordBreak: 'break-all' }}>
                {e.url}
              </div>
              <div className="muted" style={{ fontSize: 12.5 }}>
                {e.events.join(', ')}
              </div>
            </div>
            <form action={deleteWebhook}>
              <input type="hidden" name="id" value={e.id} />
              <button className="btn btn-quiet btn-sm" aria-label="Remove endpoint">
                <Icon name="trash" size={14} />
              </button>
            </form>
          </div>
        ))}
        <AddWebhookForm events={WEBHOOK_EVENTS} />
        {deliveries.length > 0 && (
          <>
            <div className="label" style={{ marginTop: 8 }}>
              Recent deliveries
            </div>
            <table className="table">
              <tbody>
                {deliveries.map((d) => (
                  <tr key={d.id}>
                    <td className="mono">{d.event}</td>
                    <td>
                      <span className={`badge badge-dot ${d.status === 'success' ? 'badge-green' : d.status === 'failed' ? 'badge-red' : 'badge-amber'}`}>{d.status}</span>
                    </td>
                    <td className="muted">
                      {d.attempts} attempt{d.attempts === 1 ? '' : 's'}
                      {d.response_code ? ` · HTTP ${d.response_code}` : ''}
                      {d.last_error && !d.response_code ? ` · ${d.last_error}` : ''}
                    </td>
                    <td className="muted">{timeAgo(d.created_at, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </>
  );
}
