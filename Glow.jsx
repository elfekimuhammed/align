import React, { useEffect, useRef, useState } from "react";
import { hand, rgb } from "./Field";

// The light behind the cards: two large, soft glows in the palette's colours,
// drifting slowly.
//
// They used to be two layers, each larger than the screen, that the graphics
// chip put together again 60 to 120 times a second for as long as the app was
// open, under everything else it had to draw. Now a worker draws them an
// eighth of the size, eight times a second, and the browser stretches the
// result: soft light looks the same, and between those frames the chip is
// free for scrolling and taps.

const SMALL = 8;

// Self-contained, like Field's: its source text is what runs in the worker.
function program(scope) {
  const FADE = 2400,
    // Between frames: eight a second is plenty for light this soft and slow,
    // more while one palette turns into the next.
    EVERY = 125,
    FADING = 80;
  let ctx,
    w = 0,
    h = 0,
    k = 1,
    from = null,
    to = null,
    t0 = -Infinity,
    on = false,
    still = true,
    timer = 0;
  const ease = (x) => x * x * (3 - 2 * x),
    // Back and forth between stops, easing into and out of each.
    swing = (t, secs, stops) => {
      let x = (t / secs) % 2;
      if (x > 1) x = 2 - x;
      let i = 0;
      while (i < stops.length - 2 && x > stops[i + 1][0]) i++;
      const [a, p] = stops[i],
        [b, q] = stops[i + 1],
        e = ease((x - a) / (b - a));
      return p.map((v, j) => v + (q[j] - v) * e);
    },
    PATH_A = [
      [0, [0, 0, 1]],
      [0.5, [34, 10, 1.2]],
      [1, [10, 40, 0.95]],
    ],
    PATH_B = [
      [0, [0, 0, 1]],
      [0.5, [-34, -14, 1.1]],
      [1, [-12, -44, 0.85]],
    ],
    // Each glow swells and fades on its own beat.
    GLARE = [
      [0, [0.25]],
      [0.45, [1]],
      [0.7, [0.55]],
      [1, [0.9]],
    ];
  function mix(now) {
    const x = ease(Math.min(1, (now - t0) / FADE));
    return to.map((c, i) => c.map((v, j) => from[i][j] + (v - from[i][j]) * x));
  }
  function glow(x, y, r, inner, a, outer, b) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r),
      css = (c, o) => `rgba(${c.map(Math.round).join()},${o})`;
    g.addColorStop(0, css(inner, a));
    g.addColorStop(0.55, css(outer, b));
    g.addColorStop(1, css(outer, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  function draw() {
    clearTimeout(timer);
    if (!w || !to) return;
    const now = performance.now(),
      t = still ? 6 : now / 1000,
      unit = Math.max(w, h) / 100,
      [c1, c2, c3] = mix(now),
      [ax, ay, as] = swing(t, 38, PATH_A),
      [bx, by, bs] = swing(t, 46, PATH_B),
      [a] = swing(t, 11, GLARE),
      [b] = swing(t + 6, 15, GLARE);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);
    glow(
      ax * unit,
      (20 + ay) * unit,
      70 * unit * as,
      c1,
      0.34 * a,
      c2,
      0.12 * a,
    );
    glow(
      w + (10 + bx) * unit,
      h + (20 + by) * unit,
      70 * unit * bs,
      c3,
      0.3 * b,
      c2,
      0.1 * b,
    );
    // The light stays out of the top of the screen, where the dots move.
    ctx.globalCompositeOperation = "destination-in";
    const g = ctx.createLinearGradient(0, 150 / k, 0, 420 / k);
    g.addColorStop(0, "rgba(0,0,0,0.18)");
    g.addColorStop(1, "#000");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    if (on && (!still || now - t0 < FADE))
      timer = setTimeout(draw, now - t0 < FADE ? FADING : EVERY);
  }
  return function receive(m) {
    if (m.canvas) ctx = m.canvas.getContext("2d");
    if (m.colors) {
      const now = performance.now(),
        fade = !!to && m.fade;
      from = fade ? mix(now) : m.colors;
      to = m.colors;
      t0 = fade ? now : -Infinity;
    }
    if (m.size) {
      [w, h, k] = m.size;
      ctx.canvas.width = w;
      ctx.canvas.height = h;
    }
    if ("on" in m) {
      on = m.on;
      still = m.still;
    }
    draw();
  };
}

export default function Glow({ colors, motion, paused }) {
  const ref = useRef(),
    link = useRef(null),
    [here, setHere] = useState(false);
  useEffect(() => {
    const cv = ref.current,
      l = (link.current = hand("glow", program, cv, here, () => setHere(true))),
      size = () => {
        const w = Math.ceil(cv.clientWidth / SMALL),
          h = Math.ceil(cv.clientHeight / SMALL);
        if (w && h) l.send({ size: [w, h, SMALL] });
      };
    const watch = new ResizeObserver(size);
    watch.observe(cv);
    return () => {
      l.stop();
      watch.disconnect();
    };
  }, [here]);
  useEffect(() => {
    link.current.send({ colors: colors.map(rgb), fade: motion });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colors.join(), here]);
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)"),
      sync = () =>
        link.current.send({
          on: !paused && !document.hidden,
          still: !motion || reduce.matches,
        });
    sync();
    reduce.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      reduce.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [motion, paused, here]);
  return (
    <canvas key={+here} className="backdrop" aria-hidden="true" ref={ref} />
  );
}
