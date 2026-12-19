import React from "react";

// Categorical colours for tenets, in a fixed, colour-blind-checked order.
// A tenet keeps its colour by its position in the library, archived ones included.
export const SERIES = [
  "#338ced",
  "#e76624",
  "#00a888",
  "#d28e05",
  "#e24d8b",
  "#0aac23",
  "#9887ef",
  "#eb6263",
];
export const UNLINKED = "#93a1b6";
export const colorOf = (db, id) => {
  const i = db.tenets.findIndex((t) => t.id === id);
  return i < 0 ? UNLINKED : SERIES[i % SERIES.length];
};

// A soft wave of the trend. Gaps are bridged; the area fades to nothing.
export function Wave({ values, color, id }) {
  const pts = values
    .map((v, i) =>
      v == null
        ? null
        : [
            values.length === 1 ? 50 : (i * 100) / (values.length - 1),
            28 - ((v - 1) / 4) * 24,
          ],
    )
    .filter(Boolean);
  if (!pts.length)
    return <svg className="wave" viewBox="0 0 100 30" aria-hidden="true" />;
  if (pts.length === 1) pts.unshift([0, pts[0][1]]);
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1],
      [x1, y1] = pts[i],
      mx = (x0 + x1) / 2;
    d += `C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`;
  }
  const area = d + `L${pts[pts.length - 1][0]} 30L${pts[0][0]} 30Z`;
  return (
    <svg
      className="wave"
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={"wave" + id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.5" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#wave${id})`} />
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        style={{ filter: `drop-shadow(0 0 3px ${color})` }}
      />
    </svg>
  );
}

// Score ring for one tenet: a lit glass orb inside a glowing arc.
export function Ring({ value, color, size = 132 }) {
  const r = 52,
    len = 2 * Math.PI * r,
    part = value == null ? 0 : (value / 5) * len,
    k = color.replace(/[^a-z0-9]/gi, "");
  return (
    <svg
      className="ring-gauge"
      viewBox="0 0 132 132"
      style={{ width: size, height: size }}
      role="img"
      aria-label={value == null ? "No ratings" : value.toFixed(1) + " out of 5"}
    >
      <defs>
        <radialGradient id={"orb" + k} cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="0.35" stopColor={color} stopOpacity="0.22" />
          <stop offset="1" stopColor="#05080d" stopOpacity="0.9" />
        </radialGradient>
        <linearGradient id={"arc" + k} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor={color} />
          <stop offset="1" stopColor={color} stopOpacity="0.7" />
        </linearGradient>
      </defs>
      <circle cx="66" cy="66" r="44" fill={`url(#orb${k})`} />
      <circle cx="66" cy="66" r={r} className="track-ring" />
      <circle
        cx="66"
        cy="66"
        r={r}
        stroke={`url(#arc${k})`}
        style={{ filter: `drop-shadow(0 0 6px ${color})` }}
        className="value-ring"
        strokeDasharray={`${part} ${len}`}
        transform="rotate(-90 66 66)"
      />
      <text x="66" y="72" textAnchor="middle" className="ring-num">
        {value == null ? "—" : value.toFixed(1)}
      </text>
      <text x="66" y="92" textAnchor="middle" className="ring-of">
        of 5
      </text>
    </svg>
  );
}
