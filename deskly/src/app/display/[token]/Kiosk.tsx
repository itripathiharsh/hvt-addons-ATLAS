"use client";
import { useEffect, useState } from "react";
import { api, toast } from "@/components/client";
import { fmtTime, istMinutes } from "@/lib/time";

type B = { id: string; title: string; starts_at: string; ends_at: string; status: string; organiser: string } | null;
type D = { room: { name: string; capacity: number; amenities: string[] }; floor: string; current: B; next: B; upcoming: B[]; now: string };

const DAY_START = 8 * 60;
const DAY_END = 20 * 60;
const pos = (iso: string) => Math.max(0, Math.min(100, ((istMinutes(iso) - DAY_START) / (DAY_END - DAY_START)) * 100));

/** Kiosk page for an old phone or tablet outside the room. Plain polling: fine on low-end Android. */
export function Kiosk({ token }: { token: string }) {
  const [d, setD] = useState<D | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState<Date | null>(null);
  const load = () => api<D>(`/api/display/${token}`).then((x) => { setD(x); setErr(""); }).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
    setClock(new Date());
    const a = setInterval(load, 15_000);
    const b = setInterval(() => setClock(new Date()), 10_000);
    return () => { clearInterval(a); clearInterval(b); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function act(action: "book" | "checkin", minutes?: number) {
    setBusy(true);
    try {
      await api(`/api/display/${token}`, { method: "POST", json: { action, minutes } });
      toast(action === "book" ? `Booked for ${minutes} minutes and checked in.` : "Checked in. The room is held.");
      await load();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  if (err && !d) return <main className="kiosk"><div className="k-top"><span>Room display</span></div><div className="k-main"><div className="k-state">This display link isn’t valid</div><p className="muted">{err} Ask the office manager for the room’s current display link.</p></div><div /></main>;
  if (!d) return <main className="kiosk" aria-busy="true"><div className="k-top"><span>Loading</span></div><div className="k-main"><span className="skel" style={{ height: 90, width: "60%", display: "block" }} /></div><div /></main>;

  const busyNow = !!d.current;
  const now = Date.now();
  const needsCheckIn = (d.current && d.current.status === "booked") || (d.next && d.next.status === "booked" && new Date(d.next.starts_at).getTime() - now <= 15 * 60_000);
  const freeMinutes = d.next ? Math.floor((new Date(d.next.starts_at).getTime() - now) / 60_000) : 999;
  const later = d.upcoming.filter((b) => b && b.id !== d.current?.id).slice(0, 3);
  const nowPct = clock ? pos(clock.toISOString()) : 0;

  return (
    <main className={`kiosk ${busyNow ? "busy" : "free"}`}>
      <div className="k-top">
        <span className="truncate">{d.floor} · {d.room.capacity} seats{d.room.amenities.length ? ` · ${d.room.amenities.join(" · ")}` : ""}</span>
        <span className="k-clock">{clock ? fmtTime(clock) : ""}</span>
      </div>
      <div className="k-main">
        <h1 className="k-name">{d.room.name}</h1>
        <div className="k-state"><i aria-hidden />
          {busyNow ? <span>Busy · {d.current!.title}</span> : d.next ? <span>Free until {fmtTime(d.next.starts_at)}</span> : <span>Free for the rest of the day</span>}
        </div>
        {busyNow && (
          <div className="secondary" style={{ fontSize: "clamp(14px, 2vw, 18px)" }}>
            Until {fmtTime(d.current!.ends_at)} · booked by {d.current!.organiser}
            {d.current!.status === "booked" && <span className="warn-text"> · not checked in, frees up 10 minutes after the start</span>}
          </div>
        )}
        <div className="k-actions">
          {needsCheckIn && <button className="btn btn-primary" disabled={busy} onClick={() => act("checkin")}>Check in</button>}
          {!busyNow && freeMinutes >= 15 && <button className={`btn ${needsCheckIn ? "" : "btn-primary"}`} disabled={busy} onClick={() => act("book", freeMinutes >= 30 ? 30 : 15)}>Book {freeMinutes >= 30 ? 30 : 15} min</button>}
          {!busyNow && freeMinutes >= 60 && <button className="btn" disabled={busy} onClick={() => act("book", 60)}>Book 1 hour</button>}
        </div>
      </div>
      <div className="stack">
        <div className="stack-sm">
          <div className="k-day" aria-label="Today’s bookings, 8 am to 8 pm">
            {d.upcoming.filter(Boolean).map((b) => <b key={b!.id} style={{ left: `${pos(b!.starts_at)}%`, width: `${Math.max(0.6, pos(b!.ends_at) - pos(b!.starts_at))}%` }} />)}
            {clock && nowPct > 0 && nowPct < 100 && <span className="now" style={{ left: `${nowPct}%` }} />}
          </div>
          <div className="row between micro muted mono"><span>08:00</span><span>12:00</span><span>16:00</span><span>20:00</span></div>
        </div>
        <span className="eyebrow">Later today</span>
        {later.length === 0 ? <span className="muted">Nothing else booked.</span> : (
          <div className="k-list">
            {later.map((b) => (
              <div key={b!.id} className="k-item"><b className="truncate">{b!.title}</b><span className="mono muted nowrap">{fmtTime(b!.starts_at)}–{fmtTime(b!.ends_at)}</span></div>
            ))}
          </div>
        )}
        <div className="row between micro faint mono"><span>DESKLY · ROOM DISPLAY</span><span>TIMES IN IST</span></div>
      </div>
    </main>
  );
}
