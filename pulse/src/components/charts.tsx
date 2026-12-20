import type { CSSProperties } from "react";
import { HIDDEN_LABEL } from "./ui";
import { THEME_LABEL } from "@/lib/library";
import type { Theme } from "@/lib/db/types";

const fmtEnps = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "0");

/** eNPS gauge: a single thin arc from −100 (left) to +100 (right), with a tick at 0. */
export function EnpsGauge({ score, size = 200, label = "eNPS", caption }: { score: number | null; size?: number; label?: string; caption?: string }) {
  const W = size;
  const r = size / 2 - 24;
  const cx = W / 2;
  const cy = r + 24;
  const H = cy + 30;
  const pt = (v: number) => {
    const th = Math.PI * (1 - (v + 100) / 200);
    return [cx + r * Math.cos(th), cy - r * Math.sin(th)] as const;
  };
  const [lx, ly] = pt(-100);
  const [rx, ry] = pt(100);
  const [vx, vy] = score === null ? pt(-100) : pt(score);
  const [z1x, z1y] = [cx, cy - r - 5];
  const [z2x, z2y] = [cx, cy - r + 5];
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: W }} role="img" aria-label={score === null ? `${label}: not enough responses` : `${label} ${score}`}>
      <path d={`M${lx},${ly} A${r},${r} 0 0 1 ${rx},${ry}`} fill="none" stroke="var(--sunken-2)" strokeWidth="2" strokeLinecap="round" />
      {score !== null && (
        <path
          d={`M${lx},${ly} A${r},${r} 0 0 1 ${vx},${vy}`}
          fill="none"
          stroke="var(--rose)"
          strokeWidth="3"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray="1"
          style={{ animation: "draw 1.1s var(--ease-out) both" }}
        />
      )}
      {score !== null && <circle cx={vx} cy={vy} r="4.5" fill="var(--surface)" stroke="var(--rose)" strokeWidth="2" style={{ animation: "pop 500ms 900ms var(--ease-out) both", transformOrigin: `${vx}px ${vy}px` }} />}
      <line x1={z1x} y1={z1y} x2={z2x} y2={z2y} stroke="var(--line)" strokeWidth="1.5" />
      <text x={cx} y={cy - 14} textAnchor="middle" style={{ fontSize: size * 0.2, fontWeight: 550, letterSpacing: "-0.04em", fill: score === null ? "var(--text-3)" : "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
        {score === null ? "—" : fmtEnps(score)}
      </text>
      <text x={cx} y={cy + 8} textAnchor="middle" style={{ fontSize: 11.5, fill: "var(--text-3)" }}>{caption ?? label}</text>
      <text x={lx} y={ly + 20} textAnchor="middle" style={{ fontSize: 10.5, fill: "var(--text-3)" }}>−100</text>
      <text x={cx} y={z1y - 6} textAnchor="middle" style={{ fontSize: 10.5, fill: "var(--text-3)" }}>0</text>
      <text x={rx} y={ry + 20} textAnchor="middle" style={{ fontSize: 10.5, fill: "var(--text-3)" }}>+100</text>
    </svg>
  );
}

/** Kept for older call sites. */
export function EnpsRing({ score, size = 168, label = "eNPS" }: { score: number | null; size?: number; label?: string }) {
  return <EnpsGauge score={score} size={Math.max(160, size + 20)} label={label} />;
}

export interface Point {
  label: string;
  value: number | null;
  note?: string;
}

/** Thin line chart. Gaps where a period was hidden or missing. */
export function TrendChart({ points, min, max, height = 180, unit = "", zeroLine = false }: { points: Point[]; min: number; max: number; height?: number; unit?: string; zeroLine?: boolean }) {
  const W = 560;
  const H = height;
  const padL = 34;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const x = (i: number) => padL + (i * (W - padL - padR)) / Math.max(1, points.length - 1);
  const y = (v: number) => padT + ((max - v) * (H - padT - padB)) / (max - min);
  const segs: { i: number; v: number }[][] = [];
  let cur: { i: number; v: number }[] = [];
  points.forEach((p, i) => {
    if (p.value === null) {
      if (cur.length) segs.push(cur);
      cur = [];
    } else cur.push({ i, v: p.value });
  });
  if (cur.length) segs.push(cur);
  const ticks = [min, (min + max) / 2, max];
  const fmt = (v: number) => (unit === "enps" ? fmtEnps(Math.round(v)) : `${Math.round(v)}`);
  const lastIdx = points.map((p) => p.value !== null).lastIndexOf(true);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Trend: ${points.map((p) => `${p.label} ${p.value ?? "hidden"}`).join(", ")}`} style={{ overflow: "visible", display: "block" }}>
      <defs>
        <linearGradient id="trend-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9466f" stopOpacity="0.08" />
          <stop offset="1" stopColor="#d9466f" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="var(--hair)" />
          <text x={padL - 10} y={y(t)} textAnchor="end" dominantBaseline="middle" style={{ fontSize: 10.5, fill: "var(--text-3)", fontVariantNumeric: "tabular-nums" }}>
            {fmt(t)}
          </text>
        </g>
      ))}
      {zeroLine && min < 0 && <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke="var(--line)" strokeDasharray="2 4" />}
      {segs.map((s, k) => {
        const line = s.map((p, j) => `${j ? "L" : "M"}${x(p.i)},${y(p.v)}`).join(" ");
        const area = `${line} L${x(s[s.length - 1].i)},${y(min)} L${x(s[0].i)},${y(min)} Z`;
        return (
          <g key={k}>
            {s.length > 1 && <path d={area} fill="url(#trend-area)" style={{ animation: "fade-in 900ms var(--ease-out) both" }} />}
            <path d={line} fill="none" stroke="var(--rose)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" pathLength={1} strokeDasharray="1" style={{ animation: "draw 1.1s var(--ease-out) both" }} />
          </g>
        );
      })}
      {points.map((p, i) =>
        p.value === null ? (
          <g key={i}>
            <line x1={x(i)} x2={x(i)} y1={padT} y2={H - padB} stroke="var(--hair)" strokeDasharray="2 3" />
            <title>{`${p.label}: hidden or no survey`}</title>
          </g>
        ) : (
          <g key={i} style={{ animation: "pop 400ms var(--ease-out) both", animationDelay: `${300 + i * 60}ms`, transformOrigin: `${x(i)}px ${y(p.value)}px` }}>
            <circle cx={x(i)} cy={y(p.value)} r={i === lastIdx ? 4 : 2.5} fill={i === lastIdx ? "var(--rose)" : "var(--surface)"} stroke="var(--rose)" strokeWidth="1.5" />
            {i === lastIdx && (
              <text x={x(i)} y={y(p.value) - 11} textAnchor="middle" style={{ fontSize: 11.5, fontWeight: 600, fill: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
                {fmt(p.value)}
              </text>
            )}
            <title>{`${p.label}: ${fmt(p.value)}${p.note ? ` · ${p.note}` : ""}`}</title>
          </g>
        ),
      )}
      {points.map((p, i) => (
        <text key={`l${i}`} x={x(i)} y={H - 6} textAnchor="middle" style={{ fontSize: 10.5, fill: "var(--text-3)" }}>
          {p.label}
        </text>
      ))}
    </svg>
  );
}

export function Sparkline({ values, width = 88, height = 24, accent = false }: { values: (number | null)[]; width?: number; height?: number; accent?: boolean }) {
  const v = values.filter((x): x is number => x !== null);
  if (v.length < 2) return <svg width={width} height={height} aria-hidden />;
  const min = Math.min(...v) - 3;
  const max = Math.max(...v) + 3;
  const pts = values
    .map((val, i) => (val === null ? null : [(i * (width - 4)) / (values.length - 1) + 2, height - 2 - ((val - min) * (height - 4)) / (max - min)] as const))
    .filter((p): p is readonly [number, number] => !!p);
  const last = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden style={{ overflow: "visible" }}>
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={accent ? "var(--rose)" : "var(--text-3)"} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" style={{ animation: "draw 900ms var(--ease-out) both" }} />
      <circle cx={last[0]} cy={last[1]} r="2" fill={accent ? "var(--rose)" : "var(--ink)"} />
    </svg>
  );
}

/** 0–100 → calm diverging tint: rose below 50, neutral in the middle, sage above 65. */
export function heatColor(score: number): string {
  if (score < 50) return `color-mix(in oklab, #d9466f ${Math.min(42, Math.round(12 + (50 - score) * 1.1))}%, #fff)`;
  if (score < 65) return `color-mix(in oklab, #8a8592 ${Math.round(6 + (65 - score) * 0.3)}%, #fff)`;
  return `color-mix(in oklab, #2f7a6a ${Math.min(40, Math.round(9 + (score - 65) * 1.2))}%, #fff)`;
}

export interface HeatColumn {
  group: string;
  hidden: "small" | "subtraction" | null;
  n: number | null;
  themes: Partial<Record<Theme, number>>;
  enps: number | null;
}

const LockGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </svg>
);

export function Heatmap({ columns, themes, overall }: { columns: HeatColumn[]; themes: Theme[]; overall?: HeatColumn; compact?: boolean }) {
  const cols = overall ? [overall, ...columns] : columns;
  const rows = themes.length + 1;
  let i = 0;
  return (
    <div className="heat-scroll">
      <div className="heat" style={{ gridTemplateColumns: `minmax(116px, 1.05fr) repeat(${cols.length}, minmax(86px, 1fr))`, minWidth: 130 + cols.length * 90 }}>
        <div style={{ gridRow: 1, gridColumn: 1 }} />
        {cols.map((c, ci) => (
          <div key={`h-${c.group}`} className="heat-head" style={{ gridRow: 1, gridColumn: ci + 2 }}>
            <div>
              {c.group}
              <small>{c.hidden ? (c.hidden === "small" ? "under 5" : "protected") : `${c.n} responses`}</small>
            </div>
          </div>
        ))}
        <div className="heat-row-label" style={{ gridRow: 2, gridColumn: 1 }}>eNPS</div>
        {themes.map((t, ti) => (
          <div key={`l-${t}`} className="heat-row-label" style={{ gridRow: ti + 3, gridColumn: 1 }}>{THEME_LABEL[t]}</div>
        ))}
        {cols.map((c, ci) =>
          c.hidden ? (
            <div
              key={`x-${c.group}`}
              className="heat-cell heat-hidden"
              style={{ gridRow: `2 / span ${rows}`, gridColumn: ci + 2, height: "auto", ["--i" as string]: ci * 4 } as CSSProperties}
              title={HIDDEN_LABEL[c.hidden]}
            >
              <span style={{ flexDirection: "column", gap: 6, padding: "0 8px", textAlign: "center", lineHeight: 1.35 }}>
                <LockGlyph />
                {c.hidden === "small" ? "Fewer than 5 responses — hidden" : "Hidden so a smaller group can't be worked out"}
              </span>
            </div>
          ) : (
            [
              <div key={`e-${c.group}`} className="heat-cell" style={{ gridRow: 2, gridColumn: ci + 2, background: c.enps === null ? "var(--surface-2)" : heatColor(50 + c.enps / 2), ["--i" as string]: i++ } as CSSProperties} title={`${c.group} · eNPS`}>
                {c.enps === null ? <span className="muted">—</span> : fmtEnps(c.enps)}
              </div>,
              ...themes.map((t, ti) => {
                const v = c.themes[t];
                return (
                  <div key={`${t}-${c.group}`} className="heat-cell" style={{ gridRow: ti + 3, gridColumn: ci + 2, background: v === undefined ? "var(--surface-2)" : heatColor(v), ["--i" as string]: i++ } as CSSProperties} title={`${c.group} · ${THEME_LABEL[t]}`}>
                    {v ?? <span className="muted">—</span>}
                  </div>
                );
              }),
            ]
          ),
        )}
      </div>
    </div>
  );
}

export function HeatLegend() {
  return (
    <div className="legend">
      <span>
        <span className="legend-scale">
          {[30, 42, 56, 62, 70, 80, 90].map((s) => (
            <i key={s} style={{ background: heatColor(s) }} />
          ))}
        </span>
        Score 0–100, low to high
      </span>
      <span><i style={{ background: "repeating-linear-gradient(135deg,#f3f1f5 0 3px,#e6e3ea 3px 6px)" }} />Hidden: fewer than 5 responses, or would reveal a smaller group</span>
    </div>
  );
}
