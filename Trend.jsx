import React, { useState } from "react";
import { Panel } from "./Cards";

// Smooth path through points (Catmull-Rom as cubic Béziers, clamped so the
// curve never overshoots past the chart's top or bottom).
function smooth(pts, top, bottom) {
  if (pts.length < 2) return "";
  const c = (y) => Math.min(bottom, Math.max(top, y));
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i],
      p1 = pts[i],
      p2 = pts[i + 1],
      p3 = pts[i + 2] || p2;
    const x1 = p1[0] + (p2[0] - p0[0]) / 6,
      y1 = c(p1[1] + (p2[1] - p0[1]) / 6),
      x2 = p2[0] - (p3[0] - p1[0]) / 6,
      y2 = c(p2[1] - (p3[1] - p1[1]) / 6);
    d += `C${x1.toFixed(1)} ${y1.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

const W = 340,
  H = 190,
  PAD = { l: 18, r: 10, t: 12, b: 22 };

// Vitals as one multi-line trend chart. No numbers per point: the lines show
// direction. Tap a name to see it alone, another to put it beside it, and a
// lit one to let it go; the scale fits what is shown. With none picked, or
// after Release, all of them are there. The choice is kept on this device.
const PICKED = "align.trend.picked";
const readPicked = () => {
  try {
    return JSON.parse(localStorage.getItem(PICKED)) || [];
  } catch {
    return [];
  }
};
export function TrendChart({ data, colors, label, fmt }) {
  const [picked, setPicked] = useState(readPicked);
  const { days, lines: every } = data;
  if (!every.length) return null;
  const only = every.filter((l) => picked.includes(l.id)),
    lines = only.length ? only : every,
    pick = (next) => {
      setPicked(next);
      try {
        localStorage.setItem(PICKED, JSON.stringify(next));
      } catch {
        /* private mode: the choice lasts until the app closes */
      }
    },
    names = lines.map((l) => l.name).join(", ");
  const all = lines.flatMap((l) => l.points.map((p) => p[1]));
  if (!all.length) all.push(1, 5);
  // Fit the scale to the data, at least one point wide, inside 1-5.
  let lo = Math.min(...all),
    hi = Math.max(...all);
  const mid = (lo + hi) / 2,
    half = Math.max(0.5, (hi - lo) / 2 + 0.15);
  lo = Math.max(1, mid - half);
  hi = Math.min(5, mid + half);
  // Round out to half points so the axis reads cleanly.
  lo = Math.max(1, Math.floor(lo * 2) / 2);
  hi = Math.min(5, Math.ceil(hi * 2) / 2);
  if (hi - lo < 1) ((lo = Math.max(1, hi - 1)), (hi = Math.min(5, lo + 1)));
  const n = Math.max(1, days.length - 1),
    x = (i) => PAD.l + (i / n) * (W - PAD.l - PAD.r),
    y = (v) => PAD.t + ((hi - v) / (hi - lo)) * (H - PAD.t - PAD.b),
    bottom = H - PAD.b;
  const mid2 = Math.round(lo + hi) / 2,
    grid = mid2 > lo && mid2 < hi ? [lo, mid2, hi] : [lo, hi];
  return (
    <Panel
      className="measures"
      title="Vitals"
      note={only.length ? "Only " + names : "Tap a name to see it alone"}
      action={
        only.length > 0 && (
          <button
            className="release"
            aria-label="Release the filter"
            onClick={() => pick([])}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="icon">
              <path d="M3 5h15l-6 7v7l-3-2v-5zM16 15l5 5M21 15l-5 5" />
            </svg>
            Release
          </button>
        )
      }
    >
      <figure className="trend">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`${label}: ${names}`}
        >
          {grid.map((g, i) => (
            <g key={i}>
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={y(g)}
                y2={y(g)}
                className="trend-grid"
              />
              <text x={0} y={y(g) + 3} className="trend-tick">
                {g.toFixed(1).replace(/\.0$/, "")}
              </text>
            </g>
          ))}
          {lines.map((l) => {
            const pts = l.points.map(([i, v]) => [x(i), y(v)]),
              d = smooth(pts, PAD.t, bottom),
              last = pts[pts.length - 1];
            return (
              <g
                key={l.id}
                className="trend-line"
                style={{ "--lc": colors[l.id] }}
              >
                {d && <path d={d} className="glow" />}
                {d && <path d={d} className="stroke" pathLength="1" />}
                {pts.length < 2 &&
                  pts.map((p, i) => (
                    <circle key={i} cx={p[0]} cy={p[1]} r="3.5" />
                  ))}
                {pts.length >= 2 && <circle cx={last[0]} cy={last[1]} r="3" />}
              </g>
            );
          })}
          <text x={PAD.l} y={H - 4} className="trend-tick">
            {fmt(days[0])}
          </text>
          <text x={W - PAD.r} y={H - 4} className="trend-tick" textAnchor="end">
            {days.length > 1 ? fmt(days[days.length - 1]) : ""}
          </text>
        </svg>
        <figcaption
          className="legend-row"
          data-only={only.length > 0 || undefined}
        >
          {every.map((l) => (
            <button
              key={l.id}
              className="legend-item"
              aria-pressed={only.includes(l)}
              style={{ "--lc": colors[l.id] }}
              onClick={() =>
                pick(
                  only.includes(l)
                    ? only.filter((o) => o !== l).map((o) => o.id)
                    : [...only.map((o) => o.id), l.id],
                )
              }
            >
              <i aria-hidden="true" />
              {l.name}
            </button>
          ))}
        </figcaption>
      </figure>
    </Panel>
  );
}

// Tenets as columns of light: height is how it felt (1-5), the thin line
// beneath is how much of its commitments you kept.
export function Columns({ tenets, Count, motion }) {
  return (
    <div className="columns">
      {tenets.map((t, i) => (
        <div
          className="column"
          key={t.id}
          style={{
            "--tc": t.color,
            "--h": t.mean == null ? 0 : (t.mean - 1) / 4,
            "--i": i,
          }}
        >
          <b>
            {t.mean == null ? "—" : <Count value={t.mean} on={motion} />}
            {t.arrow && (
              <small className={t.arrow}>{t.arrow === "up" ? "▲" : "▼"}</small>
            )}
          </b>
          <div className="shaft" aria-hidden="true">
            <i />
          </div>
          <div
            className="kept-line"
            role="img"
            aria-label={
              t.kept == null
                ? `${t.name}: nothing to keep yet`
                : `${t.name}: kept ${Math.round(t.kept * 100)}%`
            }
          >
            <i style={{ width: (t.kept ?? 0) * 100 + "%" }} />
          </div>
          <span>{t.name}</span>
        </div>
      ))}
    </div>
  );
}

// Commitments and stacks as a punch card: a cell per day, lit when done.
export function Punch({ rows, days, fmt }) {
  return (
    <div className="punch" style={{ "--days": days.length }}>
      {rows.map((r, k) => (
        <div
          className="punch-row"
          key={r.id}
          style={{ "--tc": r.color, "--k": k }}
        >
          <span className="punch-name">{r.name}</span>
          <div
            className="punch-cells"
            role="img"
            aria-label={`${r.name}: ${r.cells.filter((c) => c === "done").length} of the last ${days.length} days done`}
          >
            {r.cells.map((c, i) => (
              <i key={i} data-s={c} />
            ))}
          </div>
          <b>{r.rate == null ? "—" : Math.round(r.rate * 100) + "%"}</b>
        </div>
      ))}
      <div className="punch-axis">
        <span>{fmt(days[0])}</span>
        <span>{fmt(days[days.length - 1])}</span>
      </div>
    </div>
  );
}
