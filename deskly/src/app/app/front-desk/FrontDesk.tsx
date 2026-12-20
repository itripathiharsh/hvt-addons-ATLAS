"use client";
import { useEffect, useRef, useState } from "react";
import { api, toast, useFetch, useLiveVersion } from "@/components/client";
import { PageHeader } from "@/components/PageHeader";
import { Empty, SkelList } from "@/components/Skeleton";
import { IconCheck, IconGuest, IconScan, IconX } from "@/components/Icons";
import { Scanner } from "./Scanner";
import { fmtTime, istDay } from "@/lib/time";
import type { Visitor } from "@/lib/types";

type V = Omit<Visitor, "pass_token_hash"> & { host?: { name: string } | null };
type Lookup = { visitor: V; host: { name: string; team: string } | null; validity: { ok: boolean; reason?: string }; nda: { required: boolean; text: string } };

function formatCode(raw: string) {
  const s = raw.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 12);
  return s.replace(/(.{4})(?=.)/g, "$1-");
}

export function FrontDesk({ people, officeName }: { people: { id: string; name: string; team: string }[]; officeName: string }) {
  const v = useLiveVersion();
  const today = istDay();
  const expected = useFetch<V[]>(`/api/app/visitors?scope=today&day=${today}`, [v]);
  const inside = useFetch<V[]>(`/api/app/visitors?scope=inside`, [v]);
  const [code, setCode] = useState("");
  const [found, setFound] = useState<(Lookup & { code: string }) | null>(null);
  const [nda, setNda] = useState(false);
  const [done, setDone] = useState<null | { name: string; host: string; at: string }>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"scan" | "walkin">("scan");
  const [walkins, setWalkins] = useState<Record<string, string>>({});
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setWalkins(JSON.parse(sessionStorage.getItem("deskly-walkins") ?? "{}"));
    } catch {
      /* ignore */
    }
  }, []);
  const saveWalkins = (w: Record<string, string>) => {
    setWalkins(w);
    sessionStorage.setItem("deskly-walkins", JSON.stringify(w));
  };

  async function lookup(raw: string) {
    setDone(null);
    setBusy(true);
    try {
      const r = await api<Lookup>("/api/app/frontdesk/lookup", { method: "POST", json: { code: raw } });
      setFound({ ...r, code: raw });
      setNda(false);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
    } catch (e) {
      setFound(null);
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function checkIn() {
    if (!found) return;
    setBusy(true);
    try {
      const r = await api<{ visitor: V; host: { name: string } | null }>("/api/app/frontdesk/checkin", { method: "POST", json: { code: found.code, ndaAccepted: nda } });
      setDone({ name: r.visitor.name, host: r.host?.name ?? "the host", at: r.visitor.checked_in_at ?? new Date().toISOString() });
      setFound(null);
      setCode("");
      toast(`${r.visitor.name} checked in. ${r.host?.name ?? "The host"} has been told.`);
      expected.reload();
      inside.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function checkOut(id: string, name: string) {
    try {
      await api(`/api/app/visitors/${id}`, { method: "POST", json: { action: "checkout" } });
      toast(`${name} checked out.`);
      inside.reload();
      expected.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  const exp = (expected.data ?? []).filter((x) => x.status === "expected");
  const canCheckIn = found && found.visitor.status === "expected" && found.validity.ok;

  return (
    <div className="page">
      <PageHeader title="Front desk" sub={`${officeName} reception · scan a guest’s QR pass with this device’s camera, or type the code`} />
      <div className="fd">
        <div className="fd-col">
          <div className="seg" style={{ width: "100%" }} role="tablist">
            <button role="tab" aria-selected={tab === "scan"} className={tab === "scan" ? "on" : ""} style={{ flex: 1, height: 34 }} onClick={() => setTab("scan")}>Scan a pass</button>
            <button role="tab" aria-selected={tab === "walkin"} className={tab === "walkin" ? "on" : ""} style={{ flex: 1, height: 34 }} onClick={() => setTab("walkin")}>Walk-in</button>
          </div>

          {tab === "scan" ? (
            <>
              <Scanner onResult={(t) => { const c = formatCode(t.match(/\/pass\/([^/?#\s]+)/)?.[1] ?? t); setCode(c); lookup(t); }} />
              <form className="card stack" onSubmit={(e) => { e.preventDefault(); if (code) lookup(code); }}>
                <label className="field"><span>Or type the 12-letter pass code</span>
                  <input className="input code-input" value={code} onChange={(e) => setCode(formatCode(e.target.value))} placeholder="XXXX-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-label="Pass code" />
                </label>
                <button className="btn btn-primary btn-lg btn-block" disabled={busy || code.replace(/-/g, "").length < 12}>Look up pass</button>
              </form>
            </>
          ) : (
            <WalkIn people={people} onCreated={(id, c) => { saveWalkins({ ...walkins, [id]: c }); expected.reload(); }} />
          )}

          <div ref={resultRef} style={{ scrollMarginTop: 70 }}>
            {done && (
              <div className="vcard ok" role="status">
                <span className="row"><span className="day-tick in" style={{ position: "static" }}><IconCheck /></span><span className="eyebrow ok-text">Checked in · {fmtTime(done.at)}</span></span>
                <div className="vcard-name">{done.name}</div>
                <span className="small secondary">{done.host} has been told their guest is at reception.</span>
              </div>
            )}
            {found && (
              <div className={`vcard ${canCheckIn ? "" : "bad"}`}>
                <div className="row between" style={{ alignItems: "flex-start" }}>
                  <div className="grow">
                    <div className="vcard-name">{found.visitor.name}</div>
                    <div className="small secondary">{found.visitor.company ?? "No company given"}</div>
                  </div>
                  {found.visitor.status === "checked_in" ? <span className="badge badge-ok">Already in</span> : found.validity.ok ? <span className="badge badge-sky">Valid today</span> : <span className="badge badge-danger">Not valid</span>}
                </div>
                <div className="kv">
                  <div><span className="eyebrow">Host</span><b className="truncate">{found.host?.name}</b><span className="tiny muted">{found.host?.team}</span></div>
                  <div><span className="eyebrow">Expected</span><b className="mono">{fmtTime(found.visitor.expected_at)}</b><span className="tiny muted truncate">{found.visitor.purpose ?? ""}</span></div>
                </div>
                {!found.validity.ok && <p className="small danger-text">{found.validity.reason}</p>}
                {found.visitor.walk_in_approval === "pending" && <p className="small warn-text">Waiting for {found.host?.name} to approve this walk-in.</p>}
                {found.nda.required && found.visitor.status === "expected" && (
                  <label className="check" style={{ alignItems: "flex-start" }}>
                    <input type="checkbox" checked={nda} onChange={(e) => setNda(e.target.checked)} style={{ marginTop: 3 }} />
                    <span>The visitor read and accepts: “{found.nda.text}”</span>
                  </label>
                )}
                {canCheckIn && (
                  <button className="btn btn-primary btn-xl btn-block" onClick={checkIn} disabled={busy || (found.nda.required && !nda) || found.visitor.walk_in_approval === "pending"}>
                    <IconCheck /> Check in and tell {found.host?.name.split(" ")[0] ?? "the host"}
                  </button>
                )}
                <button className="btn btn-ghost btn-sm" onClick={() => setFound(null)}><IconX /> Clear</button>
              </div>
            )}
          </div>
        </div>

        <div className="fd-col">
          <section className="card">
            <div className="card-head"><div><h3>Inside now</h3><p>For fire safety: everyone who hasn’t checked out.</p></div><span className="badge badge-ok num">{inside.data?.length ?? 0}</span></div>
            {!inside.data ? <SkelList rows={2} /> : inside.data.length === 0 ? <Empty title="No visitors inside" /> : (
              <div className="list">
                {inside.data.map((x) => (
                  <div key={x.id} className="list-item">
                    <div className="grow"><div className="li-title truncate">{x.name}</div><div className="li-sub truncate">{x.company ? `${x.company} · ` : ""}with {x.host?.name} · in since <span className="mono">{fmtTime(x.checked_in_at!)}</span></div></div>
                    <button className="btn btn-sm" onClick={() => checkOut(x.id, x.name)}>Check out</button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-head"><h3>Expected today</h3><span className="badge badge-sky num">{exp.length}</span></div>
            {!expected.data ? <SkelList rows={2} /> : exp.length === 0 ? <Empty icon={<IconGuest />} title="Nobody else expected">Walk-ins can be registered from the Walk-in tab.</Empty> : (
              <div className="list">
                {exp.map((x) => (
                  <div key={x.id} className="list-item">
                    <span className="mono tiny muted" style={{ width: 62, flex: "none" }}>{fmtTime(x.expected_at)}</span>
                    <div className="grow"><div className="li-title truncate">{x.name}</div><div className="li-sub truncate">{x.company ? `${x.company} · ` : ""}host {x.host?.name}</div></div>
                    {x.walk_in ? (
                      x.walk_in_approval === "pending" ? <span className="badge badge-warn">Waiting for host</span> : walkins[x.id] ? <button className="btn btn-sm btn-primary" onClick={() => { setCode(walkins[x.id]); setTab("scan"); lookup(walkins[x.id]); }}>Check in</button> : <span className="badge badge-ok">Approved</span>
                    ) : <span className="badge plain">Pass sent</span>}
                  </div>
                ))}
              </div>
            )}
          </section>
          <p className="tiny muted row" style={{ alignItems: "flex-start" }}><IconScan width={14} height={14} style={{ flex: "none", marginTop: 2 }} /> Works in Chrome on any Android phone: no app. Passes are valid only on the visit day and stop working at midnight IST.</p>
        </div>
      </div>
    </div>
  );
}

function WalkIn({ people, onCreated }: { people: { id: string; name: string; team: string }[]; onCreated: (id: string, code: string) => void }) {
  const [f, setF] = useState({ name: "", company: "", purpose: "", hostId: "" });
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ visitor: V; code: string }>("/api/app/visitors", { method: "POST", json: { ...f, walkIn: true, expectedAt: new Date().toISOString() } });
      onCreated(r.visitor.id, r.code);
      toast(`Asked ${people.find((p) => p.id === f.hostId)?.name} to approve. It appears under Expected today.`);
      setF({ name: "", company: "", purpose: "", hostId: "" });
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="card stack" onSubmit={submit}>
      <div><h3 style={{ fontSize: 16 }}>Register a walk-in</h3><p className="tiny muted" style={{ marginTop: 4 }}>The host gets a notification and an email to approve. Then check the guest in from Expected today.</p></div>
      <label className="field"><span>Guest’s name</span><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <div className="grid-2">
        <label className="field"><span>Company</span><input className="input" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></label>
        <label className="field"><span>Purpose</span><input className="input" value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} /></label>
      </div>
      <label className="field"><span>Here to see</span>
        <select className="select" required value={f.hostId} onChange={(e) => setF({ ...f, hostId: e.target.value })}>
          <option value="">Pick the host</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.team}</option>)}
        </select>
      </label>
      <button className="btn btn-primary btn-lg" disabled={busy}>Ask the host</button>
    </form>
  );
}
