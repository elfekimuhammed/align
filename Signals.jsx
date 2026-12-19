import React, { useEffect, useState } from "react";

// Numbers count up from zero when they appear. Motion off or the system's
// reduced-motion setting shows the final value at once.
export function Count({ value, digits = 2, on = true, ms = 900 }) {
  const calm =
    !on ||
    value == null ||
    (typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [v, set] = useState(calm ? value : 0);
  useEffect(() => {
    if (calm) return set(value);
    let raf, t0;
    const step = (t) => {
      t0 ??= t;
      const k = Math.min(1, (t - t0) / ms);
      set(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, calm, ms]);
  return value == null ? "—" : (v ?? value).toFixed(digits);
}

// Segmented meter on a 0–5 scale. Lit segments boot up one after another;
// `prev` drops a tick where the previous period ended up.
export function Meter({ value, prev, n = 20, color, colors, label }) {
  const lit = value == null ? 0 : Math.round((value / 5) * n),
    mark =
      prev == null
        ? -1
        : Math.min(n - 1, Math.max(0, Math.round((prev / 5) * n) - 1));
  return (
    <div
      className={color || colors ? "meter" : "meter grad"}
      style={{ "--n": n, ...(color ? { "--tc": color } : {}) }}
      role="img"
      aria-label={label}
    >
      {Array.from({ length: n }, (_, i) => (
        <i
          key={i}
          style={colors?.[i] ? { "--i": i, "--tc": colors[i] } : { "--i": i }}
          data-on={i < lit || undefined}
          data-mark={i === mark || undefined}
        />
      ))}
    </div>
  );
}

// One bar per week, height = that week's weighted score. Empty weeks stay a
// faint stub so gaps read as "no ratings", not as a low score.
export function Pulse({ values, lo, hi, color, label }) {
  const last = values.findLastIndex((v) => v != null);
  return (
    <div
      className="weeks"
      style={{
        "--tc": color,
        "--step": Math.min(22, 600 / values.length) + "ms",
      }}
      role="img"
      aria-label={label}
    >
      {values.map((v, i) => (
        <span
          key={i}
          data-now={i === last || undefined}
          data-gap={v == null || undefined}
          style={{
            "--i": i,
            "--h": v == null ? 0 : 0.12 + (0.88 * (v - lo)) / (hi - lo || 1),
          }}
        />
      ))}
    </div>
  );
}

// Recent weeks vs the weeks before them, from the weighted weekly values.
export function trend(values) {
  const v = values.filter((x) => x != null);
  if (v.length < 4) return null;
  const k = Math.min(4, Math.floor(v.length / 2)),
    mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  return { change: mean(v.slice(-k)) - mean(v.slice(0, -k)), weeks: k };
}

// The one line worth reading: what needs attention right now.
export function focus(tenets) {
  const rated = tenets.filter((t) => t.mean != null);
  if (!rated.length) return null;
  const falling = rated
    .map((t) => ({ t, tr: trend(t.values) }))
    .filter((x) => x.tr && x.tr.change <= -0.15)
    .sort((a, b) => a.tr.change - b.tr.change)[0];
  if (falling)
    return {
      t: falling.t,
      text: `down ${Math.abs(falling.tr.change).toFixed(2)} over the last ${falling.tr.weeks} weeks`,
    };
  if (rated.length < 2) return null;
  const low = [...rated].sort((a, b) => a.mean - b.mean)[0];
  return { t: low, text: `your lowest at ${low.mean.toFixed(2)}` };
}
