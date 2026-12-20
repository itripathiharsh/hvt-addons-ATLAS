import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/server/session";
import { EVENT_NAMES } from "@/lib/domain/events";
import { formatDay, formatTime } from "@/lib/time";
import { SettingsTabs } from "@/components/settings-tabs";
import { PageHead } from "@/components/ui";
import { AddWebhookForm, CreateKeyForm } from "@/components/key-forms";
import { deleteWebhook, revokeApiKey } from "../../../actions";

export const metadata = { title: "API keys & webhooks" };

export default async function ApiSettings() {
  const v = await requireViewer();
  if (!v.canAdmin) redirect("/app/settings");
  const keys = v.db.api_keys.filter((k) => k.org_id === v.person.org_id).slice().reverse();
  const hooks = v.db.webhook_endpoints.filter((e) => e.org_id === v.person.org_id);
  const deliveries = v.db.webhook_deliveries.filter((d) => hooks.some((h) => h.id === d.endpoint_id)).slice(-12).reverse();
  const when = (iso: string | null) => (iso ? `${formatDay(iso.slice(0, 10))}, ${formatTime(iso)}` : "never");

  return (
    <div>
      <PageHead
        overline="Settings · Integrations"
        title="API keys & webhooks"
        desc={<>To connect Atlas, create a <code>su_live_</code> key and paste it into Atlas. Atlas then calls Standup server-side: it pushes people, teams, approved leave and open tasks, and reads check-ins, summaries and blockers for project health.</>}
        actions={<SettingsTabs active="api" />}
      />

      <section className="card enter" style={{ marginBottom: 16 }}>
        <div className="card-head"><span className="t-h2">API keys</span><span className="t-xs t-3">Shown once, stored as a SHA-256 hash</span></div>
        <div className="card-pad"><CreateKeyForm /></div>
        <div className="tbl-wrap" style={{ borderTop: "1px solid var(--line)" }}><table className="tbl">
          <thead><tr><th>Name</th><th>Key</th><th>Created</th><th>Last used</th><th /></tr></thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.id} style={{ opacity: k.revoked_at ? 0.5 : 1 }}>
                <td className="strong">{k.name}</td>
                <td className="mono t-xs">{k.prefix}…</td>
                <td className="t-xs mono">{when(k.created_at)}</td>
                <td className="t-xs mono">{when(k.last_used_at)}</td>
                <td>{k.revoked_at ? <span className="pill">Revoked</span> : <form action={revokeApiKey}><input type="hidden" name="id" value={k.id} /><button className="btn btn-sm btn-ghost">Revoke</button></form>}</td>
              </tr>
            ))}
            {!keys.length && <tr><td colSpan={5} className="t-3">No keys yet. Create one above, then paste it into Atlas.</td></tr>}
          </tbody>
        </table></div>
      </section>

      <section className="grid-2">
        <div className="card card-pad stack">
          <div className="t-h2">Webhooks</div>
          <div className="t-sm t-3"><code>blocker.opened</code> and <code>blocker.resolved</code> feed Atlas <code>project_blockers</code> and the project health pill.</div>
          <AddWebhookForm events={EVENT_NAMES} />
          {hooks.map((h) => (
            <div key={h.id} className="row" style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <div className="grow"><div className="mono t-xs" style={{ wordBreak: "break-all", color: "var(--text)" }}>{h.url}</div><div className="t-xs t-3">{h.events.join(", ")}</div></div>
              <form action={deleteWebhook}><input type="hidden" name="id" value={h.id} /><button className="btn btn-sm btn-ghost">Remove</button></form>
            </div>
          ))}
        </div>
        <div className="card card-pad stack">
          <div className="t-h2">Recent deliveries</div>
          {deliveries.length ? (
            <table className="tbl">
              <thead><tr><th>Event</th><th>Status</th><th>When</th></tr></thead>
              <tbody>
                {deliveries.map((d) => (
                  <tr key={d.id}>
                    <td className="mono t-xs">{d.event}</td>
                    <td><span className={`pill ${d.status === "delivered" ? "pill-green" : d.status === "failed" ? "pill-red" : ""}`}>{d.status}{d.response_code ? ` ${d.response_code}` : ""}</span>{d.attempts > 1 && <span className="t-xs t-3"> ×{d.attempts}</span>}</td>
                    <td className="t-xs mono">{when(d.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <div className="t-sm t-3">None yet. Add an endpoint, then raise or resolve a blocker.</div>}
        </div>
      </section>
    </div>
  );
}
