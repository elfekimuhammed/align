import React, { useEffect, useRef } from "react";

// A lit landscape of your tenets: each tenet is a ridge receding into fog,
// its daily ratings raised as peaks. Front ridges hide the ones behind.
const S = 96; // samples along each ridge

// Bridge missing days with smooth cosine easing; no ratings at all lies flat.
function sample(raw) {
  // a centred rolling average keeps a month of days calm rather than spiky
  const w = raw.length > 45 ? 4 : raw.length > 10 ? 2 : 0,
    values = raw.map((v, i) => {
      if (v == null) return null;
      const near = raw
        .slice(Math.max(0, i - w), i + w + 1)
        .filter((x) => x != null);
      return near.reduce((a, b) => a + b, 0) / near.length;
    });
  const known = values
    .map((v, i) => (v == null ? null : [i, v]))
    .filter(Boolean);
  const n = Math.max(values.length - 1, 1);
  return Array.from({ length: S }, (_, k) => {
    if (!known.length) return 0;
    const x = (k / (S - 1)) * n;
    let a = known[0],
      b = known[known.length - 1];
    for (const p of known) {
      if (p[0] <= x) a = p;
      if (p[0] >= x) {
        b = p;
        break;
      }
    }
    if (x <= known[0][0]) return known[0][1];
    if (x >= known[known.length - 1][0]) return known[known.length - 1][1];
    const t = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]);
    return a[1] + (b[1] - a[1]) * (1 - Math.cos(t * Math.PI)) * 0.5;
  });
}

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

export default function Terrain({ items, open, motion = true, label }) {
  const ref = useRef(),
    hit = useRef([]),
    sig = JSON.stringify(
      items.map((t) => [t.id, t.name, t.color, t.mean, t.daily]),
    );
  useEffect(() => {
    const cv = ref.current,
      ctx = cv?.getContext("2d"),
      reduce = matchMedia("(prefers-reduced-motion: reduce)");
    if (!ctx) return;
    const rows = items.map((t) => ({ ...t, line: sample(t.daily || []) }));
    let frame,
      last = 0,
      start = 0,
      W = 0,
      H = 0;
    function size() {
      const D = Math.min(2, devicePixelRatio || 1);
      W = cv.clientWidth || 340;
      H = cv.clientHeight || 300;
      cv.width = W * D;
      cv.height = H * D;
      ctx.setTransform(D, 0, 0, D, 0, 0);
    }
    function draw(now) {
      const still = !motion || reduce.matches;
      if (!start) start = now;
      const rise = still ? 1 : Math.min(1, (now - start) / 1400),
        ease = 1 - Math.pow(1 - rise, 3),
        t = still ? 0 : (now - start) / 1000;
      if (!still) frame = requestAnimationFrame(draw);
      if (!still && rise >= 1 && now - last < 33) return;
      last = now;
      const css = getComputedStyle(cv),
        glow = css.getPropertyValue("--c2").trim() || "#8fd3ff",
        ink = css.getPropertyValue("--ink").trim() || "#e9eef7";
      ctx.clearRect(0, 0, W, H);
      const n = rows.length,
        labelW = 78,
        margin = 10,
        horizon = H * 0.08,
        near = 3.2,
        gap = n > 1 ? Math.min(1.8, 6.5 / (n - 1)) : 1,
        half = 3.3,
        f = ((W - labelW - margin) / 2) * (near / half),
        cx = margin + (W - labelW - margin) / 2,
        cam = ((H - 16 - horizon) * near) / f,
        amp = cam * 0.62,
        P = (x, h, z) => [cx + (x * f) / z, horizon + ((cam - h) * f) / z];
      // horizon glow and a receding floor grid
      const sky = ctx.createRadialGradient(
        W * 0.44,
        horizon,
        0,
        W * 0.44,
        horizon,
        W * 0.9,
      );
      sky.addColorStop(0, rgba(glow.length === 7 ? glow : "#8fd3ff", 0.16));
      sky.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      ctx.lineWidth = 1;
      const zFar = near + gap * Math.max(n - 1, 1) + 3;
      for (let z = near - 0.6; z < zFar; z += 0.5) {
        const [x0, y] = P(-half * 1.6, 0, z),
          [x1] = P(half * 1.6, 0, z);
        ctx.strokeStyle = `rgba(150,170,200,${0.1 * (1 - (z - near) / (zFar - near))})`;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
        ctx.stroke();
      }
      for (let i = -8; i <= 8; i++) {
        const x = (i / 8) * half * 1.6,
          [a, b] = P(x, 0, near - 0.6),
          [c, d] = P(x, 0, zFar);
        const g = ctx.createLinearGradient(a, b, c, d);
        g.addColorStop(0, "rgba(150,170,200,0.12)");
        g.addColorStop(1, "rgba(150,170,200,0)");
        ctx.strokeStyle = g;
        ctx.beginPath();
        ctx.moveTo(a, b);
        ctx.lineTo(c, d);
        ctx.stroke();
      }

      // ridges, back to front so nearer ones occlude
      const boxes = [],
        labels = [];
      for (let r = n - 1; r >= 0; r--) {
        const row = rows[r],
          z = near + r * gap,
          fog = 1 - (r / Math.max(n, 2)) * 0.55,
          pts = row.line.map((v, k) => {
            const x = -half + (k / (S - 1)) * half * 2,
              e = Math.min(k, S - 1 - k) / (S * 0.1),
              taper = e >= 1 ? 1 : e * e * (3 - 2 * e),
              h =
                ((v > 0 ? 0.12 + ((v - 1) / 4) * 0.88 : 0) * amp * ease +
                  0.035 * Math.sin(k * 0.35 + t * 0.9 + r) * (v > 0)) *
                taper;
            return P(x, h, z);
          }),
          [bx0, base] = P(-half, 0, z),
          [bx1] = P(half, 0, z);
        // body: tinted light falling into shadow, opaque so it hides what's behind
        const top = Math.min(...pts.map((p) => p[1])),
          body = ctx.createLinearGradient(0, top, 0, base);
        body.addColorStop(0, rgba(row.color, 0.55 * fog));
        body.addColorStop(0.55, rgba(row.color, 0.12 * fog));
        body.addColorStop(1, "rgba(6,9,15,0.96)");
        ctx.beginPath();
        ctx.moveTo(bx0, base);
        pts.forEach((p) => ctx.lineTo(p[0], p[1]));
        ctx.lineTo(bx1, base);
        ctx.closePath();
        ctx.fillStyle = "#070b12";
        ctx.fill();
        ctx.fillStyle = body;
        ctx.fill();
        // contour hatching gives the surface volume
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = rgba(row.color, 0.16 * fog);
        ctx.lineWidth = 1;
        for (let k = 1; k <= 5; k++) {
          ctx.beginPath();
          pts.forEach((p, i) => {
            const y = p[1] + (base - p[1]) * (k / 6) * (k / 6);
            i ? ctx.lineTo(p[0], y) : ctx.moveTo(p[0], y);
          });
          ctx.stroke();
        }
        ctx.restore();
        // the lit crest, with a travelling glint
        const crest = ctx.createLinearGradient(bx0, 0, bx1, 0),
          g = (Math.sin(t * 0.35 + r * 1.3) + 1) / 2;
        crest.addColorStop(0, rgba(row.color, 0.5 * fog));
        crest.addColorStop(Math.max(0, g - 0.15), rgba(row.color, fog));
        crest.addColorStop(g, rgba("#ffffff", 0.95 * fog));
        crest.addColorStop(Math.min(1, g + 0.15), rgba(row.color, fog));
        crest.addColorStop(1, rgba(row.color, 0.5 * fog));
        ctx.shadowColor = row.color;
        ctx.shadowBlur = 14;
        ctx.strokeStyle = crest;
        ctx.lineWidth = r === 0 ? 2.2 : 1.7;
        ctx.beginPath();
        pts.forEach((p, i) =>
          i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]),
        );
        ctx.stroke();
        ctx.shadowBlur = 0;
        // peak beacon on the best day
        let pk = 0;
        row.line.forEach((v, k) => v > row.line[pk] && (pk = k));
        if (row.line[pk] > 0) {
          const [px, py] = pts[pk];
          ctx.fillStyle = "#fff";
          ctx.shadowColor = row.color;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(px, py, 2.4, 0, 7);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
        const [lx, ly] = P(half, 0, z);
        labels.push({
          row,
          fog,
          x: lx + 8,
          y: Math.min(pts[S - 1][1], ly - 6),
        });
        boxes.push({ id: row.id, top, base, x0: bx0, x1: W });
      }
      // labels last, front first, nudged apart so none overlap
      labels.reverse();
      let floor = H;
      labels.forEach((l, i) => {
        const y = Math.min(l.y, floor - 28);
        floor = y;
        ctx.textAlign = "left";
        ctx.font = `600 ${i === 0 ? 13 : 12}px "Space Grotesk Variable", sans-serif`;
        ctx.fillStyle = rgba(ink.length === 7 ? ink : "#e9eef7", l.fog);
        const name =
          l.row.name.length > 9 ? l.row.name.slice(0, 8) + "…" : l.row.name;
        ctx.fillText(name, l.x, y);
        ctx.font = `600 11px "IBM Plex Mono", monospace`;
        ctx.fillStyle = l.row.color;
        ctx.fillText(
          l.row.mean == null ? "—" : l.row.mean.toFixed(1),
          l.x,
          y + 14,
        );
      });
      hit.current = boxes.reverse();
    }
    size();
    frame = requestAnimationFrame(draw);
    const ro = new ResizeObserver(() => {
      size();
      cancelAnimationFrame(frame);
      start = 0;
      frame = requestAnimationFrame((n) => {
        start = n - 5000;
        draw(n);
      });
    });
    ro.observe(cv);
    document.fonts?.ready.then(() => requestAnimationFrame(draw));
    const onMotion = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };
    reduce.addEventListener?.("change", onMotion);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      reduce.removeEventListener?.("change", onMotion);
    };
  }, [sig, motion]);

  const pick = (e) => {
    if (!open) return;
    const b = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - b.left,
      y = e.clientY - b.top;
    const row = hit.current.find(
      (h) => y >= h.top - 12 && y <= h.base && x >= h.x0,
    );
    if (row) open(row.id);
  };
  return (
    <canvas
      ref={ref}
      className="terrain"
      role="img"
      aria-label={label}
      onClick={pick}
      style={{ height: 170 + Math.min(items.length, 8) * 22 }}
    />
  );
}
