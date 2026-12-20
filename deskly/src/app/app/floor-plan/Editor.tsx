"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, toast, useFetch } from "@/components/client";
import { PageHeader } from "@/components/PageHeader";
import { BlueprintDefs, DESK_H, DESK_W, Walls, type MapRoom } from "@/components/FloorMap";
import { IconPlus, IconRotate, IconTrash } from "@/components/Icons";
import type { Desk, Floor, Zone } from "@/lib/types";

type Data = { floors: Floor[]; zones: Zone[]; desks: Desk[]; rooms: MapRoom[] };
type Layout = { floor: Floor; zones: Zone[]; desks: Desk[]; rooms: MapRoom[] };
type Sel = { kind: "desk" | "room"; id: string } | null;

const SNAP = 4;
const snap = (n: number) => Math.round(n / SNAP) * SNAP;
const AMENITIES = ["monitor", "standing desk", "near window"];

export function FloorEditor() {
  const d = useFetch<Data>("/api/app/floors");
  const [floorId, setFloorId] = useState<string | null>(null);
  const [layouts, setLayouts] = useState<Record<string, Layout>>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [sel, setSel] = useState<Sel>(null);
  const [busy, setBusy] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<null | { kind: "desk" | "room"; id: string; dx: number; dy: number; moved: boolean }>(null);

  useEffect(() => {
    if (!d.data) return;
    const next: Record<string, Layout> = {};
    for (const f of d.data.floors) {
      next[f.id] = layouts[f.id] && dirty.has(f.id) ? layouts[f.id] : {
        floor: f,
        zones: d.data.zones.filter((z) => z.floor_id === f.id),
        desks: d.data.desks.filter((x) => x.floor_id === f.id),
        rooms: d.data.rooms.filter((r) => r.floor_id === f.id),
      };
    }
    setLayouts(next);
    setFloorId((id) => id && next[id] ? id : d.data!.floors[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.data]);

  const L = floorId ? layouts[floorId] : undefined;
  const update = (fn: (l: Layout) => Layout) => {
    if (!floorId || !L) return;
    setLayouts((x) => ({ ...x, [floorId]: fn(x[floorId]) }));
    setDirty((s) => new Set(s).add(floorId));
  };
  const selDesk = sel?.kind === "desk" ? L?.desks.find((x) => x.id === sel.id) : undefined;
  const selRoom = sel?.kind === "room" ? L?.rooms.find((x) => x.id === sel.id) : undefined;

  function pt(e: React.PointerEvent) {
    const svg = svgRef.current!;
    const p = svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const m = svg.getScreenCTM();
    return m ? p.matrixTransform(m.inverse()) : { x: 0, y: 0 };
  }
  function startDrag(e: React.PointerEvent, kind: "desk" | "room", id: string, x: number, y: number) {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p = pt(e);
    drag.current = { kind, id, dx: p.x - x, dy: p.y - y, moved: false };
    setSel({ kind, id });
  }
  function onMove(e: React.PointerEvent) {
    const g = drag.current;
    if (!g || !L) return;
    const p = pt(e);
    const x = snap(Math.max(30, Math.min(L.floor.width - 30, p.x - g.dx)));
    const y = snap(Math.max(30, Math.min(L.floor.height - 30, p.y - g.dy)));
    g.moved = true;
    update((l) => g.kind === "desk"
      ? { ...l, desks: l.desks.map((x2) => (x2.id === g.id ? { ...x2, x, y } : x2)) }
      : { ...l, rooms: l.rooms.map((r) => (r.id === g.id ? { ...r, x, y } : r)) });
  }
  const endDrag = () => { drag.current = null; };

  function nudge(e: React.KeyboardEvent) {
    if (!sel || !L) return;
    const step = e.shiftKey ? 20 : SNAP;
    const k: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (e.key === "Delete" || e.key === "Backspace") { if (sel.kind === "desk") removeDesk(); return; }
    const v = k[e.key];
    if (!v) return;
    e.preventDefault();
    update((l) => sel.kind === "desk"
      ? { ...l, desks: l.desks.map((x) => (x.id === sel.id ? { ...x, x: x.x + v[0], y: x.y + v[1] } : x)) }
      : { ...l, rooms: l.rooms.map((r) => (r.id === sel.id ? { ...r, x: r.x + v[0], y: r.y + v[1] } : r)) });
  }

  function addDesk() {
    if (!L) return;
    const prefix = L.desks[0]?.code.split("-")[0] ?? "D";
    const used = new Set(Object.values(layouts).flatMap((l) => l.desks.map((x) => x.code)));
    let n = 1;
    while (used.has(`${prefix}-${String(n).padStart(2, "0")}`)) n++;
    const desk: Desk = { id: `new_${Math.random().toString(36).slice(2, 9)}`, floor_id: L.floor.id, zone_id: L.zones[0]?.id ?? null, code: `${prefix}-${String(n).padStart(2, "0")}`, x: snap(L.floor.width / 2), y: snap(L.floor.height / 2), rotation: 0, amenities: ["monitor"], kind: "hot", assigned_person_id: null, active: true };
    update((l) => ({ ...l, desks: [...l.desks, desk] }));
    setSel({ kind: "desk", id: desk.id });
  }
  function removeDesk() {
    if (!selDesk) return;
    update((l) => ({ ...l, desks: l.desks.filter((x) => x.id !== selDesk.id) }));
    setSel(null);
  }
  const patchDesk = (p: Partial<Desk>) => selDesk && update((l) => ({ ...l, desks: l.desks.map((x) => (x.id === selDesk.id ? { ...x, ...p } : x)) }));
  const patchRoom = (p: Partial<MapRoom>) => selRoom && update((l) => ({ ...l, rooms: l.rooms.map((x) => (x.id === selRoom.id ? { ...x, ...p } : x)) }));

  async function save() {
    if (!L || !floorId) return;
    setBusy(true);
    try {
      await api(`/api/app/floors/${floorId}`, {
        method: "PUT",
        json: { name: L.floor.name, width: L.floor.width, height: L.floor.height, plan_image: L.floor.plan_image, zones: L.zones, desks: L.desks.map((x) => (x.id.startsWith("new_") ? { ...x, id: "" } : x)), rooms: L.rooms },
      });
      toast(`${L.floor.name} saved: ${L.desks.length} desks, ${L.rooms.length} rooms. The live map shows it now.`);
      setDirty((s) => { const n = new Set(s); n.delete(floorId); return n; });
      setSel(null);
      d.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }
  function discard() {
    if (!floorId) return;
    setDirty((s) => { const n = new Set(s); n.delete(floorId); return n; });
    setLayouts((x) => { const n = { ...x }; delete n[floorId]; return n; });
    d.reload();
    setSel(null);
  }
  async function addFloor() {
    const name = window.prompt("Name the new floor", `Floor ${(d.data?.floors.length ?? 0) + 1}`);
    if (!name) return;
    try {
      await api("/api/app/floors", { method: "POST", json: { name } });
      toast(`${name} added. Place desks on it, then save.`);
      d.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }
  function onImage(file: File | undefined) {
    if (!file || !L) return;
    if (file.size > 2_000_000) return toast("Keep the floor image under 2 MB.", "error");
    const r = new FileReader();
    r.onload = () => update((l) => ({ ...l, floor: { ...l.floor, plan_image: String(r.result) } }));
    r.readAsDataURL(file);
  }

  const zoneById = useMemo(() => new Map((L?.zones ?? []).map((z) => [z.id, z])), [L]);
  const isDirty = !!floorId && dirty.has(floorId);

  return (
    <div className="page">
      <PageHeader title="Floor plan" sub="Drag desks and rooms into place. Arrow keys nudge the selection (Shift for bigger steps). Changes go live on the map when you save.">
        {isDirty && <button className="btn btn-ghost" onClick={discard}>Discard</button>}
        <button className="btn btn-primary" onClick={save} disabled={!isDirty || busy}>{busy ? "Saving…" : isDirty ? "Save floor" : "Saved"}</button>
      </PageHeader>

      <div className="row-wrap between">
        <div className="seg" role="tablist">
          {d.data?.floors.map((f) => <button key={f.id} role="tab" aria-selected={f.id === floorId} className={f.id === floorId ? "on" : ""} onClick={() => { setFloorId(f.id); setSel(null); }}>{f.name}{dirty.has(f.id) ? " ·" : ""}</button>)}
        </div>
        <div className="toolbar">
          <button className="btn btn-sm" onClick={addDesk} disabled={!L}><IconPlus /> Add desk</button>
          <label className="btn btn-sm" style={{ cursor: "pointer" }}>Background image<input type="file" accept="image/*" hidden onChange={(e) => onImage(e.target.files?.[0])} /></label>
          {L?.floor.plan_image && <button className="btn btn-sm btn-ghost" onClick={() => update((l) => ({ ...l, floor: { ...l.floor, plan_image: null } }))}>Remove image</button>}
          <button className="btn btn-sm btn-ghost" onClick={addFloor}><IconPlus /> Floor</button>
        </div>
      </div>

      <div className="editor">
        <div className="map-wrap" tabIndex={0} onKeyDown={nudge} aria-label="Floor plan canvas" style={{ outline: "none" }}>
          {!L ? <div style={{ aspectRatio: "5 / 3", display: "grid", placeItems: "center" }} className="muted small">{d.error ?? "Loading the floor…"}</div> : (
            <div className="map-scroll">
              <svg ref={svgRef} viewBox={`0 0 ${L.floor.width} ${L.floor.height}`} onPointerMove={onMove} onPointerUp={endDrag} onPointerLeave={endDrag} onPointerDown={() => setSel(null)} style={{ touchAction: "none" }}>
                <BlueprintDefs />
                {L.floor.plan_image && <image href={L.floor.plan_image} width={L.floor.width} height={L.floor.height} opacity="0.35" preserveAspectRatio="xMidYMid meet" />}
                <Walls w={L.floor.width} h={L.floor.height} />
                {L.zones.map((z) => (
                  <g key={z.id} pointerEvents="none">
                    <rect x={z.x} y={z.y} width={z.w} height={z.h} rx="4" fill={z.color} fillOpacity="0.035" stroke={z.color} strokeOpacity="0.4" strokeDasharray="2 5" />
                    <text x={z.x + 14} y={z.y + 22} className="bp-zone" fill={z.color}>{z.name.toUpperCase()}</text>
                  </g>
                ))}
                {L.rooms.map((r) => (
                  <g key={r.id} className="ed-room" onPointerDown={(e) => startDrag(e, "room", r.id, r.x, r.y)}>
                    <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="3" fill="#0e1729" stroke={sel?.id === r.id ? "#4c9bff" : "#2c3b5d"} strokeWidth={sel?.id === r.id ? 2 : 1.5} />
                    <text x={r.x + 16} y={r.y + 30} className="bp-room-name">{r.name}</text>
                    <text x={r.x + 16} y={r.y + 48} className="bp-dim">{r.capacity} SEATS · {Math.round(r.x)}, {Math.round(r.y)}</text>
                  </g>
                ))}
                {L.desks.map((x) => (
                  <g key={x.id} transform={`translate(${x.x} ${x.y})`} className={`desk ed-desk ${sel?.id === x.id ? "sel" : ""}`} onPointerDown={(e) => startDrag(e, "desk", x.id, x.x, x.y)}>
                    <path d={x.rotation === 180 ? `M-9 ${DESK_H / 2 + 4} q9 8 18 0` : `M-9 ${-DESK_H / 2 - 4} q9 -8 18 0`} fill="none" stroke="#3b5583" strokeWidth="1.2" />
                    <rect className="surface" x={-DESK_W / 2} y={-DESK_H / 2} width={DESK_W} height={DESK_H} rx="3" fill={x.kind === "assigned" ? "url(#bp-hatch)" : "#0e1729"} stroke={sel?.id === x.id ? "#4c9bff" : "#3b5583"} strokeWidth={sel?.id === x.id ? 2 : 1.2} />
                    <text y="3.5" textAnchor="middle" className="bp-code" fill="#9fb0cf">{x.code}</text>
                  </g>
                ))}
              </svg>
            </div>
          )}
        </div>

        <aside className="card stack">
          {selDesk ? (
            <>
              <div className="row between"><span className="eyebrow">Desk</span><span className="mono micro muted">X {selDesk.x} · Y {selDesk.y}</span></div>
              <label className="field"><span>Code</span><input className="input mono" value={selDesk.code} onChange={(e) => patchDesk({ code: e.target.value.toUpperCase().slice(0, 12) })} /></label>
              <label className="field"><span>Zone</span>
                <select className="select" value={selDesk.zone_id ?? ""} onChange={(e) => patchDesk({ zone_id: e.target.value || null })}>
                  <option value="">No zone</option>
                  {L?.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                </select>
              </label>
              <label className="field"><span>Type</span>
                <div className="seg" style={{ width: "100%" }}>
                  <button className={selDesk.kind === "hot" ? "on" : ""} style={{ flex: 1 }} onClick={() => patchDesk({ kind: "hot", assigned_person_id: null })}>Hot desk</button>
                  <button className={selDesk.kind === "assigned" ? "on" : ""} style={{ flex: 1 }} onClick={() => patchDesk({ kind: "assigned" })}>Permanent</button>
                </div>
              </label>
              <div className="field"><span>Amenities</span>
                {AMENITIES.map((a) => (
                  <label key={a} className="check"><input type="checkbox" checked={selDesk.amenities.includes(a)} onChange={(e) => patchDesk({ amenities: e.target.checked ? [...selDesk.amenities, a] : selDesk.amenities.filter((x) => x !== a) })} /> {a[0].toUpperCase() + a.slice(1)}</label>
                ))}
              </div>
              <div className="row">
                <button className="btn btn-sm grow" onClick={() => patchDesk({ rotation: selDesk.rotation === 180 ? 0 : 180 })}><IconRotate /> Flip chair</button>
                <button className="btn btn-sm btn-danger grow" onClick={removeDesk}><IconTrash /> Remove</button>
              </div>
              <p className="micro muted">Removing a desk cancels its future bookings when you save. Past bookings stay in the history.</p>
            </>
          ) : selRoom ? (
            <>
              <div className="row between"><span className="eyebrow">Room</span><span className="mono micro muted">X {selRoom.x} · Y {selRoom.y}</span></div>
              <label className="field"><span>Name</span><input className="input" value={selRoom.name} onChange={(e) => patchRoom({ name: e.target.value.slice(0, 40) })} /></label>
              <label className="field"><span>Seats</span><input className="input mono" type="number" min={1} max={60} value={selRoom.capacity} onChange={(e) => patchRoom({ capacity: Math.max(1, Number(e.target.value) || 1) })} /></label>
              <div className="grid-2" style={{ gridTemplateColumns: "1fr 1fr" }}>
                <label className="field"><span>Width</span><input className="input mono" type="number" min={80} max={600} value={selRoom.w} onChange={(e) => patchRoom({ w: Math.max(80, Number(e.target.value) || 80) })} /></label>
                <label className="field"><span>Depth</span><input className="input mono" type="number" min={80} max={600} value={selRoom.h} onChange={(e) => patchRoom({ h: Math.max(80, Number(e.target.value) || 80) })} /></label>
              </div>
            </>
          ) : (
            <>
              <span className="eyebrow">{L?.floor.name ?? "Floor"}</span>
              <div className="kv">
                <div><span className="eyebrow">Desks</span><b className="mono">{L?.desks.length ?? 0}</b></div>
                <div><span className="eyebrow">Rooms</span><b className="mono">{L?.rooms.length ?? 0}</b></div>
              </div>
              <p className="small muted">Select a desk or a room to edit it. Drag to move; positions snap to a {SNAP}px grid.</p>
              {L && L.zones.length > 0 && (
                <div className="list">
                  {L.zones.map((z) => (
                    <div key={z.id} className="list-item small">
                      <span style={{ width: 8, height: 8, borderRadius: 2, background: z.color, flex: "none" }} />
                      <span className="grow truncate">{z.name}</span>
                      <span className="mono micro muted">{L.desks.filter((x) => zoneById.get(x.zone_id ?? "")?.id === z.id).length}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
