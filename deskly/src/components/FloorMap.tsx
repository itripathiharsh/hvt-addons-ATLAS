"use client";
import { useMemo, useState } from "react";
import type { Desk, Floor, Room, Zone } from "@/lib/types";
import { initials } from "./initials";
import { fmtTime } from "@/lib/time";

export type MapBooking = {
  id: string;
  desk_id: string;
  status: string;
  checked_in_at?: string | null;
  person: { id: string; name: string; team: string; hue: number } | null;
};

export type MapRoom = Omit<Room, "display_token"> & { display_token?: string };

export interface FloorMapProps {
  floor: Floor;
  zones: Zone[];
  desks: Desk[];
  rooms: MapRoom[];
  bookings: MapBooking[];
  meId?: string;
  myTeam?: string;
  weekday?: number;
  suggestions?: string[];
  roomStatus?: Record<string, { busy: boolean; label: string }>;
  onDeskClick?: (desk: Desk, booking?: MapBooking) => void;
  onRoomClick?: (room: MapRoom) => void;
  /** Bump to replay the entrance animation (e.g. on floor change). */
  animateKey?: string;
  /** Desk ids to highlight (e.g. a hovered teammate in a side list). */
  highlight?: string | null;
}

export const DESK_W = 56;
export const DESK_H = 26;
const PX_PER_M = 50;
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type DeskState = "mine" | "taken" | "blocked" | "free";

export function deskStateOf(d: Desk, b: MapBooking | undefined, zone: Zone | undefined, meId?: string, myTeam?: string, wd?: number): DeskState {
  if (b) return b.person?.id === meId ? "mine" : "taken";
  if (d.kind === "assigned" && d.assigned_person_id !== meId) return "blocked";
  if (zone?.reserved_team && wd !== undefined && zone.reserved_days.includes(wd) && zone.reserved_team !== myTeam) return "blocked";
  return "free";
}

/** Shared SVG defs for the blueprint look. */
export function BlueprintDefs() {
  return (
    <defs>
      <pattern id="bp-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="5" height="5" fill="#0d1628" />
        <line x1="0" y1="0" x2="0" y2="5" stroke="#22304d" strokeWidth="1.4" />
      </pattern>
      <pattern id="bp-grid" width="50" height="50" patternUnits="userSpaceOnUse">
        <path d="M50 0H0V50" fill="none" stroke="rgba(76,155,255,.045)" strokeWidth="1" />
      </pattern>
    </defs>
  );
}

/** Wall outline with measurement-style dimension lines. */
export function Walls({ w, h }: { w: number; h: number }) {
  const m = (px: number) => `${(px / PX_PER_M).toFixed(1)} m`;
  return (
    <g aria-hidden>
      <rect width={w} height={h} fill="url(#bp-grid)" />
      <rect x="20" y="28" width={w - 40} height={h - 48} fill="none" stroke="#2c3b5d" strokeWidth="2" />
      <rect x="24" y="32" width={w - 48} height={h - 56} fill="none" stroke="#1c2740" strokeWidth="1" />
      {/* entrance gap */}
      <line x1={w / 2 - 50} y1={h - 20} x2={w / 2 + 50} y2={h - 20} stroke="#0a1120" strokeWidth="5" />
      <path d={`M${w / 2 - 50} ${h - 20} a50 50 0 0 1 50 -50`} fill="none" stroke="#2c3b5d" strokeWidth="1" strokeDasharray="3 4" />
      <text x={w / 2} y={h - 6} textAnchor="middle" className="bp-dim">ENTRANCE · RECEPTION</text>
      {/* dimension lines */}
      <g stroke="#3a4b72" strokeWidth="1">
        <line x1="20" y1="12" x2={w - 20} y2="12" />
        <line x1="20" y1="7" x2="20" y2="17" />
        <line x1={w - 20} y1="7" x2={w - 20} y2="17" />
      </g>
      <rect x={w / 2 - 34} y="4" width="68" height="16" fill="#0a1120" />
      <text x={w / 2} y="16" textAnchor="middle" className="bp-dim">{m(w - 40)}</text>
    </g>
  );
}

export function FloorMap(p: FloorMapProps) {
  const [hover, setHover] = useState<string | null>(null);
  const byDesk = useMemo(() => new Map(p.bookings.map((b) => [b.desk_id, b])), [p.bookings]);
  const zoneById = useMemo(() => new Map(p.zones.map((z) => [z.id, z])), [p.zones]);
  const suggest = new Set(p.suggestions ?? []);
  const desks = p.desks.filter((d) => d.active && d.floor_id === p.floor.id);
  const rooms = p.rooms.filter((r) => r.active && r.floor_id === p.floor.id);
  const zones = p.zones.filter((z) => z.floor_id === p.floor.id);
  const hoverDesk = desks.find((d) => d.id === hover);
  const hoverBooking = hoverDesk ? byDesk.get(hoverDesk.id) : undefined;
  const stateOf = (d: Desk) => deskStateOf(d, byDesk.get(d.id), d.zone_id ? zoneById.get(d.zone_id) : undefined, p.meId, p.myTeam, p.weekday);

  return (
    <div className="map-wrap">
      <div className="map-scroll">
        <svg viewBox={`0 0 ${p.floor.width} ${p.floor.height}`} role="img" aria-label={`Floor map of ${p.floor.name}`} key={p.animateKey}>
          <BlueprintDefs />
          {p.floor.plan_image && <image href={p.floor.plan_image} x="0" y="0" width={p.floor.width} height={p.floor.height} opacity="0.3" preserveAspectRatio="xMidYMid meet" />}
          <Walls w={p.floor.width} h={p.floor.height} />

          {zones.map((z) => (
            <g key={z.id}>
              <rect x={z.x} y={z.y} width={z.w} height={z.h} rx="4" fill={z.color} fillOpacity="0.035" stroke={z.color} strokeOpacity="0.4" strokeDasharray="2 5" strokeWidth="1" />
              <text x={z.x + 14} y={z.y + 22} className="bp-zone" fill={z.color}>{z.name.toUpperCase()}</text>
              {z.reserved_team && (
                <text x={z.x + 14} y={z.y + 38} className="bp-zone-sub">
                  {z.reserved_team} neighbourhood · {z.reserved_days.map((d) => WD[d]).join(", ")}
                </text>
              )}
              <text x={z.x + z.w - 12} y={z.y + z.h - 10} textAnchor="end" className="bp-dim">{(z.w / PX_PER_M).toFixed(1)} × {(z.h / PX_PER_M).toFixed(1)} m</text>
            </g>
          ))}

          {rooms.map((r) => {
            const st = p.roomStatus?.[r.id];
            const busy = !!st?.busy;
            const max = Math.max(8, Math.floor((r.w - 40) / 7));
            const label = st ? (st.label.length > max ? st.label.slice(0, max - 1) + "…" : st.label) : "";
            return (
              <g key={r.id} onClick={() => p.onRoomClick?.(r)} style={{ cursor: p.onRoomClick ? "pointer" : "default" }} className="bp-room">
                <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="3" className="room-shape"
                  fill={busy ? "rgba(241,122,116,.07)" : "#0e1729"} stroke={busy ? "rgba(241,122,116,.5)" : "#2c3b5d"} strokeWidth="1.5" />
                {/* door */}
                <line x1={r.x} y1={r.y + r.h - 46} x2={r.x} y2={r.y + r.h - 16} stroke="#0a1120" strokeWidth="4" />
                <path d={`M${r.x} ${r.y + r.h - 16} a30 30 0 0 1 30 -30`} fill="none" stroke="#2c3b5d" strokeWidth="1" strokeDasharray="2 3" />
                <text x={r.x + 16} y={r.y + 30} className="bp-room-name">{r.name}</text>
                <text x={r.x + 16} y={r.y + 48} className="bp-dim">{r.capacity} {r.capacity === 1 ? "SEAT" : "SEATS"}{r.amenities.length && r.w > 200 ? ` · ${r.amenities.join(" · ").toUpperCase()}` : ""}</text>
                {st && (
                  <g>
                    <circle cx={r.x + 21} cy={r.y + r.h - 22} r="3.5" fill={busy ? "#f17a74" : "#43d398"} />
                    <text x={r.x + 32} y={r.y + r.h - 18} className="bp-room-state" fill={busy ? "#f5a19c" : "#7ee2b8"}>{label}</text>
                  </g>
                )}
              </g>
            );
          })}

          {desks.map((d, i) => {
            const state = stateOf(d);
            const b = byDesk.get(d.id);
            const clickable = !!p.onDeskClick && (state === "free" || state === "mine");
            const hl = p.highlight === d.id || hover === d.id;
            const fill = state === "mine" ? "rgba(76,155,255,.2)" : state === "taken" ? "#16233d" : state === "blocked" ? "url(#bp-hatch)" : "#0e1729";
            const stroke = state === "mine" ? "#4c9bff" : state === "taken" ? "#2f3e62" : state === "blocked" ? "#1f2b45" : "#3b5583";
            const flip = d.rotation === 180;
            return (
              <g key={d.id} transform={`translate(${d.x} ${d.y})`}>
                <g className={`desk ${state} ${clickable ? "clickable" : ""} ${hl ? "hovered" : ""}`}
                  onMouseEnter={() => setHover(d.id)} onMouseLeave={() => setHover((h) => (h === d.id ? null : h))}
                  onFocus={() => setHover(d.id)} onBlur={() => setHover((h) => (h === d.id ? null : h))}
                  onClick={() => clickable && p.onDeskClick?.(d, b)}
                  role={clickable ? "button" : undefined}
                  aria-label={`Desk ${d.code}${b?.person ? `, ${b.person.id === p.meId ? "you" : b.person.name}` : state === "free" ? ", free" : ", not bookable"}`}
                  tabIndex={clickable ? 0 : undefined}
                  onKeyDown={(e) => { if (clickable && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); p.onDeskClick?.(d, b); } }}>
                  <g className="desk-in" style={{ animationDelay: `${Math.min(i * 12, 500)}ms` }}>
                    <g className="lift">
                      {suggest.has(d.id) && (
                        <rect x={-DESK_W / 2 - 8} y={-DESK_H / 2 - 8} width={DESK_W + 16} height={DESK_H + 16} rx="6" fill="rgba(76,155,255,.06)" stroke="#4c9bff" strokeWidth="1.2" strokeDasharray="4 4" className="suggest-ring" />
                      )}
                      {/* chair */}
                      <path d={flip ? `M-9 ${DESK_H / 2 + 4} q9 8 18 0` : `M-9 ${-DESK_H / 2 - 4} q9 -8 18 0`} fill="none" stroke={state === "blocked" ? "#1f2b45" : "#3b5583"} strokeWidth="1.2" />
                      <rect className="surface" x={-DESK_W / 2} y={-DESK_H / 2} width={DESK_W} height={DESK_H} rx="3" fill={fill} stroke={stroke} strokeWidth={hl ? 1.8 : 1.2} />
                      {!b && <text x="0" y="3.5" textAnchor="middle" className="bp-code" fill={state === "blocked" ? "#3a4867" : "#7f93b8"}>{d.code}</text>}
                      {b?.person && (
                        <g key={b.id} className="seat-pop">
                          <circle cx="-15" cy="0" r="8.5" fill={`hsl(${b.person.hue} 38% 26%)`} stroke={state === "mine" ? "#4c9bff" : `hsl(${b.person.hue} 45% 45%)`} strokeWidth="1" />
                          <text x="-15" y="3" textAnchor="middle" className="bp-ini" fill={`hsl(${b.person.hue} 85% 86%)`}>{initials(b.person.name)}</text>
                          <text x="9" y="3.5" textAnchor="middle" className="bp-code" fill={state === "mine" ? "#cfe4ff" : "#9fb0cf"}>{d.code}</text>
                          {b.status === "checked_in" && <circle cx="-8.5" cy="-7" r="3" fill="#43d398" stroke="#0e1729" strokeWidth="1.2" />}
                        </g>
                      )}
                    </g>
                  </g>
                </g>
              </g>
            );
          })}
        </svg>
      </div>
      {hoverDesk && (
        <DeskCard desk={hoverDesk} booking={hoverBooking} state={stateOf(hoverDesk)} meId={p.meId} clickable={!!p.onDeskClick}
          zone={hoverDesk.zone_id ? zoneById.get(hoverDesk.zone_id) : undefined}
          left={(hoverDesk.x / p.floor.width) * 100} top={(hoverDesk.y / p.floor.height) * 100} />
      )}
    </div>
  );
}

function DeskCard({ desk, booking, state, meId, zone, left, top, clickable }: { desk: Desk; booking?: MapBooking; state: DeskState; meId?: string; zone?: Zone; left: number; top: number; clickable: boolean }) {
  const below = top < 26;
  const person = booking?.person;
  return (
    <div className={`map-card ${below ? "below" : ""}`} style={{ left: `${Math.min(88, Math.max(12, left))}%`, top: `${top}%` }} role="tooltip">
      <div className="row between">
        <span className="map-card-code">{desk.code}{zone ? ` · ${zone.name}` : ""}</span>
        {state === "free" && <span className="badge badge-ok">Free</span>}
        {state === "blocked" && <span className="badge plain">Not bookable</span>}
        {booking?.status === "checked_in" && <span className="badge badge-ok">In</span>}
        {booking?.status === "booked" && <span className="badge badge-sky">Booked</span>}
      </div>
      {person ? (
        <div className="row">
          <span className="avatar avatar-lg" style={{ ["--h" as string]: person.hue }}>{initials(person.name)}</span>
          <div className="grow">
            <div style={{ fontWeight: 500 }}>{person.id === meId ? `You (${person.name})` : person.name}</div>
            <div className="tiny muted">{person.team}{booking?.checked_in_at ? ` · in since ${fmtTime(booking.checked_in_at)}` : booking?.status === "booked" ? " · not checked in yet" : ""}</div>
          </div>
        </div>
      ) : (
        <div className="tiny secondary">
          {state === "blocked"
            ? desk.kind === "assigned" ? "Permanent desk for one person." : `Reserved for ${zone?.reserved_team} today.`
            : desk.amenities.length ? desk.amenities.map((a) => a[0].toUpperCase() + a.slice(1)).join(" · ") : "Standard desk"}
        </div>
      )}
      {clickable && state === "free" && <div className="micro accent mono" style={{ letterSpacing: ".06em" }}>CLICK TO BOOK</div>}
    </div>
  );
}

export function MapLegend() {
  return (
    <div className="map-legend">
      <span><i style={{ background: "#0e1729", border: "1px solid #3b5583" }} />Free</span>
      <span><i style={{ background: "#16233d", border: "1px solid #2f3e62" }} />Booked</span>
      <span><i style={{ background: "rgba(76,155,255,.2)", border: "1px solid #4c9bff" }} />Yours</span>
      <span><i style={{ background: "#43d398", borderRadius: 9, width: 8, height: 8 }} />Checked in</span>
      <span><i style={{ background: "repeating-linear-gradient(45deg,#0d1628 0 2px,#22304d 2px 4px)", border: "1px solid #1f2b45" }} />Not bookable</span>
      <span><i style={{ border: "1px dashed #4c9bff", background: "transparent" }} />Near your team</span>
    </div>
  );
}
