import React, { useEffect, useRef } from "react";
// A slowly rolling landscape of light dots, tinted with the current palette.
export default function Field({ colors, motion }) {
  const ref = useRef();
  useEffect(() => {
    const cv = ref.current,
      ctx = cv.getContext("2d"),
      reduce = matchMedia("(prefers-reduced-motion: reduce)");
    if (!ctx) return;
    let frame,
      last = 0,
      W = 0,
      H = 0,
      pts = null;
    function build() {
      const D = Math.min(2, devicePixelRatio || 1);
      W = cv.clientWidth || 390;
      H = cv.clientHeight || 100;
      cv.width = W * D;
      cv.height = H * D;
      ctx.setTransform(D, 0, 0, D, 0, 0);
      const C = W < 700 ? 90 : 160,
        R = W < 700 ? 30 : 36;
      pts = Array.from({ length: C * R }, (_, k) => [
        ((k % C) + Math.random() * 0.9) / C,
        1.4 + Math.pow((Math.floor(k / C) + Math.random() * 0.9) / R, 1.3) * 26,
        Math.random() * 6.28,
      ]);
    }
    function draw(now) {
      const still = !motion || reduce.matches;
      if (!still) frame = requestAnimationFrame(draw);
      if (!still && now - last < 33) return;
      last = now;
      const t = still ? 8 : now / 1000,
        f = Math.max(W, 390) * 0.7,
        hz = H * 0.08,
        spread = (W / f) * 1.3;
      ctx.clearRect(0, 0, W, H);
      const sh = 0.5 + 0.5 * Math.sin(t * 0.06),
        g = ctx.createLinearGradient(-W * sh, 0, W * (2 - sh), 0);
      colors.concat(colors[0]).forEach((c, i) => g.addColorStop(i / 3, c));
      ctx.fillStyle = g;
      for (const [u, z, s] of pts) {
        const X = (u - 0.5) * z * spread;
        const h =
          0.5 *
            Math.sin(X * 0.28 + t * 0.15 + s * 0.04) *
            Math.cos(z * 0.18 - t * 0.09) +
          0.3 * Math.sin(X * 0.5 + z * 0.35 + t * 0.21) +
          0.65 *
            Math.exp(
              -Math.pow(X - 1.5 - Math.sin(z * 0.17 + t * 0.05) * 3.5, 2) / 5,
            );
        const x = W / 2 + (X * f) / z,
          y = hz + ((1.25 - h) * f) / z;
        if (x < -2 || x > W + 2 || y < -2 || y > H + 2) continue;
        const depth = 1 - z / 28,
          bright = Math.min(1, Math.max(0, (h + 0.5) / 1.6)),
          a =
            Math.pow(depth, 0.7) *
            (0.08 + 0.8 * Math.pow(bright, 1.4)) *
            Math.min(1, (H - y) / (H * 0.35));
        if (a < 0.02) continue;
        ctx.globalAlpha = Math.round(a * 7) / 7;
        const size = 0.9 + depth * 1.3;
        ctx.fillRect(x, y, size, size);
      }
      ctx.globalAlpha = 1;
    }
    build();
    draw(0);
    const resize = () => {
      build();
      draw(performance.now());
    };
    addEventListener("resize", resize);
    reduce.addEventListener?.("change", resize);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("resize", resize);
      reduce.removeEventListener?.("change", resize);
    };
  }, [colors.join(), motion]);
  return <canvas className="field" aria-hidden="true" ref={ref} />;
}
