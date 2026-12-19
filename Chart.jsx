import React from "react";

const W = 340,
  H = 210,
  L = 22,
  R = 84,
  T = 10,
  B = 22;

// Smooth curve through points; gaps (weeks with no ratings) break the line.
function paths(pts) {
  const out = [];
  let run = [];
  pts.forEach((p) => {
    if (p) run.push(p);
    else if (run.length) (out.push(run), (run = []));
  });
  if (run.length) out.push(run);
  return out.map((r) => {
    if (r.length === 1) return `M${r[0][0] - 3} ${r[0][1]}H${r[0][0] + 3}`;
    let d = `M${r[0][0]} ${r[0][1]}`;
    for (let i = 1; i < r.length; i++) {
      const m = (r[i - 1][0] + r[i][0]) / 2;
      d += `C${m} ${r[i - 1][1]} ${m} ${r[i][1]} ${r[i][0]} ${r[i][1]}`;
    }
    return d;
  });
}

// One plain glowing line per tenet, named at its end. Nothing else.
export default function WeeklyChart({ series, first, last }) {
  const all = series.flatMap((s) => s.values.filter((v) => v != null));
  if (!all.length) return null;
  // Fit the scale to the data in half steps, at least one point tall.
  let lo = Math.max(1, Math.floor((Math.min(...all) - 0.15) * 2) / 2),
    hi = Math.min(5, Math.ceil((Math.max(...all) + 0.15) * 2) / 2);
  if (hi - lo < 1) hi = Math.min(5, lo + 1);
  if (hi - lo < 1) lo = hi - 1;
  const n = series[0].values.length,
    x = (i) => L + (n > 1 ? (i * (W - L - R)) / (n - 1) : (W - L - R) / 2),
    y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const grid = [];
  for (let v = Math.ceil(lo); v <= hi; v++) grid.push(v);
  const ends = series
    .map((s) => {
      let i = s.values.length - 1;
      while (i >= 0 && s.values[i] == null) i--;
      return i < 0 ? null : { s, y: y(s.values[i]) };
    })
    .filter(Boolean)
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++)
    if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;
  return (
    <svg
      className="weekly"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={series
        .map((s) => {
          const v = s.values.filter((x) => x != null);
          return (
            s.name + " latest week " + (v.length ? v.at(-1).toFixed(1) : "none")
          );
        })
        .join(", ")}
    >
      <defs>
        <filter id="glow" x="-10%" y="-40%" width="120%" height="180%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {grid.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="gridline" />
          <text x={L - 8} y={y(v) + 3} textAnchor="end" className="axis">
            {v}
          </text>
        </g>
      ))}
      <text x={x(0)} y={H - 4} className="axis">
        {first}
      </text>
      <text x={x(n - 1)} y={H - 4} textAnchor="end" className="axis">
        {last}
      </text>
      {series.map((s) =>
        paths(s.values.map((v, i) => (v == null ? null : [x(i), y(v)]))).map(
          (d, k) => (
            <path
              key={s.name + k}
              d={d}
              className="line"
              stroke={s.color}
              filter="url(#glow)"
            />
          ),
        ),
      )}
      {ends.map(({ s, y: ly }) => (
        <text
          key={s.name}
          x={W - R + 8}
          y={ly + 3}
          className="end"
          fill={s.color}
        >
          {s.name.length > 11 ? s.name.slice(0, 10) + "…" : s.name}
        </text>
      ))}
    </svg>
  );
}
