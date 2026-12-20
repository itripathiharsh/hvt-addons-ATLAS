"use client";
import { useEffect, useRef, useState } from "react";
import { api, toast, useFetch, useLiveVersion } from "@/components/client";
import { PageHeader } from "@/components/PageHeader";
import { Empty, Skel, SkelList } from "@/components/Skeleton";
import { IconBolt, IconChevronLeft, IconChevronRight, IconClock, IconExternal, IconRoom } from "@/components/Icons";
import { addDays, fmtDay, fmtTime, istDay, istInstant, istMinutes } from "@/lib/time";
import type { Floor, Room, RoomBooking } from "@/lib/types";

type PRoom = Omit<Room, "display_token">;
type B = RoomBooking & { person: { id: string; name: string } | null };
type Day = { day: string; rooms: PRoom[]; bookings: B[]; floors: Floor[]; mine: (RoomBooking & { room?: PRoom })[]; display_tokens: Record<string, string>; now: string };

const START = 8 * 60;
const END = 20 * 60;
const SPAN = END - START;
const SLOTS = SPAN / 30;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function RoomsBoard({ meId, initialDay }: { meId: string; initialDay: string }) {
  const v = useLiveVersion();
  const [day, setDay] = useState(initialDay);
  const board = useFetch<Day>(`/api/app/rooms?day=${day}`, [v]);
  const [drag, setDrag] = useState<null | { roomId: string; a: number; b: number }>(null);
  const [draft, setDraft] = useState<null | { room: PRoom; start: number; end: number; title: string }>(null);
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const findRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30_000);
    if (window.location.hash === "#find") findRef.current?.scrollIntoView({ block: "start" });
    return () => clearInterval(t);
  }, []);

  const today = istDay();
  const nowMin = day === today ? istMinutes(new Date()) : day < today ? END : START - 1;

  const slotFrom = (e: React.PointerEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(SLOTS - 1, Math.floor(((e.clientX - r.left) / r.width) * SLOTS)));
  };

  function down(e: React.PointerEvent<HTMLDivElement>, room: PRoom) {
    if ((e.target as HTMLElement).closest(".tl-block")) return;
    if (e.pointerType === "touch") return; // touch: tap opens the form (onClick) so the row can still scroll
    const s = slotFrom(e, e.currentTarget);
    if (START + (s + 1) * 30 <= nowMin) return toast("That time has passed. Pick a later slot.", "error");
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ roomId: room.id, a: s, b: s });
  }
  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (drag) setDrag({ ...drag, b: slotFrom(e, e.currentTarget) });
  }
  function open(room: PRoom, lo: number, hi: number) {
    let start = START + lo * 30;
    if (start < nowMin) start = Math.ceil(nowMin / 5) * 5;
    const end = Math.max(START + (hi + 1) * 30, start + 15);
    setDraft({ room, start, end, title: "" });
  }
  function up(room: PRoom) {
    if (!drag) return;
    const lo = Math.min(drag.a, drag.b);
    const hi = Math.max(drag.a, drag.b);
    setDrag(null);
    open(room, lo, hi);
  }
  function tap(e: React.MouseEvent<HTMLDivElement>, room: PRoom) {
    if ((e.nativeEvent as PointerEvent).pointerType !== "touch") return;
    if ((e.target as HTMLElement).closest(".tl-block")) return;
    const r = e.currentTarget.getBoundingClientRect();
    const s = Math.max(0, Math.min(SLOTS - 1, Math.floor(((e.clientX - r.left) / r.width) * SLOTS)));
    if (START + (s + 1) * 30 <= nowMin) return toast("That time has passed. Pick a later slot.", "error");
    open(room, s, s + 1);
  }

  async function submit() {
    if (!draft) return;
    setBusy(true);
    try {
      await api("/api/app/room-bookings", {
        method: "POST",
        json: { roomId: draft.room.id, title: draft.title || "Meeting", startsAt: istInstant(day, hhmm(draft.start)).toISOString(), endsAt: istInstant(day, hhmm(draft.end)).toISOString() },
      });
      toast(`${draft.room.name} booked, ${fmtTime(istInstant(day, hhmm(draft.start)))}–${fmtTime(istInstant(day, hhmm(draft.end)))}. Check in within 10 minutes of the start.`);
      setDraft(null);
      board.reload();
    } catch (e) {
      toast((e as Error).message, "error");
      setShake(true);
      setTimeout(() => setShake(false), 450);
    } finally {
      setBusy(false);
    }
  }

  async function act(path: string, method: string, msg: string) {
    try {
      await api(path, { method, json: method === "POST" ? {} : undefined });
      toast(msg);
      board.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  const options: number[] = [];
  for (let m = START; m <= END; m += 15) options.push(m);
  const hours = Array.from({ length: 13 }, (_, i) => START + i * 60);

  return (
    <div className="page">
      <PageHeader title="Meeting rooms" sub="Drag across a row to book. Overlapping bookings are refused, and a room nobody checks in to frees up 10 minutes after the start.">
        <button className="btn btn-primary" onClick={() => findRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}><IconBolt /> Find a room now</button>
      </PageHeader>

      <section className="stack">
        <div className="row between" style={{ flexWrap: "wrap", gap: 12 }}>
          <div>
            <h2 style={{ fontSize: 17 }}>{fmtDay(day)}{day === today ? " · today" : ""}</h2>
            <p className="tiny muted" style={{ marginTop: 2 }}>{board.data ? `${board.data.bookings.length} booking${board.data.bookings.length === 1 ? "" : "s"} across ${board.data.rooms.length} rooms` : "Loading…"}</p>
          </div>
          <div className="row">
            <button className="btn btn-icon btn-sm" onClick={() => setDay(addDays(day, -1))} disabled={day <= today} aria-label="Previous day"><IconChevronLeft /></button>
            <button className="btn btn-sm" onClick={() => setDay(today)} disabled={day === today}>Today</button>
            <button className="btn btn-icon btn-sm" onClick={() => setDay(addDays(day, 1))} aria-label="Next day"><IconChevronRight /></button>
          </div>
        </div>
        <div className="tl">
          <div className="tl-scroll">
            <div className="tl-inner">
              <div className="tl-head">
                <div className="tl-room"><span className="eyebrow">Room</span></div>
                <div className="tl-hours">
                  {hours.map((m, i) => (i === 0 || i === 12 ? null : <span key={m} style={{ left: `${((m - START) / SPAN) * 100}%` }}>{hhmm(m)}</span>))}
                </div>
              </div>
              {!board.data
                ? [0, 1, 2, 3].map((i) => <div key={i} className="tl-row"><div className="tl-room"><Skel w={80} h={12} /></div><div className="tl-track" /></div>)
                : board.data.rooms.map((room) => {
                    const floor = board.data!.floors.find((f) => f.id === room.floor_id);
                    const blocks = board.data!.bookings.filter((b) => b.room_id === room.id);
                    const sel = drag && drag.roomId === room.id ? { lo: Math.min(drag.a, drag.b), hi: Math.max(drag.a, drag.b) } : null;
                    const token = board.data!.display_tokens[room.id];
                    return (
                      <div className="tl-row" key={room.id}>
                        <div className="tl-room">
                          <b className="truncate">{room.name}</b>
                          <span className="micro muted mono">{room.capacity} SEATS · {floor?.name.split(" · ")[0].toUpperCase()}</span>
                          {token && <a className="micro accent" href={`/display/${token}`} target="_blank" rel="noreferrer">Room display <IconExternal width={10} height={10} style={{ verticalAlign: -1 }} /></a>}
                        </div>
                        <div className="tl-track" onPointerDown={(e) => down(e, room)} onPointerMove={move} onPointerUp={() => up(room)} onPointerCancel={() => setDrag(null)} onClick={(e) => tap(e, room)}
                          aria-label={`${room.name} timeline`}>
                          {nowMin > START && <div className="tl-past" style={{ width: `${Math.min(100, ((nowMin - START) / SPAN) * 100)}%` }} />}
                          {day === today && nowMin > START && nowMin < END && <div className="tl-now" style={{ left: `${((nowMin - START) / SPAN) * 100}%` }} />}
                          {blocks.map((b) => {
                            const s = Math.max(START, istDay(b.starts_at) < day ? START : istMinutes(b.starts_at));
                            const e = Math.min(END, istDay(b.ends_at) > day ? END : istMinutes(b.ends_at));
                            if (e <= START || s >= END) return null;
                            const mine = b.person_id === meId;
                            return (
                              <div key={b.id} className={`tl-block ${mine ? "mine" : ""} ${b.status === "checked_in" ? "used" : ""}`}
                                style={{ left: `${((s - START) / SPAN) * 100}%`, width: `calc(${((e - s) / SPAN) * 100}% - 3px)` }}
                                title={`${b.title} · ${fmtTime(b.starts_at)}–${fmtTime(b.ends_at)} · ${b.person?.name ?? ""}${b.status === "checked_in" ? " · checked in" : ""}`}>
                                <b>{b.title}</b>
                                <span>{hhmm(istMinutes(b.starts_at))}–{hhmm(istMinutes(b.ends_at))}{mine ? " · you" : ` · ${b.person?.name.split(" ")[0] ?? ""}`}</span>
                              </div>
                            );
                          })}
                          {sel && <div className="tl-sel" style={{ left: `${(sel.lo / SLOTS) * 100}%`, width: `${((sel.hi - sel.lo + 1) / SLOTS) * 100}%` }} />}
                        </div>
                      </div>
                    );
                  })}
            </div>
          </div>
        </div>
        <div className="legend">
          <span><i style={{ background: "rgba(76,155,255,.3)", border: "1px solid var(--accent)" }} />Yours</span>
          <span><i style={{ background: "var(--surface-3)", borderLeft: "2px solid var(--ok)" }} />Checked in</span>
          <span><i style={{ background: "var(--surface-3)", borderLeft: "2px solid var(--text-3)" }} />Booked, not checked in</span>
          <span><i style={{ background: "var(--danger)", width: 2 }} />Now</span>
        </div>
      </section>

      <div className="grid-2" ref={findRef} id="find" style={{ scrollMarginTop: 70 }}>
        <FindNow onBooked={board.reload} />
        <section className="card">
          <div className="card-head"><h3 className="panel-title"><IconClock /> Your upcoming rooms</h3></div>
          {!board.data ? <SkelList rows={2} /> : board.data.mine.length === 0 ? (
            <Empty icon={<IconRoom />} title="Nothing booked">Drag across a room’s row above, or use Find a room now.</Empty>
          ) : (
            <div className="list">
              {board.data.mine.slice(0, 6).map((b) => {
                const startsSoon = new Date(b.starts_at).getTime() - Date.now() <= 15 * 60_000;
                return (
                  <div className="list-item" key={b.id}>
                    <div className="grow">
                      <div className="li-title truncate">{b.title}</div>
                      <div className="li-sub mono">{b.room?.name} · {fmtDay(istDay(b.starts_at))} · {fmtTime(b.starts_at)}–{fmtTime(b.ends_at)}</div>
                    </div>
                    {b.status === "checked_in" ? <span className="badge badge-ok">Checked in</span> : startsSoon ? (
                      <button className="btn btn-sm btn-primary" onClick={() => act(`/api/app/room-bookings/${b.id}/checkin`, "POST", "Checked in. The room is held for you.")}>Check in</button>
                    ) : <span className="badge badge-sky">Booked</span>}
                    <button className="btn btn-sm btn-ghost btn-danger" onClick={() => act(`/api/app/room-bookings/${b.id}`, "DELETE", "Room released.")}>Cancel</button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {draft && (
        <div className="scrim" onClick={() => setDraft(null)}>
          <div className={`modal ${shake ? "shake" : ""}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="room-modal-title">
            <div className="stack-sm">
              <span className="eyebrow">{fmtDay(day)} · {draft.room.capacity} seats{draft.room.amenities.length ? ` · ${draft.room.amenities.join(", ")}` : ""}</span>
              <h3 id="room-modal-title">Book {draft.room.name}</h3>
            </div>
            <label className="field"><span>What’s it for?</span>
              <input className="input" autoFocus value={draft.title} placeholder="e.g. Design review" onChange={(e) => setDraft({ ...draft, title: e.target.value })} onKeyDown={(e) => e.key === "Enter" && submit()} />
            </label>
            <div className="grid-2" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <label className="field"><span>From</span>
                <select className="select" value={draft.start} onChange={(e) => { const s = Number(e.target.value); setDraft({ ...draft, start: s, end: Math.max(draft.end, s + 15) }); }}>
                  {[...new Set([draft.start, ...options])].sort((a, b) => a - b).filter((m) => m < END && m >= Math.min(draft.start, nowMin)).map((m) => <option key={m} value={m}>{hhmm(m)}</option>)}
                </select>
              </label>
              <label className="field"><span>To</span>
                <select className="select" value={draft.end} onChange={(e) => setDraft({ ...draft, end: Number(e.target.value) })}>
                  {[...new Set([draft.end, ...options])].sort((a, b) => a - b).filter((m) => m > draft.start).map((m) => <option key={m} value={m}>{hhmm(m)}</option>)}
                </select>
              </label>
            </div>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setDraft(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={submit} disabled={busy}>{busy ? "Booking…" : "Book room"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FindNow({ onBooked }: { onBooked: () => void }) {
  const [minutes, setMinutes] = useState(30);
  const [seats, setSeats] = useState(2);
  const v = useLiveVersion();
  const res = useFetch<{ starts_at: string; ends_at: string; rooms: PRoom[] }>(`/api/app/rooms/available?minutes=${minutes}&capacity=${seats}`, [v]);
  async function book(r: PRoom) {
    if (!res.data) return;
    try {
      await api("/api/app/room-bookings", { method: "POST", json: { roomId: r.id, title: "Quick meeting", startsAt: res.data.starts_at, endsAt: res.data.ends_at } });
      toast(`${r.name} is yours until ${fmtTime(res.data.ends_at)}. Check in at the room display or here.`);
      res.reload();
      onBooked();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }
  return (
    <section className="card">
      <div className="card-head"><h3 className="panel-title"><IconBolt /> Find a room now</h3></div>
      <div className="row-wrap" style={{ marginBottom: 14 }}>
        <div className="seg" aria-label="Length">{[30, 60].map((m) => <button key={m} className={m === minutes ? "on" : ""} onClick={() => setMinutes(m)}>Next {m} min</button>)}</div>
        <div className="seg" aria-label="Seats">{[1, 2, 4, 8].map((s) => <button key={s} className={s === seats ? "on" : ""} onClick={() => setSeats(s)}>{s}+</button>)}</div>
      </div>
      {!res.data ? <SkelList rows={2} /> : res.data.rooms.length === 0 ? (
        <Empty title="Nothing free">No room is free for the next {minutes} minutes with {seats}+ seats. Try fewer seats or a shorter slot.</Empty>
      ) : (
        <div className="list">
          {res.data.rooms.map((r) => (
            <div key={r.id} className="list-item">
              <span className="badge badge-ok plain" style={{ width: 8, height: 8, padding: 0, borderRadius: 4, background: "var(--ok)" }} aria-hidden />
              <div className="grow">
                <div className="li-title">{r.name}</div>
                <div className="li-sub">{r.capacity} seats{r.amenities.length ? ` · ${r.amenities.join(", ")}` : ""}</div>
              </div>
              <button className="btn btn-sm" onClick={() => book(r)}>Book until {fmtTime(res.data!.ends_at)}</button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
