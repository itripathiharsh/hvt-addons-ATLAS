// Minimal, server-rendered charts: one accent, thin lines, labelled axes.

const shortDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function LineChart({ points, height = 180, label }: { points: { day: string; value: number }[]; height?: number; label: string }) {
  const W = 640;
  const H = height;
  const pad = { l: 34, r: 8, t: 10, b: 24 };
  const max = Math.max(4, ...points.map((p) => p.value));
  const nice = Math.ceil(max / 4) * 4;
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, points.length - 1);
  const y = (v: number) => pad.t + (1 - v / nice) * (H - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const area = `${d} L${x(points.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const ticks = [0, nice / 4, nice / 2, (3 * nice) / 4, nice];
  const lastI = points.length - 1;
  const labelIdx = points.map((_, i) => i).filter((i) => i === 0 || i === lastI || (i % 4 === 0 && lastI - i >= 3));
  const last = points[points.length - 1];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5b3fd6" stopOpacity="0.14" />
          <stop offset="1" stopColor="#5b3fd6" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g className="grid">
        {ticks.map((t) => (
          <line key={t} x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
        ))}
      </g>
      <g className="axis">
        {ticks.map((t) => (
          <text key={t} x={pad.l - 8} y={y(t) + 3.5} textAnchor="end">
            {Math.round(t).toLocaleString('en-IN')}
          </text>
        ))}
        {labelIdx.map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}>
            {shortDay.format(new Date(points[i]!.day + 'T00:00:00Z'))}
          </text>
        ))}
      </g>
      <path className="area" d={area} />
      <path className="line" d={d} style={{ ['--len' as string]: 2000 }} vectorEffect="non-scaling-stroke" />
      {last && <circle className="dot" cx={x(points.length - 1)} cy={y(last.value)} r={3.5} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

export function HBars({ rows, accent }: { rows: { label: string; value: number }[]; accent?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="hbar">
      {rows.map((r, i) => (
        <div key={r.label} className={`hbar-row${r.label === accent ? ' accent' : ''}`}>
          <span className="secondary" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {r.label}
          </span>
          <div className="hbar-track">
            <i style={{ width: `${(r.value / max) * 100}%`, animationDelay: `${i * 60}ms` }} />
          </div>
          <span className="n">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export function MiniBars({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(1, ...values);
  return (
    <div className="mini-bars" role="img" aria-label={label}>
      {values.map((v, i) => (
        <i key={i} style={{ height: `${Math.max(8, (v / max) * 100)}%`, animationDelay: `${i * 20}ms`, opacity: v ? 1 : 0.35 }} />
      ))}
    </div>
  );
}
