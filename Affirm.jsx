import React, { useEffect, useRef, useState } from "react";
import Field from "./Field";
import { colorOf } from "./colors";

const num = (x) => String(x + 1).padStart(2, "0");
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- light posters ----------

// A small seeded random, so one opening keeps the same shapes throughout.
const rng = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const rgb = (hex) => {
  const h = hex.replace("#", ""),
    v = parseInt(h.length === 3 ? [...h].map((c) => c + c).join("") : h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
// Colour along a ribbon, through the given stops.
const along = (stops, t) => {
  const k = Math.min(stops.length - 1.0001, t * (stops.length - 1)),
    i = Math.floor(k);
  return mix(stops[i], stops[i + 1], k - i);
};

// The light's path over time: given a seeded random, returns a function of
// time (s) giving points in 0..1 of the poster's width and height. Each part
// of the path sways on its own slow rhythm, so the light never repeats.
function shapeOf(kind, r) {
  const sway = () => ({
    a: 0.02 + r() * 0.04,
    w: 0.15 + r() * 0.25,
    p: r() * 6,
  });
  const wob = (s, t) => s.a * Math.sin(t * s.w + s.p);
  if (kind === "ring") {
    const cy = 0.32,
      rad = 0.37 + r() * 0.05,
      s1 = sway(),
      s2 = sway();
    return (t) => {
      const pts = [],
        rr = rad + wob(s1, t) * 0.6,
        sq = 1 + wob(s2, t) * 1.5;
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2 - Math.PI / 2;
        pts.push([
          0.5 + Math.cos(a) * rr * sq,
          cy + (Math.sin(a) * rr * 390) / 844 / sq,
        ]);
      }
      return pts;
    };
  }
  if (kind === "arc") {
    const left = r() < 0.5,
      cx = left ? -0.1 - r() * 0.2 : 1.1 + r() * 0.2,
      cy = 0.45 + r() * 0.2,
      rad = 0.85 + r() * 0.3,
      s1 = sway(),
      s2 = sway(),
      s3 = sway();
    return (t) => {
      const pts = [],
        x0 = cx + wob(s1, t) * 2,
        y0 = cy + wob(s2, t),
        rr = rad + wob(s3, t) * 2,
        a0 = left ? -1.3 : Math.PI - 1.1,
        a1 = left ? 1.1 : Math.PI + 1.3;
      for (let i = 0; i <= 80; i++) {
        const a = a0 + ((a1 - a0) * i) / 80;
        pts.push([x0 + Math.cos(a) * rr, y0 + (Math.sin(a) * rr * 390) / 844]);
      }
      return pts;
    };
  }
  if (kind === "wave") {
    const y = 0.42 + r() * 0.25,
      amp = 0.07 + r() * 0.06,
      f = 0.9 + r() * 1.1,
      ph = r() * 6,
      dir = r() < 0.5 ? -1 : 1,
      s1 = sway();
    return (t) => {
      const pts = [];
      for (let i = 0; i <= 80; i++) {
        const x = -0.15 + (1.3 * i) / 80;
        pts.push([
          x,
          y +
            wob(s1, t) +
            Math.sin(x * f * Math.PI * 2 + ph + dir * t * 0.35) *
              (amp + wob(s1, t * 0.7) * 0.6),
        ]);
      }
      return pts;
    };
  }
  // A flowing ribbon: a smooth curve through a few swaying points.
  const n = 5,
    flip = r() < 0.5,
    ctrl = [];
  for (let i = 0; i < n; i++)
    ctrl.push({
      x: i % 2 ? 0.62 + r() * 0.35 : 0.05 + r() * 0.35,
      y: -0.08 + (1.16 * i) / (n - 1) + (r() - 0.5) * 0.06,
      sx: sway(),
      sy: sway(),
    });
  return (t) => {
    const c = ctrl.map((k) => {
        const x = k.x + wob(k.sx, t) * 2.2;
        return [flip ? 1 - x : x, k.y + wob(k.sy, t)];
      }),
      pts = [];
    for (let i = 0; i < n - 1; i++) {
      const p0 = c[Math.max(0, i - 1)],
        p1 = c[i],
        p2 = c[i + 1],
        p3 = c[Math.min(n - 1, i + 2)];
      for (let k = 0; k < 20; k++) {
        const u = k / 20,
          u2 = u * u,
          u3 = u2 * u;
        pts.push(
          [0, 1].map(
            (j) =>
              0.5 *
              (2 * p1[j] +
                (-p0[j] + p2[j]) * u +
                (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u2 +
                (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * u3),
          ),
        );
      }
    }
    pts.push(c[n - 1]);
    return pts;
  };
}

// Templates: where the words sit, the shape of the light, and the box the
// light must stay in (x0, y0, x1, y1 in 0..1 of the screen), so the two never
// meet. Over the words the light also dims a little (hush: x, y, radius).
const TEMPLATES = {
  // Words low on the page; a ribbon flowing through the top.
  "low-flow": {
    layout: "low",
    kind: "flow",
    box: [-0.05, -0.08, 1.05, 0.56],
    hush: [[0.35, 0.8, 0.6]],
  },
  // Words low; a great arc sweeping across the top.
  "low-arc": {
    layout: "low",
    kind: "arc",
    box: [-0.1, -0.12, 1.1, 0.58],
    hush: [[0.35, 0.8, 0.6]],
  },
  // Words high; a wave rolling through the lower half.
  "high-wave": {
    layout: "high",
    kind: "wave",
    box: [-0.05, 0.38, 1.05, 1.02],
    hush: [[0.35, 0.2, 0.6]],
  },
  // Words high; a ribbon rising through the lower half.
  "high-flow": {
    layout: "high",
    kind: "flow",
    box: [-0.05, 0.4, 1.05, 1.1],
    hush: [[0.35, 0.2, 0.6]],
  },
  // The name standing up the left side; an arc on the right.
  "side-arc": {
    layout: "side",
    kind: "arc",
    box: [0.36, 0.16, 1.25, 1.08],
    hush: [
      [0.12, 0.7, 0.36],
      [0.3, 0.11, 0.4],
    ],
  },
  // The name up the left side; a ribbon down the right.
  "side-flow": {
    layout: "side",
    kind: "flow",
    box: [0.38, 0.14, 1.05, 1.08],
    hush: [
      [0.12, 0.7, 0.36],
      [0.3, 0.11, 0.4],
    ],
  },
  // A ring of light with the words inside it.
  ring: {
    layout: "ring",
    kind: "ring",
    box: [0, 0, 1, 1],
    hush: [[0.5, 0.32, 0.26]],
  },
};
const PICKS = Object.keys(TEMPLATES),
  // The last card lists every tenet low on the page.
  ENDS = ["low-flow", "low-arc"],
  // Extra colours the light may borrow, and deep grounds to set it on.
  EXTRA = ["#7b4dff", "#ff4fd8", "#3de0ff", "#3d5bff", "#ff8a5b"].map(rgb),
  GROUNDS = ["#040a24", "#0b0626", "#031a22", "#12061c", "#020b1f"].map(rgb);

// Set up one poster: its canvas and its moving path. The light is stamped
// along the path from soft, pre-blurred dots, so a frame needs no blur and
// costs a few hundred small copies on a canvas a fifth of the screen's size.
const SPRITE = 48,
  TINTS = 24;
function sprites(cyc) {
  return Array.from({ length: TINTS }, (_, i) => {
    const c = along(cyc, i / TINTS),
      cv = document.createElement("canvas");
    cv.width = cv.height = SPRITE;
    const g = cv.getContext("2d"),
      h = SPRITE / 2,
      grad = g.createRadialGradient(h, h, 0, h, h, h);
    grad.addColorStop(0, css(c, 1));
    grad.addColorStop(0.35, css(c, 0.55));
    grad.addColorStop(0.7, css(c, 0.14));
    grad.addColorStop(1, css(c, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, SPRITE, SPRITE);
    return cv;
  });
}
function poster(canvas, look) {
  const { kind, stops, seed, box, hush: zones, ground: deep, flow } = look;
  const r = rng(seed),
    S = 0.2,
    W = Math.round(innerWidth * S),
    H = Math.round(innerHeight * S),
    shape = shapeOf(kind, r),
    // The light's path, fitted into its box so it never crosses the words.
    path = (t) =>
      shape(t).map(([x, y]) => [
        box[0] + x * (box[2] - box[0]),
        box[1] + y * (box[3] - box[1]),
      ]),
    ring = kind === "ring",
    dots = sprites([...stops, stops[0]]);
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  const ground = g.createLinearGradient(0, 0, W * 0.3, H);
  ground.addColorStop(0, css(mix(deep, stops[1], 0.06)));
  ground.addColorStop(1, css(mix(deep, stops[0], 0.24)));
  const v = g.createRadialGradient(
    W / 2,
    H / 2,
    H * 0.25,
    W / 2,
    H / 2,
    H * 0.75,
  );
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.45)");
  const hush = zones.map(([x, y, rad]) => {
    const h = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, rad * W);
    h.addColorStop(0, "rgba(3,6,20,0.62)");
    h.addColorStop(1, "rgba(3,6,20,0)");
    return h;
  });
  // Wide glow, body, bright core: radius (of the width) and strength.
  const passes = ring
    ? [
        [0.24, 0.03, 3],
        [0.05, 0.13, 1],
      ]
    : [
        [0.5, 0.03, 3],
        [0.2, 0.045, 2],
        [0.08, 0.06, 1],
      ];
  return (time) => {
    // Fill in the path so the dots overlap into one smooth band.
    const raw = path(time),
      pts = [],
      shift = time * flow;
    for (let i = 1; i < raw.length; i++)
      for (let k = 0; k < 3; k++) {
        const u = k / 3;
        pts.push([
          raw[i - 1][0] + (raw[i][0] - raw[i - 1][0]) * u,
          raw[i - 1][1] + (raw[i][1] - raw[i - 1][1]) * u,
        ]);
      }
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.fillStyle = ground;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "lighter";
    for (const [rad, alpha, step] of passes) {
      g.globalAlpha = alpha;
      for (let i = 0; i < pts.length; i += step) {
        const t = i / (pts.length - 1),
          swell = ring ? 1 : 0.35 + 0.65 * Math.sin(Math.PI * t),
          d = rad * W * swell * 2,
          k = Math.floor(((((t * 0.8 + shift) % 1) + 1) % 1) * TINTS) % TINTS;
        g.drawImage(
          dots[k],
          pts[i][0] * W - d / 2,
          pts[i][1] * H - d / 2,
          d,
          d,
        );
      }
    }
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
    for (const h of hush) {
      g.fillStyle = h;
      g.fillRect(0, 0, W, H);
    }
  };
}

// One poster's light. While it is the one showing (and while it fades out)
// it moves at about 30 frames a second; otherwise it holds still.
function Light({ look, on, motion, cls }) {
  const ref = useRef(null);
  useEffect(() => {
    const draw = poster(ref.current, look),
      clock = () => performance.now() / 1000;
    draw(clock());
    if (!motion) return;
    const until = on ? Infinity : performance.now() + 1600;
    let id,
      last = 0;
    const loop = (now) => {
      if (now > until) return;
      if (now - last > 40 && !document.hidden) {
        last = now;
        draw(now / 1000);
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [look, on, motion]);
  return <canvas ref={ref} className={"light " + cls} aria-hidden="true" />;
}

// How one poster gives way to the next, picked at random each time and never
// one of the last few: an iris from the tap, a sweep of light, a zoom
// through, blinds, a glitch, doors splitting open, a flash, a push, ripples,
// a radar arm or a twist. Each also draws its own angle, size, direction and
// pace, so no two moves look alike.
const FX = [
  "iris",
  "sweep",
  "zoom",
  "blinds",
  "glitch",
  "split",
  "flash",
  "push",
  "ripple",
  "radar",
  "twist",
];
const FX_MS = 1900;
const GLOW = { sweep: 1, split: 1, flash: 1, radar: 1 };
function fxVars(r = Math.random) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const [dx, dy] = pick([
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]),
    zs = pick([0.55, 1.8]),
    open = r() < 0.5;
  return {
    "--fa": pick([0, 45, 90, 135, 180, 225, 270, 315]) + "deg",
    "--fs": (5 + r() * 9).toFixed(1) + "vmax",
    "--ft": (0.85 + r() * 0.35).toFixed(2),
    "--fh": pick([-140, -90, 60, 120, 170]) + "deg",
    "--dx": String(dx),
    "--dy": String(dy),
    "--rot": ((r() < 0.5 ? -1 : 1) * (8 + r() * 14)).toFixed(1) + "deg",
    "--zs": String(zs),
    "--zo": zs < 1 ? "1.9" : "0.6",
    "--sx": open ? "1" : "0",
    "--sy": open ? "0" : "1",
    "--sa": open ? "90deg" : "180deg",
  };
}

// Affirmations as a run of posters: each tenet's light, a soft ribbon, arc,
// ring or wave in its colour and the palette's, blurred wide over a deep
// ground with grain, and its words set like a poster. The shapes, their
// order and the type's layout are drawn again each time it opens.
export function Affirm({ db, colors, close, checkIn }) {
  const tenets = db.tenets.filter((t) => !t.archived),
    n = tenets.length,
    [shown, setShown] = useState(0),
    [seed] = useState(() => 1 + Math.floor(Math.random() * 1e6)),
    done = shown > n,
    t = shown > 0 && !done ? tenets[shown - 1] : null,
    motion = db.motion && !still();
  // One look per poster: intro, each tenet, then all together. Each takes a
  // template at random (never the same twice running) and random colours
  // around its tenet's own, which stays in the middle of the light.
  const [looks] = useState(() => {
    const r = rng(seed),
      pick = (xs) => xs[Math.floor(r() * xs.length)],
      pal = colors.map(rgb),
      out = [];
    let last = null;
    for (let i = 0; i <= n + 1; i++) {
      const x = i > 0 && i <= n ? tenets[i - 1] : null,
        tone = x ? rgb(colorOf(db, x.id)) : pick(pal),
        others = [...pal, ...EXTRA].filter((c) => c.join() !== tone.join());
      let name;
      do name = pick(i > n ? ENDS : PICKS);
      while (name === last);
      last = name;
      out.push({
        ...TEMPLATES[name],
        tone,
        stops: [pick(others), tone, pick(others)],
        ground: pick(GROUNDS),
        // The colours flow along the light at a random speed and direction.
        flow: (r() < 0.5 ? -1 : 1) * (0.03 + r() * 0.05),
        seed: Math.floor(r() * 1e6) + 1,
      });
    }
    return out;
  });
  const look = looks[Math.min(shown, n + 1)];
  // The card being left, and how: kept on screen while the new one arrives.
  const [leaving, setLeaving] = useState(null);
  const recent = useRef([]);
  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => setLeaving(null), FX_MS);
    return () => clearTimeout(id);
  }, [leaving]);
  const advance = (e) => {
    if (done) return;
    const x = e?.clientX ? (e.clientX / innerWidth) * 100 : 50,
      y = e?.clientY ? (e.clientY / innerHeight) * 100 : 60;
    const pool = FX.filter((f) => !recent.current.includes(f)),
      fx = pool[Math.floor(Math.random() * pool.length)];
    recent.current = [fx, ...recent.current].slice(0, 4);
    setLeaving(motion ? { from: shown, fx, x, y, vars: fxVars() } : null);
    setShown(shown + 1);
    navigator.vibrate?.(12);
  };
  const at = Math.min(shown, n + 1),
    fx = leaving?.fx;
  // The words of one card.
  const words = (i) => {
    const x = i > 0 && i <= n ? tenets[i - 1] : null;
    if (i === 0)
      return (
        <>
          <small className="kicker">Affirmations · {n} tenets</small>
          <h2>{db.persona || "Read slowly"}</h2>
          <p>Let each one land.</p>
        </>
      );
    if (x)
      return (
        <>
          <h2>{x.name}</h2>
          {x.detail && <p>{x.detail}</p>}
        </>
      );
    return (
      <>
        <h2>{db.persona || "Aligned"}</h2>
        <ul>
          {tenets.map((y, k) => (
            <li key={y.id} style={{ "--k": k }}>
              {y.name}
            </li>
          ))}
        </ul>
        <button
          className="primary"
          onClick={(e) => {
            e.stopPropagation();
            checkIn();
          }}
        >
          Start check-in
        </button>
      </>
    );
  };

  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") close();
      else if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") {
        e.preventDefault();
        advance();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  return (
    <div
      className={
        "affirm poster" + (done ? " complete" : "") + (motion ? "" : " still")
      }
      role="dialog"
      aria-modal="true"
      aria-label="Affirmations"
      style={{
        "--tone": css(look.tone),
        "--ox": (leaving?.x ?? 50) + "%",
        "--oy": (leaving?.y ?? 60) + "%",
        ...leaving?.vars,
      }}
    >
      <div className="lights">
        {looks.map((l, i) => (
          <Light
            key={i}
            look={l}
            on={i === at}
            motion={motion}
            cls={
              i === at
                ? "on" + (fx ? " in-" + fx : "")
                : leaving && i === leaving.from
                  ? "was out-" + fx
                  : ""
            }
          />
        ))}
        {GLOW[fx] && <i className={"fx-glow g-" + fx} key={"g" + shown} />}
        {fx === "iris" && <i className="fx-ring" key={"r" + shown} />}
      </div>
      <i className="grain" aria-hidden="true" />
      <div className="aff-progress" aria-hidden="true">
        {tenets.map((x, i) => (
          <i key={x.id} data-on={i < shown ? "" : undefined} />
        ))}
      </div>
      <div className="affirm-top">
        <small>
          {t ? `Tenet ${num(shown - 1)} — ${num(n - 1)}` : db.name || "ALIGN"}
        </small>
        <button aria-label="Close affirmations" onClick={close}>
          ✕
        </button>
      </div>
      {leaving && (
        <div
          className={"words leaving " + looks[leaving.from].layout}
          key={"out" + leaving.from}
          aria-hidden="true"
        >
          {words(leaving.from)}
        </div>
      )}
      <div
        className={"words " + look.layout + (fx ? " after-" + fx : "")}
        key={shown}
        onClick={advance}
      >
        {words(shown)}
      </div>
      {!done && (
        <>
          <button className="affirm-tap" onClick={(e) => advance(e)}>
            {shown ? "Next" : "Begin"} <i aria-hidden="true" />
          </button>
          <button className="aff-skip" onClick={checkIn}>
            Skip
          </button>
        </>
      )}
    </div>
  );
}

// First launch: ask what to call the person. Skipping stores an empty name.
export function Welcome({ logo, colors, motion, save }) {
  const [name, setName] = useState("");
  return (
    <div
      className="affirm welcome"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome"
    >
      <Field colors={colors} motion={motion} />
      <form
        className="affirm-stage"
        onSubmit={(e) => {
          e.preventDefault();
          save(name.trim());
        }}
      >
        <div className="affirm-card">
          <img src={logo} alt="" className="welcome-mark" />
          <small>Welcome to ALIGN</small>
          <h2>What should we call you?</h2>
          <input
            autoFocus
            aria-label="Your name"
            placeholder="Your name"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="row">
            <button type="button" className="quiet" onClick={() => save("")}>
              Skip
            </button>
            <button className="primary" disabled={!name.trim()}>
              Continue
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
