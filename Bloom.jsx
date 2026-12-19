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

const C = 160,
  MAX = 104;
function petal(r, w) {
  return `M0 0C${-w} ${-r * 0.32} ${-w * 0.78} ${-r * 0.86} 0 ${-r}C${w * 0.78} ${-r * 0.86} ${w} ${-r * 0.32} 0 0Z`;
}

// One petal per tenet: length is this period's average (1–5), the dashed
// outline is the previous period. Balanced tenets make a round flower.
export function Bloom({ items, open }) {
  const n = Math.max(items.length, 1),
    w = Math.min(34, (Math.PI * MAX) / n) * 0.62;
  return (
    <svg
      className="bloom"
      viewBox="0 0 320 320"
      role="img"
      aria-label={items
        .map(
          (t) =>
            t.name + " " + (t.mean == null ? "no ratings" : t.mean.toFixed(1)),
        )
        .join(", ")}
    >
      <defs>
        {items.map((t, i) => (
          <radialGradient
            key={i}
            id={"petal" + i}
            gradientUnits="userSpaceOnUse"
            cx="0"
            cy="0"
            r={MAX}
          >
            <stop offset="0" stopColor={t.color} stopOpacity="0.08" />
            <stop offset="0.7" stopColor={t.color} stopOpacity="0.7" />
            <stop offset="1" stopColor={t.color} stopOpacity="0.95" />
          </radialGradient>
        ))}
      </defs>
      {[1, 2, 3, 4, 5].map((v) => (
        <circle key={v} cx={C} cy={C} r={(MAX * v) / 5} className="ring" />
      ))}
      {items.map((t, i) => {
        const a = (360 * i) / n,
          r = t.mean == null ? 10 : (MAX * t.mean) / 5,
          pr = t.prior == null ? null : (MAX * t.prior) / 5,
          rad = ((a - 90) * Math.PI) / 180,
          lx = C + Math.cos(rad) * (MAX + 22),
          ly = C + Math.sin(rad) * (MAX + 22),
          anchor =
            Math.abs(Math.cos(rad)) < 0.3
              ? "middle"
              : Math.cos(rad) > 0
                ? "start"
                : "end";
        return (
          <g key={t.id || "unlinked"}>
            <g transform={`translate(${C} ${C}) rotate(${a})`}>
              {pr != null && (
                <path d={petal(pr, w)} className="ghost" stroke={t.color} />
              )}
              <path
                d={petal(r, w)}
                fill={t.mean == null ? "none" : `url(#petal${i})`}
                stroke={t.color}
                className={t.mean == null ? "petal empty" : "petal"}
                style={{ animationDelay: i * 0.08 + "s" }}
                onClick={() => open(t.id)}
              >
                <title>
                  {t.name}:{" "}
                  {t.mean == null ? "no ratings" : t.mean.toFixed(2) + " / 5"}
                </title>
              </path>
            </g>
            <text x={lx} y={ly - 2} textAnchor={anchor} className="petal-name">
              {t.name.length > 12 ? t.name.slice(0, 11) + "…" : t.name}
            </text>
            <text
              x={lx}
              y={ly + 12}
              textAnchor={anchor}
              className="petal-score"
              fill={t.color}
            >
              {t.mean == null ? "—" : t.mean.toFixed(1)}
            </text>
          </g>
        );
      })}
      <circle cx={C} cy={C} r="3" className="core" />
    </svg>
  );
}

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
      />
    </svg>
  );
}

// Score ring for one tenet.
export function Ring({ value, color, size = 132 }) {
  const r = 52,
    len = 2 * Math.PI * r,
    part = value == null ? 0 : (value / 5) * len;
  return (
    <svg
      className="ring-gauge"
      viewBox="0 0 132 132"
      style={{ width: size, height: size }}
      role="img"
      aria-label={value == null ? "No ratings" : value.toFixed(1) + " out of 5"}
    >
      <circle cx="66" cy="66" r={r} className="track-ring" />
      <circle
        cx="66"
        cy="66"
        r={r}
        stroke={color}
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
