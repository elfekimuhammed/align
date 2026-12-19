import React, { useEffect, useRef } from "react";

// Keep frame updates local to the label. Never re-render a card for each tick.
export function Count({ value, digits = 2, on = true, ms = 450 }) {
  const ref = useRef(null);
  const label = value == null ? "—" : value.toFixed(digits);
  useEffect(() => {
    const node = ref.current;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    if (!on || reduce.matches || !value || ms <= 0) {
      node.textContent = label;
      return;
    }
    let frame, start;
    function finish() {
      cancelAnimationFrame(frame);
      node.textContent = label;
    }
    function tick(t) {
      start ??= t;
      const k = Math.min(1, (t - start) / ms);
      const text = (value * (1 - (1 - k) ** 3)).toFixed(digits);
      if (node.textContent !== text) node.textContent = text;
      if (k < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    reduce.addEventListener("change", finish);
    return () => {
      cancelAnimationFrame(frame);
      reduce.removeEventListener("change", finish);
    };
  }, [label, value, digits, on, ms]);
  return <span ref={ref} aria-label={label} className="counter" />;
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
  return { change: mean(v.slice(-k)) - mean(v.slice(-2 * k, -k)), weeks: k };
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
