"use client";
import { useEffect, useRef, useState } from "react";
import { api, toast, useFetch, useLiveVersion } from "@/components/client";
import { PageHeader } from "@/components/PageHeader";
import { Empty, SkelList } from "@/components/Skeleton";
import { IconCopy, IconExternal, IconGuest, IconPlus, IconShield } from "@/components/Icons";
import { fmtDay, fmtTime, istDay, istInstant } from "@/lib/time";
import type { Visitor } from "@/lib/types";

type V = Omit<Visitor, "pass_token_hash">;
type Created = { visitor: V; code: string; pass_url: string };

const STATUS: Record<string, [string, string]> = {
  expected: ["Expected", "badge-sky"],
  checked_in: ["At the office", "badge-ok"],
  checked_out: ["Left", ""],
  cancelled: ["Cancelled", ""],
  denied: ["Declined", "badge-danger"],
};

export function VisitorsBoard({ today, retentionDays }: { today: string; retentionDays: number }) {
  const v = useLiveVersion();
  const list = useFetch<V[]>("/api/app/visitors?scope=mine", [v]);
  const [form, setForm] = useState({ name: "", email: "", phone: "", company: "", purpose: "", date: today, time: "11:00" });
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (window.location.hash === "#invite") nameRef.current?.focus();
  }, []);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<Created>("/api/app/visitors", {
        method: "POST",
        json: { name: form.name, email: form.email || undefined, phone: form.phone || undefined, company: form.company || undefined, purpose: form.purpose || undefined, expectedAt: istInstant(form.date, form.time).toISOString() },
      });
      setCreated(r);
      toast(r.visitor.email ? `Pass emailed to ${r.visitor.email} (see Emails).` : "Pass created. Share the link with your guest.");
      setForm({ ...form, name: "", email: "", phone: "", company: "", purpose: "" });
      list.reload();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function act(id: string, action: string, msg: string) {
    try {
      const r = await api<Partial<Created>>(`/api/app/visitors/${id}`, { method: "POST", json: { action } });
      if (r.code && r.pass_url && r.visitor) setCreated(r as Created);
      toast(msg);
      list.reload();
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }

  const all = list.data ?? [];
  const pending = all.filter((x) => x.walk_in_approval === "pending" && x.status === "expected");
  const upcoming = all.filter((x) => (x.status === "expected" || x.status === "checked_in") && x.walk_in_approval !== "pending");
  const past = all.filter((x) => !["expected", "checked_in"].includes(x.status)).slice(0, 12);

  return (
    <div className="page">
      <PageHeader title="Visitors" sub={`Guests get a QR pass by email and you’re told when they reach reception. Their details are deleted ${retentionDays} days after the visit.`}>
        <button className="btn btn-primary" onClick={() => { nameRef.current?.focus(); nameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }}><IconPlus /> Invite a visitor</button>
      </PageHeader>

      {pending.length > 0 && (
        <section className="card" style={{ borderColor: "var(--accent-line)" }}>
          <div className="card-head"><div><h3>Walk-ins asking for you</h3><p>The front desk can’t check them in until you approve.</p></div></div>
          <div className="list">
            {pending.map((x) => (
              <div key={x.id} className="list-item">
                <div className="grow"><div className="li-title">{x.name}{x.company && <span className="muted"> · {x.company}</span>}</div><div className="li-sub">{x.purpose ?? "No purpose given"} · at reception since {fmtTime(x.created_at)}</div></div>
                <button className="btn btn-sm btn-danger" onClick={() => act(x.id, "deny", "Declined. The front desk can see it.")}>Decline</button>
                <button className="btn btn-sm btn-primary" onClick={() => act(x.id, "approve", "Approved. The front desk can check them in.")}>Approve</button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid-2" style={{ alignItems: "start" }}>
        <form className="card stack" onSubmit={invite} id="invite" style={{ scrollMarginTop: 70 }}>
          <div className="card-head" style={{ marginBottom: 4 }}><div><h2 className="panel-title"><IconGuest /> Invite a visitor</h2><p>Only what the front desk needs to let them in.</p></div></div>
          <label className="field"><span>Guest’s name</span><input ref={nameRef} className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Rahul Menon" autoComplete="off" /></label>
          <div className="grid-2">
            <label className="field"><span>Company</span><input className="input" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} placeholder="Kaveri AgroTech" /></label>
            <label className="field"><span>Purpose</span><input className="input" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder="Interview" /></label>
          </div>
          <div className="grid-2">
            <label className="field"><span>Email, for the pass</span><input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="rahul@kaveri.in" /></label>
            <label className="field"><span>Phone <span className="muted">· optional</span></span><input className="input" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          </div>
          <div className="grid-2">
            <label className="field"><span>Date</span><input className="input" type="date" min={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
            <label className="field"><span>Time, IST</span><input className="input" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></label>
          </div>
          <p className="tiny muted row" style={{ alignItems: "flex-start" }}>
            <IconShield width={14} height={14} style={{ flex: "none", marginTop: 2, color: "var(--accent)" }} />
            <span>Under the DPDP Act we collect the minimum and delete it {retentionDays} days after the visit; only counts are kept. Phone is optional because Deskly sends no SMS.</span>
          </p>
          <button className="btn btn-primary btn-lg" disabled={busy}>{busy ? "Creating pass…" : "Send QR pass"}</button>
        </form>

        <div className="stack">
          {created && (
            <section className="vcard ok" role="status">
              <div className="row between"><span className="eyebrow">Pass ready</span><button className="btn btn-ghost btn-sm" onClick={() => setCreated(null)}>Dismiss</button></div>
              <div className="vcard-name">{created.visitor.name}</div>
              <div className="pass-code" style={{ textAlign: "left", fontSize: 20 }}>{created.code}</div>
              <p className="tiny secondary">Shown once here. Deskly stores only a hash of this code. {created.visitor.email ? "A copy went to the guest’s email." : ""}</p>
              <div className="row-wrap">
                <a className="btn btn-sm btn-primary" href={`/pass/${created.code}`} target="_blank" rel="noreferrer">Open pass <IconExternal /></a>
                <button className="btn btn-sm" onClick={() => navigator.clipboard?.writeText(created.pass_url).then(() => toast("Link copied."))}><IconCopy /> Copy link</button>
              </div>
            </section>
          )}
          <section className="card card-flush">
            <div className="card-sec row between"><h3 style={{ fontSize: 15 }}>Your guests</h3><span className="badge plain num">{upcoming.length}</span></div>
            <div className="card-sec">
              {!list.data ? <SkelList rows={3} /> : upcoming.length === 0 ? <Empty icon={<IconGuest />} title="No upcoming visitors">Invite someone and they’ll get a QR pass to show at reception.</Empty> : (
                <div className="list">
                  {upcoming.map((x) => (
                    <div key={x.id} className="list-item" style={{ flexWrap: "wrap" }}>
                      <div className="grow" style={{ minWidth: 180 }}>
                        <div className="li-title truncate">{x.name}{x.company && <span className="muted"> · {x.company}</span>}</div>
                        <div className="li-sub mono">{fmtDay(istDay(x.expected_at))} · {fmtTime(x.expected_at)}{x.checked_in_at ? ` · arrived ${fmtTime(x.checked_in_at)}` : ""}</div>
                      </div>
                      <span className={`badge ${STATUS[x.status][1]}`}>{STATUS[x.status][0]}</span>
                      {x.status === "expected" && (
                        <span className="row" style={{ gap: 2 }}>
                          <button className="btn btn-sm btn-ghost" title="Make a new pass; the old one stops working" onClick={() => act(x.id, "reissue", "New pass created. The old code no longer works.")}>New pass</button>
                          <button className="btn btn-sm btn-ghost btn-danger" onClick={() => act(x.id, "cancel", "Visit cancelled. The pass no longer works.")}>Cancel</button>
                        </span>
                      )}
                      {x.status === "checked_in" && <button className="btn btn-sm" onClick={() => act(x.id, "checkout", "Checked out.")}>Check out</button>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
          {past.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Earlier visitor</th><th>Date</th><th>Status</th></tr></thead>
                <tbody>
                  {past.map((x) => (
                    <tr key={x.id}>
                      <td><b>{x.name}</b>{x.company && <span className="muted"> · {x.company}</span>}</td>
                      <td className="mono tiny">{fmtDay(istDay(x.expected_at))}</td>
                      <td><span className={`badge ${STATUS[x.status][1]}`}>{x.personal_data_deleted_at ? "Data deleted" : STATUS[x.status][0]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
