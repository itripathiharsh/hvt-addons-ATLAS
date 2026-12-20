import { headers } from 'next/headers';
import { can, requireSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { formatTimestamp } from '@/lib/dates';
import { WEBHOOK_EVENTS } from '@/lib/services/webhooks';
import { ActionForm, Submit } from '@/components/action-form';
import { Icon } from '@/components/icons';
import { Empty } from '@/components/ui';
import { createKey, createWebhook, deleteWebhook, revokeKey } from '../../actions';

export default async function ApiSettings() {
  const s = await requireSession();
  const store = db();
  const [keys, hooks, deliveries] = await Promise.all([
    store.list('api_keys', { org_id: s.org.id }), store.list('webhook_endpoints', { org_id: s.org.id }), store.list('webhook_deliveries', { org_id: s.org.id }),
  ]);
  const h = await headers();
  const origin = process.env.DUEDATE_BASE_URL || `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
  if (!can(s.role, 'api_keys')) {
    return <div className="panel"><Empty icon="lock" title="Owners and admins only">API keys and webhooks connect Duedate to Atlas. Ask an owner or admin to manage them.</Empty></div>;
  }
  const sorted = [...keys].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const activeHooks = hooks.filter((x) => x.active);
  return (
    <div className="stack">
      <section className="panel" style={{ overflow: 'hidden' }}>
        <div className="panel-head"><h2>API keys</h2><span className="sub">Stored as SHA-256 hashes. The full key is shown once.</span></div>
        <div className="panel-body" style={{ borderBottom: '1px solid var(--line-2)' }}>
          <ActionForm action={createKey} reset>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input className="input" name="name" placeholder="Key name, e.g. Atlas production" required aria-label="Key name" style={{ flex: '1 1 240px' }} />
              <Submit><Icon name="plus" size={14} /> Create key</Submit>
            </div>
          </ActionForm>
        </div>
        {sorted.length === 0 ? <Empty icon="key" title="No keys yet">Create one, then paste it into Atlas on the Add-ons page.</Empty> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Name</th><th>Key</th><th className="hide-sm">Created</th><th className="hide-sm">Last used</th><th className="right">Status</th></tr></thead>
              <tbody>
                {sorted.map((k) => (
                  <tr key={k.id} style={{ opacity: k.revoked_at ? 0.6 : 1 }}>
                    <td className="t-title">{k.name}</td>
                    <td className="mono small muted nowrap">{k.prefix}••••{k.last4}</td>
                    <td className="hide-sm small muted nowrap">{formatTimestamp(k.created_at)}</td>
                    <td className="hide-sm small muted nowrap">{k.last_used_at ? formatTimestamp(k.last_used_at) : 'Never'}</td>
                    <td className="right">
                      {k.revoked_at ? <span className="pill t-muted plain">Revoked</span> : (
                        <ActionForm action={revokeKey} style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                          <span className="pill t-ok"><span className="dot" />Active</span>
                          <input type="hidden" name="id" value={k.id} /><Submit className="btn btn-sm btn-danger">Revoke</Submit>
                        </ActionForm>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel" style={{ overflow: 'hidden' }}>
        <div className="panel-head"><h2>Webhooks</h2><span className="sub">Signed with X-Duedate-Signature · up to 3 attempts</span></div>
        {activeHooks.length > 0 && (
          <div className="panel-body" style={{ display: 'grid', gap: 8, borderBottom: '1px solid var(--line-2)' }}>
            {activeHooks.map((w) => {
              const last = deliveries.filter((d) => d.endpoint_id === w.id).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
              return (
                <div key={w.id} className="file-row">
                  <Icon name="link" size={16} className="faint" />
                  <div style={{ flex: 1, minWidth: 0 }}><div className="mono small" style={{ overflowWrap: 'anywhere' }}>{w.url}</div>
                    <div className="tiny muted">{w.events.length} events{last ? ` · last: ${last.event} → ${last.status_code ?? last.error} (attempt ${last.attempt})` : ' · no deliveries yet'}</div></div>
                  <ActionForm action={deleteWebhook}><input type="hidden" name="id" value={w.id} /><Submit className="btn btn-sm btn-danger">Disable</Submit></ActionForm>
                </div>
              );
            })}
          </div>
        )}
        <ActionForm action={createWebhook} className="panel-body" style={{ display: 'grid', gap: 12 }}>
          <label className="field"><span>Endpoint URL</span><input className="input mono" name="url" placeholder="https://your-atlas.example/functions/v1/duedate-webhook" required /></label>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            {WEBHOOK_EVENTS.map((e) => <label key={e} className="check small"><input type="checkbox" name={`ev_${e}`} defaultChecked /><span className="mono">{e}</span></label>)}
          </div>
          <div><Submit className="btn"><Icon name="plus" size={14} /> Add webhook</Submit></div>
        </ActionForm>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>API for Atlas</h2><span className="sub">Dates are YYYY-MM-DD in IST · scoped to this organisation</span></div>
        <div className="panel-body" style={{ display: 'grid', gap: 12 }}>
          <pre className="code">{`# Who am I?
curl ${origin}/api/v1/me -H "Authorization: Bearer dd_live_…"

# This week at a glance (HR Ops, CEO screen)
curl "${origin}/api/v1/summary?as_of=YYYY-MM-DD" -H "Authorization: Bearer dd_live_…"

# Obligations for a range (Atlas calendar)
curl "${origin}/api/v1/obligations?from=2026-12-01&to=2026-12-31&status=upcoming,overdue" \\
  -H "Authorization: Bearer dd_live_…"

# Push headcount and payroll facts (re-runs applicability)
curl -X POST ${origin}/api/v1/facts -H "Authorization: Bearer dd_live_…" -H "content-type: application/json" \\
  -d '{"as_of":"2026-12-16","headcount_total":53,"by_state":{"KA":41,"MH":12},"esi_eligible":12}'

# Mark filed from Atlas (the proof upload stays in Duedate)
curl -X POST ${origin}/api/v1/obligations/<id>/file -H "Authorization: Bearer dd_live_…" \\
  -H "content-type: application/json" -d '{"filed_on":"2026-12-15","reference_no":"TRRN 1234567890123","amount_paid":412380}'`}</pre>
          <p className="muted small">Webhook signature: <span className="mono">sha256=HMAC_SHA256(raw body, endpoint secret)</span> in <span className="mono">X-Duedate-Signature</span>. The full contract is in the README.</p>
        </div>
      </section>
    </div>
  );
}
