import React, { useEffect, useRef } from "react";

// The geometry stays fixed across palette changes and keyboard resizes.
// "#rrggbb" -> [r, g, b]
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const FADE = 4000;
const LEVELS = 16;

export default function Field({ colors, motion, paused = false }) {
  const ref = useRef();
  // A new palette blends in over FADE ms, in step with the page's own fade.
  // Kept in a ref so a change doesn't restart the drawing loop.
  const blend = useRef(null);
  if (!blend.current)
    blend.current = { from: colors.map(rgb), to: colors.map(rgb), t0: 0 };
  const mix = (now) => {
    const b = blend.current,
      k = Math.min(1, (now - b.t0) / FADE),
      e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    return b.to.map((c, i) =>
      c.map((v, j) => Math.round(b.from[i][j] + (v - b.from[i][j]) * e)),
    );
  };
  const key = colors.join();
  useEffect(() => {
    const b = blend.current,
      now = performance.now();
    if (b.to.map(String).join() === colors.map(rgb).map(String).join()) return;
    b.from = motion ? mix(now) : colors.map(rgb);
    b.to = colors.map(rgb);
    b.t0 = now;
    // A still field draws once; redraw it with the new colours.
    b.redraw?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    const cv = ref.current,
      ctx = cv.getContext("2d");
    if (!ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let frame,
      last = -Infinity,
      visible = true,
      width,
      height,
      scale,
      points;

    function build(w, h, dpr) {
      width = w;
      height = h;
      scale = dpr;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cols = w < 700 ? 90 : 160,
        rows = w < 700 ? 30 : 36,
        f = Math.max(w, 390) * 0.7;
      let seed = 37;
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      points = [];
      for (let k = 0; k < cols * rows; k++) {
        const u = ((k % cols) + random() * 0.9) / cols;
        const z =
          1.4 +
          Math.pow((Math.floor(k / cols) + random() * 0.9) / rows, 1.3) * 26;
        const phase = random() * 6.28,
          x = w * (0.5 + (u - 0.5) * 1.3);
        if (x < -2 || x > w + 2) continue;
        const X = ((x - w / 2) * z) / f,
          depth = 1 - z / 28;
        points.push({
          x,
          X,
          a: X * 0.28 + phase * 0.04,
          b: z * 0.18,
          c: X * 0.5 + z * 0.35,
          d: z * 0.17,
          projection: f / z,
          opacity: Math.pow(depth, 0.7),
          size: 0.9 + depth * 1.3,
        });
      }
    }
    function draw(now) {
      const still = !motion || reduce.matches;
      if (!still) frame = requestAnimationFrame(draw);
      // While the page fades to a new palette, draw at half rate so the
      // fade and the field don't both land in the same frame.
      const fading = now - blend.current.t0 < FADE + 800;
      if (now - last < (fading ? 48 : 32)) return;
      last = now;
      const t = still ? 8 : now / 1000;
      ctx.clearRect(0, 0, width, height);
      const sh = 0.5 + 0.5 * Math.sin(t * 0.06);
      const g = ctx.createLinearGradient(-width * sh, 0, width * (2 - sh), 0);
      const live = mix(now).map(([r, g2, b]) => `rgb(${r},${g2},${b})`);
      live
        .concat(live[0])
        .forEach((c, i) => g.addColorStop(i / live.length, c));
      ctx.fillStyle = g;
      const levels = Array.from({ length: LEVELS }, () => new Path2D());
      for (const p of points) {
        const offset = p.X - 1.5 - Math.sin(p.d + t * 0.05) * 3.5;
        const h =
          0.5 * Math.sin(p.a + t * 0.15) * Math.cos(p.b - t * 0.09) +
          0.3 * Math.sin(p.c + t * 0.21) +
          0.65 * Math.exp((-offset * offset) / 5);
        const y = height * 0.08 + (1.25 - h) * p.projection;
        if (y < -2 || y > height) continue;
        const bright = Math.min(1, Math.max(0, (h + 0.5) / 1.6));
        const alpha =
          p.opacity *
          (0.08 + 0.8 * Math.pow(bright, 1.4)) *
          Math.min(1, (height - y) / (height * 0.35));
        if (alpha < 0.02) continue;
        // Batch dots into brightness levels: one fill per level, not per dot.
        levels[Math.min(LEVELS - 1, Math.round(alpha * LEVELS))].rect(
          p.x,
          y,
          p.size,
          p.size,
        );
      }
      levels.forEach((path, i) => {
        ctx.globalAlpha = i / LEVELS;
        ctx.fill(path);
      });
      ctx.globalAlpha = 1;
    }
    // All lifecycle changes share one cancellable frame chain.
    function sync() {
      cancelAnimationFrame(frame);
      if (paused || !visible || document.hidden) return;
      const w = cv.clientWidth,
        h = cv.clientHeight,
        dpr = Math.min(2, devicePixelRatio || 1);
      if (!w || !h) return;
      if (w !== width || h !== height || scale !== dpr) build(w, h, dpr);
      last = -Infinity;
      draw(performance.now());
    }
    blend.current.redraw = () => {
      if (!motion || reduce.matches) sync();
    };
    const resize = new ResizeObserver(sync);
    const observer = new IntersectionObserver(([entry]) => {
      if (visible !== entry.isIntersecting) {
        visible = entry.isIntersecting;
        sync();
      }
    });
    resize.observe(cv);
    observer.observe(cv);
    reduce.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      reduce.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [motion, paused]);
  return <canvas className="field" aria-hidden="true" ref={ref} />;
}
