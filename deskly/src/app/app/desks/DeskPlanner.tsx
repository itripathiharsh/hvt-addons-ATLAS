"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FloorMap, MapLegend, type MapBooking, type MapRoom } from "@/components/FloorMap";
import { api, toast, useFetch, useLiveVersion } from "@/components/client";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { Empty, Skel, SkelList } from "@/components/Skeleton";
import { IconCheck, IconPlus, IconRepeat, IconUsers } from "@/components/Icons";
import { addDays, fmtDay, isWeekend, WEEKDAY_SHORT, weekday } from "@/lib/time";
import type { Desk, DeskBooking, Floor, Office, Policy, RecurringBooking, Zone } from "@/lib/types";

type Me = { id: string; name: string; team: string };
type Week = { from: string; to: string; today: string; mine: (DeskBooking & { desk?: Desk })[]; summary: { day: string; booked: number; capacity: number }[]; policy: Policy; office: Office };
type DayMap = { floors: Floor[]; zones: Zone[]; desks: Desk[]; rooms: MapRoom[]; bookings: MapBooking[]; capacity: number; day: string; room_status: Record<string, { busy: boolean; label: string }> };
type Team = { mates: { person: { id: string; name: string; hue: number; team: string }; desk: Desk }[]; suggestions: { desk: Desk; near: { name: string }; distance: number }[] };

const ACTIVE = new Set(["booked", "checked_in"]);

export function DeskPlanner({ me, from, initialDay, sub }: { me: Me; from: string; initialDay: string; sub: string }) {
  const v = useLiveVersion();
  const router = useRouter();
  const [day, setDay] = useState(initialDay);
  const [floorId, setFloorId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [showSuggest, setShowSuggest] = useState(true);
  const [busy, setBusy] = useState(false);
  const [hl, setHl] = useState<string | null>(null);
  const [modal, setModal] = useState<null | { kind: "mine"; booking: MapBooking; desk: Desk } | { kind: "move"; desk: Desk; current: string }>(null);

  const week = useFetch<Week>(`/api/app/week?from=${from}&days=14`, [v]);
  const map = useFetch<DayMap>(`/api/app/map?day=${day}`, [v]);
  const team = useFetch<Team>(`/api/app/team?day=${day}`, [v]);
  const recurring = useFetch<RecurringBooking[]>(`/api/app/recurring`, [v]);

  useEffect(() => {
    if (!floorId && map.data?.floors[0]) setFloorId(map.data.floors[0].id);
  }, [map.data, floorId]);

  const today = week.data?.today ?? initialDay;
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(from, i)).filter((d) => !isWeekend(d)), [from]);
  const mineByDay = useMemo(() => new Map((week.data?.mine ?? []).filter((b) => ACTIVE.has(b.status)).map((b) => [b.day, b])), [week.data]);
  const summary = useMemo(() => new Map((week.data?.summary ?? []).map((s) => [s.day, s])), [week.data]);
  const maxAhead = week.data?.policy.max_days_ahead ?? 14;
  const lastBookable = addDays(today, maxAhead);
  const floor = map.data?.floors.find((f) => f.id === floorId) ?? map.data?.floors[0];
  const myDay = mineByDay.get(day);
  const people = useMemo(() => {
    if (!map.data || !floor) return [];
    const desks = new Map(map.data.desks.map((d) => [d.id, d]));
    return map.data.bookings.filter((b) => b.person && desks.get(b.desk_id)?.floor_id === floor.id).map((b) => ({ ...b, desk: desks.get(b.desk_id)! })).sort((a, b) => a.desk.code.localeCompare(b.desk.code));
  }, [map.data, floor]);

  async function refreshAll() {
    week.reload();
    map.reload();
    team.reload();
    recurring.reload();
    router.refresh();
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
      await refreshAll();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
      setModal(null);
    }
  }

  const book = (desk: Desk, replace = false) =>
    run(async () => {
      await api("/api/app/desk-bookings", { method: "POST", json: { day, deskId: desk.id, replace } });
      toast(`${desk.code} is yours on ${fmtDay(day)}.`);
    });

  const bookPicked = () =>
    run(async () => {
      const r = await api<{ results: { day: string; ok: boolean; message?: string }[] }>("/api/app/desk-bookings/week", { method: "POST", json: { days: [...picked].sort() } });
      const ok = r.results.filter((x) => x.ok).length;
      if (ok) toast(`Booked ${ok} office day${ok === 1 ? "" : "s"}, next to your team where we could.`);
      for (const b of r.results.filter((x) => !x.ok)) toast(`${fmtDay(b.day)}: ${b.message}`, "error");
      setPicked(new Set());
    });

  const cancel = (id: string) => run(async () => {
    await api(`/api/app/desk-bookings/${id}`, { method: "DELETE" });
    toast("Booking cancelled. The desk is free for others.");
  });

  const checkIn = () => run(async () => {
    const r = await api<{ desk: Desk }>("/api/app/checkin", { method: "POST", json: {} });
    toast(`Checked in at ${r.desk.code}.`);
  });

  function onDesk(desk: Desk, booking?: MapBooking) {
    if (day < today) return;
    if (booking && booking.person?.id === me.id) return setModal({ kind: "mine", booking, desk });
    const current = mineByDay.get(day);
    if (current) return setModal({ kind: "move", desk, current: current.desk?.code ?? "" });
    void book(desk);
  }

  const togglePick = (d: string) => setPicked((s) => {
    const n = new Set(s);
    if (n.has(d)) n.delete(d);
    else n.add(d);
    return n;
  });

  const daySummary = summary.get(day);
  const pickable = days.filter((d) => d >= today && d <= lastBookable && !mineByDay.has(d));
  const thisWeekFree = pickable.filter((d) => d < addDays(from, 7));

  const toPick = Math.max(0, (week.data?.policy.office_days_target ?? 3) - mineByDay.size);
  return (
    <div className="page">
      <PageHeader title="Desks" sub={sub}>
        {picked.size === 0 && thisWeekFree.length > 0 && toPick > 0 && (
          <button className="btn" onClick={() => setPicked(new Set(pickable.slice(0, toPick)))} disabled={!week.data}>
            Pick {toPick} day{toPick === 1 ? "" : "s"} for me
          </button>
        )}
        <button className="btn btn-primary" onClick={bookPicked} disabled={busy || picked.size === 0}>
          <IconPlus /> {picked.size ? `Book ${picked.size} day${picked.size === 1 ? "" : "s"}` : "Book days"}
        </button>
      </PageHeader>

      <section className="card">
        <div className="card-head">
          <div>
            <h2>Plan the next two weeks</h2>
            <p>Select a day to see its map. Tick the box on several days, then Book, and each gets a desk near your team.{week.data && ` Up to ${week.data.policy.max_bookings_per_week} days a week, ${maxAhead} days ahead.`}</p>
          </div>
          {picked.size > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setPicked(new Set())}>Clear</button>}
        </div>
        {!week.data ? (
          <div className="week two">{days.map((d) => <div key={d} className="day"><Skel w={30} h={10} /><Skel w={36} h={24} /><Skel w="70%" h={10} /></div>)}</div>
        ) : (
          <div className="week two" role="listbox" aria-label="Days">
            {days.map((d) => {
              const mine = mineByDay.get(d);
              const s = summary.get(d);
              const past = d < today;
              const far = d > lastBookable;
              const isPicked = picked.has(d);
              const full = s ? s.booked >= s.capacity : false;
              return (
                <div key={d} role="option" aria-selected={d === day} tabIndex={0} onClick={() => setDay(d)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setDay(d))}
                  className={`day ${mine ? "mine" : ""} ${past ? "past" : ""} ${d === day ? "selected" : ""} ${d === today ? "today" : ""} ${far ? "far" : ""}`}>
                  <span className="wd">{WEEKDAY_SHORT[weekday(d)]}{d === today ? " · today" : ""}</span>
                  <span className="dn">{Number(d.slice(8))}</span>
                  <span className="what">{mine ? mine.desk?.code : s ? `${s.booked}/${s.capacity}${full ? " full" : ""}` : ""}</span>
                  {s && <span className={`meter ${full ? "warn" : ""}`}><i style={{ width: `${Math.min(100, (s.booked / Math.max(1, s.capacity)) * 100)}%` }} /></span>}
                  {mine ? (
                    <span className={`day-tick ${mine.status === "checked_in" ? "in" : ""}`} aria-label="Booked"><IconCheck /></span>
                  ) : !past && !far ? (
                    <button className={`day-pick ${isPicked ? "on" : ""}`} aria-pressed={isPicked} aria-label={`${isPicked ? "Unpick" : "Pick"} ${fmtDay(d)}`} onClick={(e) => { e.stopPropagation(); togglePick(d); }}>
                      {isPicked ? <IconCheck /> : <IconPlus />}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid-side">
        <section className="card">
          <div className="card-head" style={{ flexWrap: "wrap" }}>
            <div>
              <h2>{fmtDay(day)}{day === today ? " · today" : ""}</h2>
              <p>
                {daySummary ? `${daySummary.booked} of ${daySummary.capacity} bookable desks taken` : "Loading…"}
                {myDay ? ` · you’re at ${myDay.desk?.code}` : day >= today ? " · select a free desk to book it" : ""}
              </p>
            </div>
            <div className="row-wrap">
              {myDay && day === today && myDay.status === "booked" && <button className="btn btn-primary btn-sm" onClick={checkIn} disabled={busy}><IconCheck /> Check in</button>}
              {map.data && map.data.floors.length > 1 && (
                <div className="seg" role="tablist" aria-label="Floor">
                  {map.data.floors.map((f) => (
                    <button key={f.id} className={f.id === floor?.id ? "on" : ""} onClick={() => setFloorId(f.id)} role="tab" aria-selected={f.id === floor?.id}>{f.name}</button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {floor && map.data ? (
            <FloorMap floor={floor} zones={map.data.zones} desks={map.data.desks} rooms={map.data.rooms} bookings={map.data.bookings}
              meId={me.id} myTeam={me.team} weekday={weekday(day)} roomStatus={map.data.room_status} highlight={hl}
              suggestions={showSuggest && !myDay ? team.data?.suggestions.map((s) => s.desk.id) : []}
              onDeskClick={day >= today ? onDesk : undefined} animateKey={floor.id} />
          ) : (
            <div className="map-wrap" style={{ aspectRatio: "5 / 3", display: "grid", placeItems: "center" }}>
              <span className="muted small">{map.error ?? "Drawing the floor…"}</span>
            </div>
          )}
          <div style={{ marginTop: 14 }}><MapLegend /></div>
        </section>

        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h3 className="panel-title"><IconUsers /> Sit with my team</h3>
              <label className="check tiny"><input type="checkbox" checked={showSuggest} onChange={(e) => setShowSuggest(e.target.checked)} /> Show on map</label>
            </div>
            {!team.data ? <SkelList rows={2} /> : team.data.mates.length === 0 ? (
              <p className="small muted">Nobody from {me.team} has booked {fmtDay(day)} yet. Book first and they’ll be offered desks near you.</p>
            ) : (
              <div className="stack">
                <div className="row">
                  <div className="avatars">{team.data.mates.slice(0, 6).map((m) => <Avatar key={m.person.id} name={m.person.name} hue={m.person.hue} />)}</div>
                  <span className="tiny muted">{team.data.mates.length} from {me.team} in</span>
                </div>
                {myDay ? <p className="tiny muted">You’re already at {myDay.desk?.code} that day.</p> : day < today ? null : team.data.suggestions.length === 0 ? (
                  <p className="tiny muted">No free desk on their floor. Try the other floor.</p>
                ) : (
                  <div className="list">
                    {team.data.suggestions.map((s) => (
                      <div key={s.desk.id} className="list-item" onMouseEnter={() => setHl(s.desk.id)} onMouseLeave={() => setHl(null)}>
                        <span className="mono" style={{ fontSize: 13, fontWeight: 500 }}>{s.desk.code}</span>
                        <span className="grow tiny muted truncate">next to {s.near.name.split(" ")[0]} · {(s.distance / 50).toFixed(1)} m</span>
                        <button className="btn btn-sm" disabled={busy} onClick={() => { if (s.desk.floor_id !== floor?.id) setFloorId(s.desk.floor_id); void book(s.desk); }}>Book</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-head"><h3>Who’s in · {floor?.name.split(" · ")[0] ?? ""}</h3><span className="badge plain num">{people.length}</span></div>
            {!map.data ? <SkelList rows={3} /> : people.length === 0 ? <Empty title="Nobody booked">This floor is empty that day.</Empty> : (
              <div className="list" style={{ maxHeight: 260, overflow: "auto" }}>
                {people.map((b) => (
                  <div key={b.id} className="list-item" onMouseEnter={() => setHl(b.desk_id)} onMouseLeave={() => setHl(null)}>
                    <Avatar name={b.person!.name} hue={b.person!.hue} />
                    <div className="grow">
                      <div className="li-title truncate">{b.person!.id === me.id ? "You" : b.person!.name}</div>
                      <div className="li-sub">{b.person!.team}</div>
                    </div>
                    <span className="mono tiny muted">{b.desk.code}</span>
                    {b.status === "checked_in" && <span className="badge badge-ok plain" title="Checked in">In</span>}
                  </div>
                ))}
              </div>
            )}
          </section>

          <Recurring zones={map.data?.zones ?? []} desks={map.data?.desks ?? []} list={recurring.data} myDeskToday={myDay?.desk ?? null} horizon={maxAhead} onChange={refreshAll} />
        </div>
      </div>

      {modal && (
        <div className="scrim" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="desk-modal-title">
            {modal.kind === "mine" ? (
              <>
                <div className="stack-sm">
                  <span className="eyebrow">{fmtDay(day)}</span>
                  <h3 id="desk-modal-title">Desk {modal.desk.code}</h3>
                  <p className="small secondary">{modal.booking.status === "checked_in" ? "You’re checked in here for the day." : day === today ? "Check in when you arrive, or the desk is released at the cutoff." : "It’s yours. On the day, scan the desk’s QR sticker or press Check in."}</p>
                </div>
                <div className="modal-actions">
                  <button className="btn btn-ghost" onClick={() => setModal(null)}>Close</button>
                  {modal.booking.status === "booked" && <button className="btn btn-danger" onClick={() => cancel(modal.booking.id)} disabled={busy}>Cancel booking</button>}
                  {modal.booking.status === "booked" && day === today && <button className="btn btn-primary" onClick={checkIn} disabled={busy}>Check in</button>}
                </div>
              </>
            ) : (
              <>
                <div className="stack-sm">
                  <span className="eyebrow">{fmtDay(day)}</span>
                  <h3 id="desk-modal-title">Move to {modal.desk.code}?</h3>
                  <p className="small secondary">You’re booked at {modal.current}. Moving frees {modal.current} for someone else.</p>
                </div>
                <div className="modal-actions">
                  <button className="btn btn-ghost" onClick={() => setModal(null)}>Keep {modal.current}</button>
                  <button className="btn btn-primary" onClick={() => book(modal.desk, true)} disabled={busy}>Move me</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Recurring({ zones, desks, list, myDeskToday, horizon, onChange }: { zones: Zone[]; desks: Desk[]; list: RecurringBooking[] | null; myDeskToday: Desk | null; horizon: number; onChange: () => void }) {
  const [wds, setWds] = useState<number[]>([2, 4]);
  const bookableZones = zones.filter((z) => desks.some((d) => d.zone_id === z.id && d.active));
  const [target, setTarget] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const deskById = new Map(desks.map((d) => [d.id, d]));
  const zoneById = new Map(zones.map((z) => [z.id, z]));
  const defaultTarget = myDeskToday ? `desk:${myDeskToday.id}` : bookableZones[0] ? `zone:${bookableZones[0].id}` : "";
  const value = target || defaultTarget;

  async function create() {
    const [kind, id] = value.split(":");
    setBusy(true);
    try {
      const r = await api<{ booked: number }>("/api/app/recurring", { method: "POST", json: { weekdays: wds, deskId: kind === "desk" ? id : null, zoneId: kind === "zone" ? id : null } });
      toast(`Repeating every ${[...wds].sort().map((w) => WEEKDAY_SHORT[w]).join(" and ")}. ${r.booked} day${r.booked === 1 ? "" : "s"} booked so far.`);
      onChange();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    try {
      await api(`/api/app/recurring/${id}`, { method: "DELETE" });
      toast("Stopped repeating. Future repeat bookings were cancelled.");
      onChange();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }
  return (
    <section className="card">
      <div className="card-head"><h3 className="panel-title"><IconRepeat /> Repeat every week</h3></div>
      <div className="stack">
        <div className="seg" style={{ width: "100%" }} role="group" aria-label="Weekdays">
          {[1, 2, 3, 4, 5].map((w) => (
            <button key={w} className={wds.includes(w) ? "on" : ""} style={{ flex: 1 }} aria-pressed={wds.includes(w)} onClick={() => setWds((xs) => (xs.includes(w) ? xs.filter((x) => x !== w) : [...xs, w]))}>
              {WEEKDAY_SHORT[w]}
            </button>
          ))}
        </div>
        <select className="select" value={value} onChange={(e) => setTarget(e.target.value)} aria-label="Desk or zone">
          {myDeskToday && <option value={`desk:${myDeskToday.id}`}>Same desk ({myDeskToday.code}), or one nearby</option>}
          {bookableZones.map((z) => <option key={z.id} value={`zone:${z.id}`}>Any desk in {z.name}</option>)}
        </select>
        <button className="btn" disabled={busy || !wds.length || !value} onClick={create}>Set up repeat booking</button>
        {list && list.length > 0 && (
          <div className="list" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            {list.map((r) => (
              <div key={r.id} className="list-item small">
                <span className="grow">
                  <span className="li-title">{r.weekdays.map((w) => WEEKDAY_SHORT[w]).join(", ")}</span>{" "}
                  <span className="muted">· {r.desk_id ? deskById.get(r.desk_id)?.code ?? "desk" : zoneById.get(r.zone_id ?? "")?.name ?? "zone"}</span>
                </span>
                <button className="btn btn-ghost btn-sm btn-danger" onClick={() => remove(r.id)}>Stop</button>
              </div>
            ))}
          </div>
        )}
        <p className="tiny muted">Repeat bookings are made up to {horizon} days ahead and still need a check-in on the day.</p>
      </div>
    </section>
  );
}
