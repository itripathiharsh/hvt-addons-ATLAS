"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

/**
 * The hero: anonymous answers arrive as dots, then gather into a department heatmap.
 * Finance & People only has 3 answers, so its column stays blurred and hidden.
 * Fictional company and numbers (the same shape as the demo data).
 */

type Dept = { name: string; short: string; n: number; values: (number | null)[]; hidden?: boolean };
const ROWS = ["eNPS", "Workload", "Manager", "Growth", "Wellbeing"];
const DEPTS: Dept[] = [
  { name: "Engineering", short: "Eng", n: 12, values: [8, 48, 71, 66, 44] },
  { name: "Sales", short: "Sales", n: 9, values: [31, 72, 74, 69, 63] },
  { name: "Operations", short: "Ops", n: 7, values: [14, 58, 66, 52, 57] },
  { name: "Finance & People", short: "F&P", n: 3, values: [null, null, null, null, null], hidden: true },
];
const TOTAL = DEPTS.reduce((s, d) => s + d.n, 0);

// Layout, in % of the canvas: a label column then four department columns.
const LABEL_W = 19;
const COL_W = (100 - LABEL_W) / DEPTS.length;
const colLeft = (i: number) => LABEL_W + i * COL_W;

function rand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DOTS = (() => {
  const r = rand(7);
  const out: { dept: number; k: number; sx: number; sy: number; fx: number; fy: number; delay: number }[] = [];
  DEPTS.forEach((d, di) => {
    for (let k = 0; k < d.n; k++) {
      out.push({ dept: di, k, sx: 6 + r() * 88, sy: 10 + r() * 80, fx: 6 + r() * 88, fy: 14 + r() * 72, delay: r() });
    }
  });
  return out.sort((a, b) => a.delay - b.delay);
})();

function cellTint(v: number) {
  if (v < 50) return `color-mix(in oklab, #d9466f ${Math.min(34, Math.round(12 + (50 - v) * 1.1))}%, #fff)`;
  if (v < 65) return `color-mix(in oklab, #8a8592 ${Math.round(6 + (65 - v) * 0.3)}%, #fff)`;
  return `color-mix(in oklab, #2f7a6a ${Math.min(34, Math.round(9 + (v - 65) * 1.2))}%, #fff)`;
}
const enpsTint = (v: number) => cellTint(50 + v / 2);
const fmt = (v: number, enps: boolean) => (enps ? (v > 0 ? `+${v}` : `${v}`) : `${v}`);

export function HeroGather() {
  const [stage, setStage] = useState(0);
  const [count, setCount] = useState(0);
  const [run, setRun] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setStage(3);
      setCount(TOTAL);
      return;
    }
    const timers: number[] = [];
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      setStage(0);
      setCount(0);
      timers.push(window.setTimeout(() => setStage(1), 120));
      // Answers tick in while the dots arrive.
      const t0 = performance.now();
      const tick = () => {
        const p = Math.min(1, (performance.now() - t0) / 1500);
        setCount(Math.round(TOTAL * (1 - Math.pow(1 - p, 3))));
        if (p < 1) timers.push(window.requestAnimationFrame(tick) as unknown as number);
      };
      tick();
      timers.push(window.setTimeout(() => setStage(2), 2000));
      timers.push(window.setTimeout(() => setStage(3), 3100));
    };
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && start(), { threshold: 0.35 });
    io.observe(el);
    return () => {
      io.disconnect();
      timers.forEach((t) => {
        clearTimeout(t);
        cancelAnimationFrame(t);
      });
    };
  }, [run]);

  const headTop = 2; // % from top where the column heads sit
  return (
    <div className="hg" data-stage={stage} ref={ref} aria-label="Answers arrive without names and gather into a department heatmap. Finance and People has fewer than 5 responses, so it stays hidden.">
      <div className="hg-bar">
        <div className="row" style={{ gap: 10 }}>
          <span className="hg-live" aria-hidden />
          <span><b>December pulse</b> <span className="muted hide-xs">· Neemtree Labs</span></span>
        </div>
        <span className="muted tabular">{count} of 40 answered</span>
      </div>

      <div className="hg-canvas">
        {/* Column headers */}
        {DEPTS.map((d, i) => (
          <div key={d.name} className="hg-col-head" style={{ left: `${colLeft(i)}%`, width: `${COL_W}%` }}>
            <span className="hg-col-name"><span className="hide-xs">{d.name}</span><span className="show-xs">{d.short}</span></span>
            <span className="hg-col-n tabular">{d.hidden ? "3 · under 5" : `${d.n} answers`}</span>
          </div>
        ))}

        {/* Row labels */}
        {ROWS.map((r, ri) => (
          <div key={r} className="hg-row-label" style={{ top: `${26 + ri * 14}%` }}>{r}</div>
        ))}

        {/* Cells */}
        {DEPTS.map((d, ci) =>
          d.hidden ? (
            <div key={d.name} className="hg-hidden" style={{ left: `calc(${colLeft(ci)}% + 3px)`, width: `calc(${COL_W}% - 6px)` }}>
              <div className="hg-hidden-blur" aria-hidden>
                {[52, 61, 47, 66, 58].map((n, k) => (
                  <span key={k}>{n}</span>
                ))}
              </div>
              <div className="hg-hidden-label">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>
                <span>Fewer than 5 responses — hidden</span>
              </div>
            </div>
          ) : (
            d.values.map((v, ri) => (
              <div
                key={`${d.name}-${ri}`}
                className="hg-cell"
                style={{
                  left: `calc(${colLeft(ci)}% + 3px)`,
                  width: `calc(${COL_W}% - 6px)`,
                  top: `${26 + ri * 14}%`,
                  background: v === null ? undefined : ri === 0 ? enpsTint(v) : cellTint(v),
                  transitionDelay: `${(ci * 5 + ri) * 45}ms`,
                }}
              >
                {v !== null && fmt(v, ri === 0)}
              </div>
            ))
          ),
        )}

        {/* Dots: scattered answers → each department's strip */}
        {DOTS.map((dot, i) => {
          const perRow = 6;
          const gx = `calc(${colLeft(dot.dept)}% + ${6 + (dot.k % perRow) * 9}px)`;
          const gy = `calc(${headTop}% + ${Math.floor(dot.k / perRow) * 9 + 42}px)`;
          const style: CSSProperties =
            stage === 0
              ? { left: `${dot.sx}%`, top: `${dot.sy + 8}%`, opacity: 0, transform: "scale(0.4)" }
              : stage === 1
                ? { left: `${dot.fx}%`, top: `${dot.fy}%`, opacity: 1, transitionDelay: `${dot.delay * 900}ms` }
                : { left: gx, top: gy, opacity: 1, transitionDelay: `${(i % 12) * 28}ms` };
          return <span key={i} className={`hg-dot${DEPTS[dot.dept].hidden ? " is-small" : ""}`} style={style} />;
        })}
      </div>

      <div className="hg-foot">
        <span className="muted">No names are stored with answers. Groups under 5 stay hidden, even from HR.</span>
        <button type="button" className="hg-replay" onClick={() => setRun((r) => r + 1)} aria-label="Replay the animation">
          Replay
        </button>
      </div>
    </div>
  );
}
