"use client";
import { useEffect, useRef, useState } from "react";

/**
 * The hero: a top-down floor plan of a fictional Bengaluru office.
 * Desks light up as people book Tuesday, a room turns "Busy · Design review",
 * and a visitor's QR pass flips in. Plain SVG + CSS, no screenshot.
 */
type D = { code: string; x: number; y: number; flip?: boolean };
const pod = (prefix: string, start: number, x0: number, y0: number, cols: number): D[] =>
  Array.from({ length: cols * 2 }, (_, i) => ({ code: `${prefix}-${String(start + i).padStart(2, "0")}`, x: x0 + (i % cols) * 78, y: y0 + Math.floor(i / cols) * 54, flip: i >= cols }));

const DESKS: D[] = [...pod("A", 1, 120, 150, 3), ...pod("A", 7, 120, 290, 3), ...pod("A", 13, 452, 150, 4), ...pod("A", 21, 452, 290, 4)];

// Who books Tuesday, in order (fictional people).
const BOOK: [string, string, number][] = [
  ["A-05", "Meera Pillai", 210], ["A-02", "Rohan Kulkarni", 28], ["A-14", "Ishaan Malhotra", 290], ["A-09", "Divya Hegde", 330],
  ["A-15", "Kavya Menon", 160], ["A-04", "Vikram Iyengar", 120], ["A-21", "Zoya Khan", 250], ["A-11", "Sneha Gowda", 60],
  ["A-06", "Kabir Rao", 205], ["A-18", "Siddharth Nair", 10], ["A-16", "Ritika Das", 340], ["A-23", "Farah Siddiqui", 180],
  ["A-08", "Aditya Bhat", 90], ["A-13", "Tanvi Joshi", 270],
];
const ini = (n: string) => n.split(" ").map((p) => p[0]).join("").slice(0, 2);
const STEP_MS = 520;
const ROOM_AT = BOOK.length + 1;
const PASS_AT = BOOK.length + 4;
const LOOP = BOOK.length + 14;

function Qr() {
  // Deterministic pseudo-QR pattern (decorative), with real finder squares.
  const n = 21;
  const cells: [number, number][] = [];
  let s = 7;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    s = (s * 9301 + 49297) % 233280;
    const finder = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
    if (!finder && s / 233280 > 0.52) cells.push([x, y]);
  }
  const F = ({ x, y }: { x: number; y: number }) => (<g><rect x={x} y={y} width="7" height="7" fill="#0b1220" /><rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" /><rect x={x + 2} y={y + 2} width="3" height="3" fill="#0b1220" /></g>);
  return (
    <svg viewBox="-1 -1 23 23" aria-hidden>
      <rect x="-1" y="-1" width="23" height="23" fill="#fff" />
      {cells.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#0b1220" />)}
      <F x={0} y={0} /><F x={14} y={0} /><F x={0} y={14} />
    </svg>
  );
}

export function HeroPlan() {
  const [step, setStep] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setStep(PASS_AT + 2); return; }
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    if (ref.current) io.observe(ref.current);
    const t = setInterval(() => visible && setStep((s) => (s + 1) % LOOP), STEP_MS);
    // Scroll-linked tilt: the plan lies back and flattens as you scroll in.
    const onScroll = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, 1 - (r.top - 80) / (window.innerHeight * 0.7)));
      el.style.setProperty("--p", p.toFixed(3));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { clearInterval(t); io.disconnect(); window.removeEventListener("scroll", onScroll); };
  }, []);

  const booked = new Map(BOOK.slice(0, Math.min(step, BOOK.length)).map(([code, name, hue]) => [code, { name, hue }]));
  const latest = step > 0 && step <= BOOK.length ? BOOK[step - 1] : null;
  const roomBusy = step >= ROOM_AT;
  const pass = step >= PASS_AT;
  const count = booked.size + 4; // 4 permanent desks in the Quiet zone (other floor)

  return (
    <div className="dk-hero-frame" ref={ref}>
      <div className="dk-app-bar">
        <span className="dk-dots" aria-hidden><i /><i /><i /></span>
        <span className="dk-crumb"><b>Desks</b><span>/</span>Tue 22 Dec<span>/</span>3rd floor · Collab</span>
        <span className="dk-bar-right">
          <span className="dk-count"><span className="dk-num">{count}</span><span className="dk-of">/32 booked</span></span>
          <span className="dk-live"><i />LIVE</span>
        </span>
      </div>
      <div className="dk-plan">
        <svg viewBox="0 0 1200 560" role="img" aria-label="Animated floor plan: desks are booked for Tuesday, a meeting room becomes busy, and a visitor pass appears">
          <defs>
            <pattern id="lp-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="rgba(76,155,255,.05)" /></pattern>
            <pattern id="lp-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#0d1628" /><line x1="0" y1="0" x2="0" y2="5" stroke="#22304d" strokeWidth="1.4" /></pattern>
          </defs>
          <rect width="1200" height="560" fill="url(#lp-grid)" />
          {/* dimension line */}
          <g stroke="#3a4b72"><line x1="40" y1="22" x2="1160" y2="22" /><line x1="40" y1="16" x2="40" y2="28" /><line x1="1160" y1="16" x2="1160" y2="28" /></g>
          <rect x="566" y="14" width="68" height="16" fill="#0a1120" />
          <text x="600" y="26" textAnchor="middle" className="lp-dim">22.4 m</text>
          <g stroke="#3a4b72"><line x1="22" y1="40" x2="22" y2="530" /><line x1="16" y1="40" x2="28" y2="40" /><line x1="16" y1="530" x2="28" y2="530" /></g>
          {/* walls */}
          <rect x="40" y="40" width="1120" height="490" fill="none" stroke="#2c3b5d" strokeWidth="2.5" />
          <rect x="45" y="45" width="1110" height="480" fill="none" stroke="#1c2740" />
          <line x1="560" y1="530" x2="660" y2="530" stroke="#0b1220" strokeWidth="6" />
          <path d="M560 530 a50 50 0 0 1 50 -50" fill="none" stroke="#2c3b5d" strokeDasharray="3 4" />
          <text x="610" y="550" textAnchor="middle" className="lp-dim">ENTRANCE · RECEPTION</text>

          {/* zones */}
          <rect x="72" y="88" width="300" height="300" rx="4" fill="rgba(76,155,255,.03)" stroke="rgba(76,155,255,.35)" strokeDasharray="2 5" />
          <text x="88" y="110" className="lp-zone" fill="#6cafff">ENGINEERING POD</text>
          <text x="356" y="378" textAnchor="end" className="lp-dim">6.0 × 6.0 m</text>
          <rect x="404" y="88" width="372" height="300" rx="4" fill="rgba(155,135,245,.03)" stroke="rgba(155,135,245,.35)" strokeDasharray="2 5" />
          <text x="420" y="110" className="lp-zone" fill="#b3a5f7">DESIGN STUDIO</text>
          <text x="420" y="125" className="lp-sub">Design neighbourhood · Tue, Thu</text>
          <rect x="72" y="412" width="460" height="92" rx="4" fill="rgba(233,161,0,.025)" stroke="rgba(233,161,0,.3)" strokeDasharray="2 5" />
          <text x="88" y="434" className="lp-zone" fill="#e9b949">CAFÉ &amp; LOUNGE</text>
          {[140, 230, 320, 410].map((x) => <circle key={x} cx={x} cy={472} r="16" fill="none" stroke="#2c3b5d" />)}

          {/* rooms */}
          <g>
            <rect x="810" y="72" width="322" height="150" rx="3" fill="#0e1729" stroke="#2c3b5d" strokeWidth="1.5" />
            <text x="830" y="104" className="lp-room">Nandi</text>
            <text x="830" y="122" className="lp-dim">8 SEATS · TV · VC KIT</text>
            <circle cx="836" cy="198" r="3.5" fill="#43d398" /><text x="848" y="202" className="lp-state" fill="#7ee2b8">Free until 3:30 pm</text>
          </g>
          <g className={`lp-roomg ${roomBusy ? "busy" : ""}`}>
            <rect x="810" y="244" width="322" height="140" rx="3" className="lp-room-rect" strokeWidth="1.5" />
            <text x="830" y="276" className="lp-room">Kabini</text>
            <text x="830" y="294" className="lp-dim">6 SEATS · TV · WHITEBOARD</text>
            <circle cx="836" cy="360" r="3.5" className="lp-room-dot" />
            <text x="848" y="364" className="lp-state lp-room-txt">{roomBusy ? "Busy · Design review" : "Free until 2:00 pm"}</text>
          </g>
          <g>
            <rect x="810" y="406" width="150" height="98" rx="3" fill="#0e1729" stroke="#2c3b5d" strokeWidth="1.5" />
            <text x="826" y="436" className="lp-room" style={{ fontSize: 15 }}>Tulsi booth</text>
            <text x="826" y="454" className="lp-dim">1 SEAT · VC KIT</text>
          </g>

          {/* desks */}
          {DESKS.map((d, i) => {
            const b = booked.get(d.code);
            const fresh = latest?.[0] === d.code;
            return (
              <g key={d.code} transform={`translate(${d.x} ${d.y})`} className={`lp-desk ${b ? "on" : ""} ${fresh ? "fresh" : ""}`} style={{ animationDelay: `${i * 18}ms` }}>
                <path d={d.flip ? "M-9 17 q9 8 18 0" : "M-9 -17 q9 -8 18 0"} fill="none" stroke="#3b5583" strokeWidth="1.2" />
                {fresh && <rect x="-36" y="-21" width="72" height="42" rx="6" className="lp-ping" />}
                <rect x="-28" y="-13" width="56" height="26" rx="3" className="lp-surface" />
                {b ? (
                  <g className="lp-seat">
                    <circle cx="-15" cy="0" r="8.5" fill={`hsl(${b.hue} 38% 26%)`} stroke={`hsl(${b.hue} 45% 48%)`} />
                    <text x="-15" y="3" textAnchor="middle" className="lp-ini" fill={`hsl(${b.hue} 85% 86%)`}>{ini(b.name)}</text>
                    <text x="9" y="3.5" textAnchor="middle" className="lp-code" fill="#cfe0ff">{d.code}</text>
                  </g>
                ) : (
                  <text x="0" y="3.5" textAnchor="middle" className="lp-code" fill="#6f84ab">{d.code}</text>
                )}
              </g>
            );
          })}
        </svg>

        <div className={`dk-toast ${latest ? "show" : ""}`} aria-live="polite" key={latest?.[0] ?? "none"}>
          {latest && <><span className="dk-toast-av" style={{ ["--h" as string]: latest[2] }}>{ini(latest[1])}</span><span><b>{latest[1]}</b> booked <span className="mono">{latest[0]}</span> for Tuesday</span></>}
        </div>

        <div className={`dk-pass ${pass ? "in" : ""}`} aria-hidden={!pass}>
          <div className="dk-pass-inner">
            <div className="dk-pass-head"><span>VISITOR PASS</span><span>TUE 22 DEC · 4:00 PM</span></div>
            <div className="dk-pass-body">
              <div className="dk-pass-qr"><Qr /></div>
              <div className="dk-pass-who">
                <b>Rahul Menon</b>
                <span>Kaveri AgroTech</span>
                <span className="dk-pass-host">Host · Kabir Rao</span>
                <span className="dk-pass-code">K7QM-2XPD-9AHT</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
