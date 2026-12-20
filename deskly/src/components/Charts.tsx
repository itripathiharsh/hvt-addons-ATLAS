/** Minimal bar chart: one accent, thin gridlines, labelled axes. Server-safe. */
export function BarChart({
  data, max, cap, height = 168, unit = "", secondary,
}: {
  data: { label: string; value: number; sub?: string; highlight?: boolean; value2?: number }[];
  max: number;
  cap?: number;
  height?: number;
  unit?: string;
  secondary?: string;
}) {
  const W = 560;
  const H = height;
  const padL = 30, padB = 26, padT = 18;
  const innerH = H - padB - padT;
  const innerW = W - padL;
  const top = Math.max(1, max);
  const ticks = [0, Math.round(top / 2), top];
  const bw = Math.min(46, (innerW / data.length) * 0.46);
  const y = (v: number) => padT + innerH - (v / top) * innerH;
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={data.map((d) => `${d.label}: ${d.value}${unit}`).join(", ")}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="gridline" x1={padL} x2={W} y1={y(t)} y2={y(t)} />
            <text className="axis" x={padL - 8} y={y(t) + 3} textAnchor="end">{t}</text>
          </g>
        ))}
        {cap !== undefined && (
          <g>
            <line className="capline" x1={padL} x2={W} y1={y(cap)} y2={y(cap)} />
            <text className="axis" x={W} y={y(cap) - 5} textAnchor="end" style={{ fill: "var(--warn)" }}>CAP {cap}</text>
          </g>
        )}
        {data.map((d, i) => {
          const cx = padL + (innerW / data.length) * (i + 0.5);
          const h = (d.value / top) * innerH;
          const h2 = d.value2 !== undefined ? (d.value2 / top) * innerH : 0;
          return (
            <g key={d.label}>
              {d.value2 !== undefined && <rect className="bar-2" x={cx - bw / 2} y={padT + innerH - h2} width={bw} height={h2} rx="2" />}
              <rect className="bar" x={cx - bw / 2 + (d.value2 !== undefined ? bw * 0.25 : 0)} y={padT + innerH - h} width={d.value2 !== undefined ? bw * 0.5 : bw} height={Math.max(h, d.value ? 1 : 0)} rx="2" style={{ opacity: d.highlight === false ? 0.45 : 1 }} />
              <text className="axis" x={cx} y={padT + innerH - Math.max(h, h2) - 6} textAnchor="middle" style={{ fill: "var(--text-2)" }}>{d.value}{unit}</text>
              <text className="axis" x={cx} y={H - 8} textAnchor="middle" style={d.highlight ? { fill: "var(--accent)" } : undefined}>{d.label.toUpperCase()}</text>
            </g>
          );
        })}
      </svg>
      {secondary && <div className="legend"><span><i style={{ background: "var(--accent)" }} />Checked in</span><span><i style={{ background: "rgba(76,155,255,.22)" }} />{secondary}</span></div>}
    </div>
  );
}
