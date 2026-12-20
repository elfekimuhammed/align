import React, { useEffect, useRef, useState } from "react";
import Field from "./Field";
import { colorOf } from "./colors";
import { createLight, rgb, rng } from "./Light";

const num = (x) => String(x + 1).padStart(2, "0");
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// ---------- light posters ----------

// Templates: where the words sit, the shape of the light, and the box the
// light must stay in (x0, y0, x1, y1 in 0..1 of the screen), so the two never
// meet. Over the words the light also dims a little (hush: x, y, radius).
export const TEMPLATES = {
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

// One look per poster: intro, each tenet, then all together. Each takes a
// template at random (never the same twice running) and random colours
// around its tenet's own.
function looksFor(db, tenets, colors, seed) {
  const n = tenets.length,
    r = rng(seed),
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
}

// ---------- words ----------

// Letters, as a reader sees them (an accent or emoji stays whole).
const graphemes = (s) =>
  typeof Intl.Segmenter === "function"
    ? Array.from(
        new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s),
        (g) => g.segment,
      )
    : [...s];
// Scripts whose letters stand apart; joined scripts such as Arabic arrive
// word by word instead, so their letters stay joined.
const APART =
  /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{P}\p{S}\s]*$/u;
// The longest word of a name, in letters: names are sized so no word breaks.
const longest = (s) =>
  Math.max(1, ...s.split(/\s+/).map((w) => graphemes(w).length));

// Text that arrives a piece at a time: a name letter by letter, a line word
// by word. Screen readers get the plain text.
function Split({ text, letters, quiet }) {
  const parts = text.split(/(\s+)/).filter(Boolean),
    each = letters && APART.test(text),
    count = each
      ? graphemes(text.replace(/\s+/g, "")).length
      : parts.filter((w) => w.trim()).length;
  let i = 0;
  return (
    <>
      {!quiet && <span className="sr">{text}</span>}
      <span
        aria-hidden="true"
        style={{ "--st": Math.min(each ? 38 : 55, 560 / count) + "ms" }}
      >
        {parts.map((w, k) =>
          !w.trim() ? (
            " "
          ) : each ? (
            <span key={k} className="wd">
              {graphemes(w).map((ch, j) => (
                <span key={j} className="ch" style={{ "--i": i++ }}>
                  {ch}
                </span>
              ))}
            </span>
          ) : (
            <span key={k} className="w" style={{ "--i": i++ }}>
              {w}
            </span>
          ),
        )}
      </span>
    </>
  );
}

// Affirmations as a run of posters: each tenet's light, a soft ribbon, arc,
// ring or wave in its colour and the palette's, over a deep ground with
// grain, and its words set like a poster. The shapes, their order and the
// type's layout are drawn again each time it opens. Moving on, the light
// pours, spreads, blooms, drifts, turns or washes into the next poster
// (Light.js), and the words follow it in.
export function Affirm({ db, colors, close, checkIn }) {
  const tenets = db.tenets.filter((t) => !t.archived),
    n = tenets.length,
    [shown, setShown] = useState(0),
    [looks] = useState(() =>
      looksFor(db, tenets, colors, 1 + Math.floor(Math.random() * 1e6)),
    ),
    done = shown > n,
    t = shown > 0 && !done ? tenets[shown - 1] : null,
    motion = db.motion && !still(),
    at = Math.min(shown, n + 1),
    look = looks[at];
  // The light, or soft gradients if this device cannot draw it.
  const canvas = useRef(null),
    light = useRef(null),
    [flat, setFlat] = useState(false);
  useEffect(() => {
    const l = createLight(canvas.current, looks, {
      motion,
      fail: () => setFlat(true),
    });
    if (!l) setFlat(true);
    light.current = l;
    return () => l?.destroy();
    // The posters are drawn once per opening.
  }, []);
  // The words being left, kept a moment as they dissolve; and when the new
  // ones should start to arrive (ms), so they ride in on the light's move.
  const [leaving, setLeaving] = useState(null),
    [delay, setDelay] = useState(motion ? 650 : 0),
    [closing, setClosing] = useState(false);
  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => setLeaving(null), 800);
    return () => clearTimeout(id);
  }, [leaving]);
  const advance = (e) => {
    if (done || closing) return;
    const cue = light.current?.go(Math.min(shown + 1, n + 1), {
      x: e?.clientX ? e.clientX / innerWidth : 0.5,
      y: e?.clientY ? e.clientY / innerHeight : 0.6,
    }) || { ms: motion ? 1000 : 0 };
    setLeaving(motion ? { from: shown } : null);
    setDelay(motion ? Math.round(180 + cue.ms * 0.22) : 0);
    setShown(shown + 1);
    navigator.vibrate?.(12);
  };
  // Leaving fades the posters out first.
  const leave = (fn) => {
    if (closing) return;
    if (!motion) return fn();
    setClosing(true);
    setTimeout(fn, 340);
  };
  // The words of one card.
  const words = (i, quiet) => {
    const x = i > 0 && i <= n ? tenets[i - 1] : null,
      name = (s) => (
        <h2 style={{ "--len": longest(s) }}>
          <Split text={s} letters quiet={quiet} />
        </h2>
      );
    if (i === 0)
      return (
        <>
          <small className="kicker">Affirmations · {n} tenets</small>
          {name(db.persona || "Read slowly")}
          <p>
            <Split text="Let each one land." quiet={quiet} />
          </p>
        </>
      );
    if (x)
      return (
        <>
          {name(x.name)}
          {x.detail && (
            <p>
              <Split text={x.detail} quiet={quiet} />
            </p>
          )}
        </>
      );
    return (
      <>
        {name(db.persona || "Aligned")}
        <ul>
          {tenets.map((y, k) => (
            <li key={y.id} style={{ "--k": k }}>
              {y.name}
            </li>
          ))}
        </ul>
        <button
          className="aff-go"
          onClick={(e) => {
            e.stopPropagation();
            leave(checkIn);
          }}
        >
          Start check-in
        </button>
      </>
    );
  };

  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") leave(close);
      else if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") {
        e.preventDefault();
        advance();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  const glow = (l) => ({
    "--l1": css(l.stops[0]),
    "--l2": css(l.tone),
    "--g0": css(l.ground),
    "--g1": css(l.stops[2], 0.35),
    "--fx": ((l.box[0] + l.box[2]) / 2) * 100 + "%",
    "--fy": ((l.box[1] + l.box[3]) / 2) * 100 + "%",
  });
  return (
    <div
      className={
        "affirm poster" +
        (done ? " complete" : "") +
        (motion ? "" : " still") +
        (closing ? " closing" : "")
      }
      role="dialog"
      aria-modal="true"
      aria-label="Affirmations"
      style={{ "--tone": css(look.tone), "--wd": delay + "ms" }}
    >
      <div className={"lights" + (flat ? " flat" : "")}>
        <canvas ref={canvas} aria-hidden="true" />
        {flat && (
          <>
            {leaving && (
              <i key={"f" + leaving.from} style={glow(looks[leaving.from])} />
            )}
            <i key={"f" + at} className="on" style={glow(look)} />
          </>
        )}
      </div>
      {flat && <i className="grain" aria-hidden="true" />}
      <div className="aff-progress" aria-hidden="true">
        {tenets.map((x, i) => (
          <i key={x.id} data-on={i < shown ? "" : undefined} />
        ))}
      </div>
      <div className="affirm-top">
        <small key={shown}>
          {t ? `Tenet ${num(shown - 1)} — ${num(n - 1)}` : db.name || "ALIGN"}
        </small>
        <button aria-label="Close affirmations" onClick={() => leave(close)}>
          ✕
        </button>
      </div>
      {leaving && (
        <div
          className={"words leaving " + looks[leaving.from].layout}
          key={"out" + leaving.from}
          aria-hidden="true"
        >
          {words(leaving.from, true)}
        </div>
      )}
      <div className={"words " + look.layout} key={shown} onClick={advance}>
        {words(shown)}
      </div>
      {!done && (
        <>
          <button className="affirm-tap" onClick={(e) => advance(e)}>
            {shown ? "Next" : "Begin"} <i aria-hidden="true" />
          </button>
          <button className="aff-skip" onClick={() => leave(checkIn)}>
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
