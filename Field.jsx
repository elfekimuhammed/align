import React, { useEffect, useRef, useState } from "react";

// The flowing dot field behind the page title.
//
// It used to be drawn on the page's own thread, 30 times a second: about
// 2,700 dots, each with four sines and an exp, then a canvas fill. That was
// most of the work the phone did while the app sat still, and it competed
// with taps and scrolling. Now the canvas is handed to a worker thread
// (OffscreenCanvas), which draws it on its own; the page thread only sends
// size, colour and run/stop messages. Browsers without OffscreenCanvas run
// the same program on the page thread.
//
// The sines are cheaper too: each dot's own phase is fixed, so
// sin(a + wt) = sin(a)cos(wt) + cos(a)sin(wt), with sin(a) and cos(a) worked
// out once per dot and sin(wt), cos(wt) once per frame. A frame costs a few
// multiplies and one exp per dot.

// Self-contained: its source text is what runs in the worker, so it must not
// use anything from outside its own body.
function program(scope) {
  const FADE = 4000,
    LEVELS = 16;
  let canvas,
    ctx,
    width = 0,
    height = 0,
    points = [],
    from = null,
    to = null,
    t0 = -Infinity,
    on = false,
    still = true,
    frame = 0,
    last = -Infinity;
  const raf =
    scope.requestAnimationFrame?.bind(scope) ||
    ((f) => setTimeout(() => f(performance.now()), 33));
  const caf = scope.cancelAnimationFrame?.bind(scope) || clearTimeout;

  function build(w, h, dpr) {
    width = w;
    height = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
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
        depth = 1 - z / 28,
        a = X * 0.28 + phase * 0.04,
        b = z * 0.18,
        c = X * 0.5 + z * 0.35,
        d = z * 0.17;
      points.push({
        x,
        X,
        sa: Math.sin(a),
        ca: Math.cos(a),
        sb: Math.sin(b),
        cb: Math.cos(b),
        sc: Math.sin(c),
        cc: Math.cos(c),
        sd: Math.sin(d),
        cd: Math.cos(d),
        projection: f / z,
        opacity: Math.pow(depth, 0.7),
        size: 0.9 + depth * 1.3,
      });
    }
  }
  function mix(now) {
    const k = Math.min(1, (now - t0) / FADE),
      e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    return to.map((c, i) =>
      c.map((v, j) => Math.round(from[i][j] + (v - from[i][j]) * e)),
    );
  }
  function draw(now) {
    if (on && !still) frame = raf(draw);
    // While the palette fades, draw at a lower rate so the page's own
    // crossfade has the graphics chip to itself.
    const fading = now - t0 < FADE + 800;
    if (now - last < (fading ? 48 : 32)) return;
    last = now;
    if (!width || !to) return;
    const t = still ? 8 : now / 1000;
    ctx.clearRect(0, 0, width, height);
    const sh = 0.5 + 0.5 * Math.sin(t * 0.06);
    const g = ctx.createLinearGradient(-width * sh, 0, width * (2 - sh), 0);
    const live = mix(now).map(([r, g2, b]) => `rgb(${r},${g2},${b})`);
    live.concat(live[0]).forEach((c, i) => g.addColorStop(i / live.length, c));
    ctx.fillStyle = g;
    // Once per frame instead of once per dot.
    const sA = Math.sin(t * 0.15),
      cA = Math.cos(t * 0.15),
      sB = Math.sin(t * 0.09),
      cB = Math.cos(t * 0.09),
      sC = Math.sin(t * 0.21),
      cC = Math.cos(t * 0.21),
      sD = Math.sin(t * 0.05),
      cD = Math.cos(t * 0.05);
    const levels = Array.from({ length: LEVELS }, () => new Path2D()),
      top = height * 0.08,
      fadeBand = height * 0.35;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      // sin(d + wt), sin(a + wt), cos(b - wt), sin(c + wt)
      const offset = p.X - 1.5 - (p.sd * cD + p.cd * sD) * 3.5;
      const h =
        0.5 * (p.sa * cA + p.ca * sA) * (p.cb * cB + p.sb * sB) +
        0.3 * (p.sc * cC + p.cc * sC) +
        0.65 * Math.exp((-offset * offset) / 5);
      const y = top + (1.25 - h) * p.projection;
      if (y < -2 || y > height) continue;
      const bright = Math.min(1, Math.max(0, (h + 0.5) / 1.6));
      const alpha =
        p.opacity *
        (0.08 + 0.8 * Math.pow(bright, 1.4)) *
        Math.min(1, (height - y) / fadeBand);
      if (alpha < 0.02) continue;
      // Batch dots into brightness levels: one fill per level, not per dot.
      levels[Math.min(LEVELS - 1, Math.round(alpha * LEVELS))].rect(
        p.x,
        y,
        p.size,
        p.size,
      );
    }
    for (let i = 1; i < LEVELS; i++) {
      ctx.globalAlpha = i / LEVELS;
      ctx.fill(levels[i]);
    }
    ctx.globalAlpha = 1;
  }
  function restart() {
    caf(frame);
    if (!on) return;
    last = -Infinity;
    draw(performance.now());
  }
  return function receive(m) {
    if (m.canvas) {
      canvas = m.canvas;
      ctx = canvas.getContext("2d");
    }
    if (!ctx) return;
    if (m.colors) {
      const now = performance.now(),
        fade = !!to && m.fade;
      // The first colours, or any colours while still, apply at once.
      from = fade ? mix(now) : m.colors;
      to = m.colors;
      t0 = fade ? now : -Infinity;
    }
    if (m.size) {
      const [w, h, dpr] = m.size;
      if (w && h) build(w, h, dpr);
    }
    if ("on" in m) {
      on = m.on;
      still = m.still;
    }
    restart();
  };
}

export const rgb = (hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
// Hand a canvas to a program in a worker of its own, or run the program on
// this thread where that isn't possible (or `here` asks for it).
const sources = new Map();
export function hand(name, program, cv, here, failed) {
  if (!here && cv.transferControlToOffscreen && typeof Worker === "function")
    try {
      if (!sources.has(program))
        sources.set(
          program,
          URL.createObjectURL(
            new Blob(
              [
                "const receive = (" +
                  program.toString() +
                  ")(self);\nonmessage = (e) => receive(e.data);",
              ],
              { type: "text/javascript" },
            ),
          ),
        );
      const worker = new Worker(sources.get(program), { name }),
        off = cv.transferControlToOffscreen();
      // If the worker can't run, draw on a fresh canvas on this thread.
      worker.onerror = () => {
        worker.terminate();
        failed();
      };
      worker.postMessage({ canvas: off }, [off]);
      return {
        send: (m) => worker.postMessage(m),
        stop: () => worker.terminate(),
      };
    } catch {
      // A canvas handed over can't be drawn here any more; only fall back
      // if the hand-over didn't happen.
    }
  const receive = program(window);
  receive({ canvas: cv });
  return { send: receive, stop: () => receive({ on: false, still: true }) };
}

export default function Field({ colors, motion, paused = false }) {
  const ref = useRef(),
    link = useRef(null),
    [here, setHere] = useState(false),
    key = colors.join();
  // One worker for the canvas's lifetime.
  useEffect(() => {
    const cv = ref.current,
      l = hand("dots", program, cv, here, () => setHere(true)),
      reduce = matchMedia("(prefers-reduced-motion: reduce)");
    link.current = {
      ...l,
      visible: true,
      size: "",
      motion: link.current?.motion ?? motion,
      paused: link.current?.paused ?? paused,
    };
    const size = () => {
      const w = cv.clientWidth,
        h = cv.clientHeight,
        dpr = Math.min(2, devicePixelRatio || 1),
        s = [w, h, dpr].join();
      if (!w || !h || s === link.current.size) return null;
      link.current.size = s;
      return [w, h, dpr];
    };
    link.current.sync = () => {
      const c = link.current;
      c.send({
        size: size(),
        on: !c.paused && c.visible && !document.hidden,
        still: !c.motion || reduce.matches,
      });
    };
    const resize = new ResizeObserver(() => link.current.sync());
    const observer = new IntersectionObserver(([entry]) => {
      link.current.visible = entry.isIntersecting;
      link.current.sync();
    });
    resize.observe(cv);
    observer.observe(cv);
    const sync = () => link.current.sync();
    reduce.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      l.stop();
      observer.disconnect();
      resize.disconnect();
      reduce.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here]);
  useEffect(() => {
    link.current.send({ colors: colors.map(rgb), fade: motion });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, here]);
  useEffect(() => {
    Object.assign(link.current, { motion, paused });
    link.current.sync();
  }, [motion, paused]);
  return <canvas key={+here} className="field" aria-hidden="true" ref={ref} />;
}
