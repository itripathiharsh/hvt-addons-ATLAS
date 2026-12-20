"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, toast, useFetch } from "@/components/client";
import { PageHeader } from "@/components/PageHeader";
import { Empty, Skel } from "@/components/Skeleton";
import { IconBolt, IconCopy, IconExternal, IconKey, IconRotate, IconShield, IconSliders, IconRoom } from "@/components/Icons";
import { fmtDay, istDay } from "@/lib/time";
import type { Office, Organisation, Policy } from "@/lib/types";

type S = { office: Office; policy: Policy; capacity: number; desks: number; org: Organisation };
type Key = { id: string; name: string; prefix: string; created_at: string; last_used_at: string | null; revoked_at: string | null };
type Rooms = { rooms: { id: string; name: string; capacity: number }[]; display_tokens: Record<string, string> };

const when = (iso: string | null) => (iso ? `${fmtDay(istDay(iso))}, ${new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })}` : "Never");

export function Settings({ isAdmin }: { isAdmin: boolean }) {
  const router = useRouter();
  const s = useFetch<S>("/api/app/settings");
  const keys = useFetch<Key[]>(isAdmin ? "/api/app/api-keys" : null);
  const rooms = useFetch<Rooms>("/api/app/rooms");
  const [o, setO] = useState<null | Record<string, string | number>>(null);
  const [org, setOrg] = useState<null | { visitor_retention_days: number; nda_required: boolean; nda_text: string }>(null);
  const [keyName, setKeyName] = useState("Atlas production");
  const [newKey, setNewKey] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  useEffect(() => {
    if (s.data && !o) {
      const { office, policy } = s.data;
      setO({ checkin_opens: office.checkin_opens, checkin_cutoff: office.checkin_cutoff, capacity_pct: office.capacity_pct, max_days_ahead: policy.max_days_ahead, max_bookings_per_week: policy.max_bookings_per_week, office_days_target: policy.office_days_target, address: office.address, map_url: office.map_url });
      setOrg({ visitor_retention_days: s.data.org.visitor_retention_days, nda_required: s.data.org.nda_required, nda_text: s.data.org.nda_text });
    }
  }, [s.data, o]);

  async function save(kind: "office" | "org") {
    setBusy(kind);
    try {
      if (kind === "office" && o) await api("/api/app/office", { method: "PATCH", json: { ...o, capacity_pct: Number(o.capacity_pct), max_days_ahead: Number(o.max_days_ahead), max_bookings_per_week: Number(o.max_bookings_per_week), office_days_target: Number(o.office_days_target) } });
      if (kind === "org" && org) await api("/api/app/org", { method: "PATCH", json: { ...org, visitor_retention_days: Number(org.visitor_retention_days) } });
      toast(kind === "office" ? "Office policy saved. It applies to new bookings straight away." : "Visitor settings saved.");
      s.reload();
      setO(null);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy("");
    }
  }

  async function createKey() {
    setBusy("key");
    try {
      const r = await api<{ key: string }>("/api/app/api-keys", { method: "POST", json: { name: keyName } });
      setNewKey(r.key);
      keys.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy("");
    }
  }
  async function revoke(id: string) {
    try {
      await api(`/api/app/api-keys/${id}`, { method: "DELETE" });
      toast("Key revoked. Requests with it now get 401.");
      keys.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }
  async function rotate(id: string) {
    try {
      await api(`/api/app/rooms/${id}/rotate-display`, { method: "POST", json: {} });
      toast("New display link made. The old one stops working.");
      rooms.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }
  async function jobs() {
    setBusy("jobs");
    try {
      const r = await api<{ desks_released: number; rooms_released: number; visitors_purged: number; recurring_booked: number }>("/api/app/jobs", { method: "POST", json: {} });
      toast(`Jobs ran: ${r.desks_released} desks released, ${r.rooms_released} rooms freed, ${r.visitors_purged} visitors’ data deleted, ${r.recurring_booked} repeat bookings made.`, "info");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy("");
    }
  }
  async function reset() {
    if (!window.confirm("Reset the demo? Every booking, visitor and key goes back to the seeded week.")) return;
    setBusy("reset");
    try {
      await api("/api/app/demo/reset", { method: "POST", json: {} });
      toast("Demo reset to a fresh week.");
      router.refresh();
      s.reload();
      setO(null);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy("");
    }
  }

  const num = (k: string, label: string, hint: string, min: number, max: number, suffix?: string) => (
    <label className="field"><span>{label}</span>
      <div className="row"><input className="input mono" type="number" min={min} max={max} value={o?.[k] ?? ""} onChange={(e) => setO({ ...o!, [k]: e.target.value })} style={{ maxWidth: 110 }} />{suffix && <span className="tiny muted">{suffix}</span>}</div>
      <span className="hint">{hint}</span>
    </label>
  );

  return (
    <div className="page page-narrow">
      <PageHeader title="Settings" sub={s.data ? `${s.data.office.name}, ${s.data.office.city} · ${s.data.desks} desks · capacity cap ${s.data.capacity}` : "Office policy, visitor data, room displays and API keys"}>
        <button className="btn" onClick={jobs} disabled={busy === "jobs"}><IconBolt /> Run jobs now</button>
      </PageHeader>

      <section className="card">
        <div className="card-head"><div><h2 className="panel-title"><IconSliders /> Office policy</h2><p>Enforced on the server for every booking, from the web, the API or a repeat rule.</p></div></div>
        {!o ? <div className="stack"><Skel h={36} /><Skel h={36} /><Skel h={36} /></div> : (
          <div className="stack-lg">
            <div className="grid-3">
              <label className="field"><span>Check-in opens</span><input className="input mono" type="time" value={String(o.checkin_opens)} onChange={(e) => setO({ ...o, checkin_opens: e.target.value })} /><span className="hint">IST</span></label>
              <label className="field"><span>No-show cutoff</span><input className="input mono" type="time" value={String(o.checkin_cutoff)} onChange={(e) => setO({ ...o, checkin_cutoff: e.target.value })} /><span className="hint">Unchecked desks are released at this time</span></label>
              {num("capacity_pct", "Capacity cap", "Share of desks bookable per day", 10, 100, "%")}
            </div>
            <div className="grid-3">
              {num("max_days_ahead", "Book ahead", "How far ahead people can book", 1, 60, "days")}
              {num("max_bookings_per_week", "Days per week", "Most desk days one person can book", 1, 7, "max")}
              {num("office_days_target", "Team target", "Shown at team level only", 1, 7, "days/week")}
            </div>
            <div className="grid-2">
              <label className="field"><span>Address on passes</span><input className="input" value={String(o.address)} onChange={(e) => setO({ ...o, address: e.target.value })} /></label>
              <label className="field"><span>Map link</span><input className="input" value={String(o.map_url)} onChange={(e) => setO({ ...o, map_url: e.target.value })} /></label>
            </div>
            <div className="row end"><button className="btn btn-primary" onClick={() => save("office")} disabled={busy === "office"}>Save policy</button></div>
          </div>
        )}
      </section>

      {isAdmin && (
        <section className="card">
          <div className="card-head"><div><h2 className="panel-title"><IconShield /> Visitor data</h2><p>Personal data is deleted after the retention period; only counts are kept. Each deletion is logged.</p></div></div>
          {!org ? <Skel h={80} /> : (
            <div className="stack-lg">
              <label className="field"><span>Delete visitor details after</span>
                <div className="row"><input className="input mono" type="number" min={1} max={365} value={org.visitor_retention_days} onChange={(e) => setOrg({ ...org, visitor_retention_days: Number(e.target.value) })} style={{ maxWidth: 110 }} /><span className="tiny muted">days after the visit</span></div>
              </label>
              <label className="check"><input type="checkbox" checked={org.nda_required} onChange={(e) => setOrg({ ...org, nda_required: e.target.checked })} /> Visitors must accept the office rules at check-in</label>
              <label className="field"><span>Office rules text</span><textarea className="textarea" value={org.nda_text} onChange={(e) => setOrg({ ...org, nda_text: e.target.value })} /></label>
              <div className="row end"><button className="btn btn-primary" onClick={() => save("org")} disabled={busy === "org"}>Save visitor settings</button></div>
            </div>
          )}
        </section>
      )}

      <section className="card card-flush">
        <div className="card-sec"><h2 className="panel-title" style={{ fontSize: 15 }}><IconRoom /> Room displays</h2><p className="tiny muted" style={{ marginTop: 4 }}>Open a link on an old phone or tablet outside the room, in kiosk mode. The link is the display’s only credential: rotate it if a device is lost.</p></div>
        {!rooms.data ? <div className="card-sec"><Skel h={60} /></div> : (
          <div className="table-wrap" style={{ border: 0, borderRadius: 0, borderTop: "1px solid var(--line)" }}>
            <table className="table">
              <thead><tr><th>Room</th><th>Display link</th><th /></tr></thead>
              <tbody>
                {rooms.data.rooms.map((r) => {
                  const t = rooms.data!.display_tokens[r.id];
                  return (
                    <tr key={r.id}>
                      <td><b>{r.name}</b> <span className="muted tiny">· {r.capacity} seats</span></td>
                      <td className="mono tiny truncate" style={{ maxWidth: 260 }}>/display/{t?.slice(0, 6)}…</td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <a className="btn btn-sm btn-ghost" href={`/display/${t}`} target="_blank" rel="noreferrer">Open <IconExternal /></a>
                        <button className="btn btn-sm btn-ghost" onClick={() => rotate(r.id)}><IconRotate /> Rotate</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {isAdmin && (
        <section className="card">
          <div className="card-head"><div><h2 className="panel-title"><IconKey /> API keys for Atlas</h2><p>Atlas uses a key to sync the roster, read desk days and book rooms. A key is shown once; Deskly stores only its SHA-256 hash.</p></div></div>
          <div className="stack-lg">
            <div className="row-wrap">
              <input className="input" style={{ maxWidth: 280 }} value={keyName} onChange={(e) => setKeyName(e.target.value)} aria-label="Key name" />
              <button className="btn btn-primary" onClick={createKey} disabled={busy === "key"}>Create key</button>
            </div>
            {newKey && (
              <div className="vcard ok" role="status">
                <span className="eyebrow ok-text">Copy it now · it won’t be shown again</span>
                <div className="row" style={{ flexWrap: "wrap" }}>
                  <code className="mono grow" style={{ fontSize: 13, wordBreak: "break-all" }}>{newKey}</code>
                  <button className="btn btn-sm" onClick={() => navigator.clipboard?.writeText(newKey).then(() => toast("Key copied."))}><IconCopy /> Copy</button>
                  <button className="btn btn-sm btn-ghost" onClick={() => setNewKey(null)}>Done</button>
                </div>
              </div>
            )}
            {!keys.data ? <Skel h={60} /> : keys.data.length === 0 ? <Empty icon={<IconKey />} title="No keys yet">Create one and paste it into Atlas → Extensions → Deskly.</Empty> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Name</th><th>Key</th><th>Created</th><th>Last used</th><th /></tr></thead>
                  <tbody>
                    {keys.data.map((k) => (
                      <tr key={k.id} style={k.revoked_at ? { opacity: 0.5 } : undefined}>
                        <td><b>{k.name}</b></td>
                        <td className="mono tiny">{k.prefix}…</td>
                        <td className="tiny">{when(k.created_at)}</td>
                        <td className="tiny">{when(k.last_used_at)}</td>
                        <td style={{ textAlign: "right" }}>{k.revoked_at ? <span className="badge plain">Revoked</span> : <button className="btn btn-sm btn-ghost btn-danger" onClick={() => revoke(k.id)}>Revoke</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <pre className="code-block">{`curl ${origin || "https://deskly.example"}/api/v1/office-today \\
  -H "Authorization: Bearer dk_live_…"`}</pre>
          </div>
        </section>
      )}

      {isAdmin && (
        <section className="card">
          <div className="card-head"><div><h2>Demo data</h2><p>Reseed Neelgiri Labs for the current week. This wipes everything you changed.</p></div><button className="btn btn-danger" onClick={reset} disabled={busy === "reset"}>Reset demo</button></div>
        </section>
      )}
    </div>
  );
}
