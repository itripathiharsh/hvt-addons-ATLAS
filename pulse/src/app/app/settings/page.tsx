import { requireSession } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { effectiveThreshold, MIN_THRESHOLD } from "@/lib/anonymity";
import { formatDay } from "@/lib/util";
import { PageHead } from "@/components/ui";
import { resetDemoAction, revokeKeyAction, runJobsAction, updateSettings } from "../../actions";
import { KeyForm } from "./KeyForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ saved?: string; jobs?: string }> }) {
  const sp = await searchParams;
  const { org } = await requireSession(["owner", "admin"]);
  const store = getStore();
  const keys = (await store.all("api_keys", { orgId: org.id })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const log = (await store.all("audit_log", { orgId: org.id })).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  const local = store.mode === "local";
  let jobs: Record<string, number> | null = null;
  try { jobs = sp.jobs ? JSON.parse(sp.jobs) : null; } catch { jobs = null; }
  return (
    <>
      <PageHead title="Settings & API keys" sub="Anonymity rules, languages, reminders and the connection to Atlas." />
      {sp.saved && <div className="notice notice-good" style={{ marginBottom: 14 }}>Settings saved.</div>}
      {jobs && <div className="notice notice-good" style={{ marginBottom: 14 }}>Daily jobs ran: {Object.entries(jobs).map(([k, v]) => `${v} ${k}`).join(" · ")}.</div>}
      <div className="grid g-2" style={{ alignItems: "start" }}>
        <form action={updateSettings} className="card stack rise">
          <h3>Anonymity &amp; surveys</h3>
          <div className="field">
            <label className="label" htmlFor="threshold">Minimum group size</label>
            <input className="input" type="number" id="threshold" name="threshold" min={MIN_THRESHOLD} max={50} defaultValue={effectiveThreshold(org)} style={{ maxWidth: 120 }} />
            <p className="hint">No result is shown for a group with fewer responses than this, for any filter. It can never go below {MIN_THRESHOLD}.</p>
          </div>
          <label className="row" style={{ alignItems: "flex-start" }}>
            <input type="checkbox" name="protectBySubtraction" defaultChecked={org.protectBySubtraction} style={{ marginTop: 3 }} />
            <span>
              <strong>Protect small groups from subtraction</strong> (recommended)
              <span className="hint" style={{ display: "block" }}>If the hidden groups in a heatmap row add up to fewer than {effectiveThreshold(org)}, also hide the next-smallest group, so nobody can work them out as “total minus the rest”. On small companies this greys out one more cell.</span>
            </span>
          </label>
          <label className="row"><input type="checkbox" name="hindi" defaultChecked={org.languages.includes("hi")} /> Offer हिन्दी on answer pages</label>
          <div className="grid g-2" style={{ gap: 10 }}>
            <div className="field"><label className="label" htmlFor="reminderDays">Remind after (days)</label><input className="input" id="reminderDays" name="reminderDays" defaultValue={org.reminderDays.join(", ")} /></div>
            <div className="field"><label className="label" htmlFor="retentionYears">Keep answers for (years)</label><input className="input" type="number" id="retentionYears" name="retentionYears" min={1} max={10} defaultValue={org.retentionYears} /></div>
          </div>
          <div className="field">
            <span className="label">Exit surveys</span>
            <div className="notice">Anonymous. Named exit surveys aren&apos;t available yet (see README).</div>
          </div>
          <div><button className="btn btn-primary">Save settings</button></div>
        </form>

        <div className="stack">
          <div className="card stack rise" style={{ ["--i" as string]: 1 } as React.CSSProperties}>
            <h3>API keys</h3>
            <p className="muted" style={{ fontSize: 13 }}>Atlas connects with a <span className="mono">pu_live_</span> key sent as <span className="mono">Authorization: Bearer …</span>. Every number the API returns has the threshold applied.</p>
            <KeyForm />
            {keys.length > 0 && (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Name</th><th>Key</th><th>Created</th><th>Last used</th><th /></tr></thead>
                  <tbody>
                    {keys.map((k) => (
                      <tr key={k.id} style={{ opacity: k.revokedAt ? 0.5 : 1 }}>
                        <td>{k.name}</td>
                        <td className="mono">{k.prefix}…</td>
                        <td className="muted">{formatDay(k.createdAt.slice(0, 10))}</td>
                        <td className="muted">{k.lastUsedAt ? formatDay(k.lastUsedAt.slice(0, 10)) : "never"}</td>
                        <td>{k.revokedAt ? <span className="badge">revoked</span> : (
                          <form action={revokeKeyAction}><input type="hidden" name="id" value={k.id} /><button className="btn btn-ghost btn-sm btn-danger">Revoke</button></form>
                        )}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card stack rise" style={{ ["--i" as string]: 2 } as React.CSSProperties}>
            <h3>Daily jobs</h3>
            <p className="muted" style={{ fontSize: 13 }}>In production a daily cron calls <span className="mono">/api/cron/daily</span>: open scheduled surveys, send reminders and onboarding check-ins, close surveys, and delete answers past the retention period.</p>
            <div className="row wrap">
              <form action={runJobsAction}><button className="btn">Run daily jobs now</button></form>
              {local && <form action={resetDemoAction}><button className="btn btn-ghost btn-danger">Reset demo data</button></form>}
            </div>
          </div>

          <div className="card rise" style={{ ["--i" as string]: 3 } as React.CSSProperties}>
            <div className="card-head"><h3>Audit log</h3></div>
            {log.length === 0 ? <span className="muted">Nothing yet.</span> : (
              <div className="stack" style={{ gap: 6, fontSize: 12.5 }}>
                {log.map((l) => (
                  <div key={l.id} className="row between"><span><span className="mono">{l.action}</span> <span className="muted">{l.detail.slice(0, 80)}</span></span><span className="muted">{new Date(l.at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Kolkata" })}</span></div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
