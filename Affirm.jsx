import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import Field from "./Field";
import { proof } from "./model";
import { getStage } from "./Stage";
import {
  APART,
  LAYOUTS,
  TYPES,
  fitLine,
  fitText,
  graphemes,
  lineOf,
  looksFor,
  prime,
  rounds,
  setCase,
} from "./posters";

const num = (x) => String(x + 1).padStart(2, "0");
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// ---------- words ----------

// Text that arrives a piece at a time: a name letter by letter (--i of --c),
// a line a few words at a time. Only opacity and movement animate, so it all
// runs on the graphics chip. Screen readers get the plain text.
const jitter = (i, k) => (((i + 3) * 7919 * k) % 100) / 100 - 0.5;
const Split = memo(function Split({ text, letters }) {
  const parts = text.split(/\s+/).filter(Boolean);
  if (letters) {
    const count = graphemes(text.replace(/\s+/g, "")).length;
    let i = 0;
    return (
      <span
        aria-hidden="true"
        className="set"
        style={{ "--st": Math.min(34, 320 / count) + "ms" }}
      >
        {parts.map((w, k) => (
          <React.Fragment key={k}>
            {k > 0 && " "}
            <span className="wd">
              {graphemes(w).map((ch, j) => (
                <span
                  key={j}
                  className="ch"
                  style={{
                    "--i": i,
                    "--m": i++ - (count - 1) / 2,
                    "--x": jitter(i, 3),
                    "--y": jitter(i, 7),
                  }}
                >
                  {ch}
                </span>
              ))}
            </span>
          </React.Fragment>
        ))}
      </span>
    );
  }
  // A long line arrives in at most a dozen pieces.
  const size = Math.ceil(parts.length / 12),
    chunks = [];
  for (let i = 0; i < parts.length; i += size)
    chunks.push(parts.slice(i, i + size));
  return (
    <span
      aria-hidden="true"
      className="set"
      style={{ "--st": Math.min(45, 330 / chunks.length) + "ms" }}
    >
      {chunks.map((c, i) => (
        <React.Fragment key={i}>
          {i > 0 && " "}
          {c.map((w, j) => (
            <React.Fragment key={j}>
              {j > 0 && " "}
              <span className="w" style={{ "--i": i }}>
                {w}
              </span>
            </React.Fragment>
          ))}
        </React.Fragment>
      ))}
    </span>
  );
});

// One poster's words, set in its face and placement (posters.js).
export const Words = memo(function Words({
  look,
  name,
  line,
  kicker,
  proof,
  W,
  H,
  leaving,
}) {
  const t = TYPES[look.type],
    l = LAYOUTS[look.layout],
    face = lineOf(look),
    split = APART.test(name) && !t.whole,
    [, again] = useState(0);
  // The faces are nearly always unpacked by now (prime); if not, set the
  // words again once they are.
  useEffect(() => {
    let on = true;
    prime(look).then(() => on && again(1));
    return () => (on = false);
  }, []);
  const unit = Math.min(W, H * 0.62),
    inner = W - 56,
    text = l.down ? name.toLocaleUpperCase() : setCase(name, t),
    max = l.max * unit * (t.max || 1),
    n = graphemes(text).length;
  const below = fitLine(line, face, inner),
    // What is left of the shared stretch once the line has its place.
    room = l.from
      ? (l.to ? l.to * H : H - 122) -
        l.from * H -
        below.tall -
        (kicker || proof ? 30 : 0)
      : H,
    high = Math.max(34, Math.min(l.h * H, room / (l.rows || 1)));
  let size,
    wide = (l.up ? 1 : l.w) * inner;
  if (look.layout === "quote")
    size = fitText(line, face, {
      w: inner,
      h: H * (1 - l.from) - 122 - 30,
      max,
      min: 18,
    });
  else if (l.down) size = Math.min(max, (l.h * H) / (n * 0.98));
  else
    size = fitText(text, t, {
      w: l.up ? Math.min(l.w * H, H - 250 - below.tall) : wide,
      h: l.up ? l.h * W : high,
      max,
      one: l.one,
      split,
    });
  // Each letter a third of its height below the last.
  if (look.layout === "stairs")
    size = Math.min(size, (l.h * H) / ((n - 1) * 0.36 + 1));
  const vars = {
      "--tone": css(look.tone),
      "--vh": H / 100 + "px",
      "--n": n,
      "--f": `"${t.f}"`,
      "--w": t.w,
      "--s": t.s || "normal",
      "--ls": t.ls + "em",
      "--lh": t.lh,
      "--fs": size.toFixed(1) + "px",
      "--pf": `"${face.f}"`,
      "--pw": face.w,
      "--ps": face.s,
      "--plh": face.lh,
      "--pz": below.px + "px",
      "--pm": below.wide + "px",
      "--mw":
        l.one || l.down || look.layout === "quote" ? "none" : wide + 2 + "px",
    },
    title = (
      <h2 dir="auto">
        <span className="sr">{name}</span>
        <Split text={text} letters={split} />
      </h2>
    ),
    under = line && (
      <p dir="auto">
        <span className="sr">{line}</span>
        <Split text={line} />
      </p>
    ),
    // The orbit has no room to say more.
    said = kicker || (look.layout !== "orbit" && proof),
    head = said && <small className="kicker">{said}</small>;
  let body;
  if (look.layout === "quote")
    // The line speaks; the name signs it.
    body = (
      <>
        <small className="kicker">{kicker || name}</small>
        <h2 className="say" dir="auto">
          <span className="sr">{line}</span>
          <Split text={line} />
        </h2>
      </>
    );
  else if (look.layout === "echo")
    body = (
      <>
        {head}
        <div className="echoes">
          {[-2, -1, 0, 1, 2].map((k) =>
            k ? (
              <b key={k} aria-hidden="true" style={{ "--k": k }}>
                {text}
              </b>
            ) : (
              <React.Fragment key={k}>{title}</React.Fragment>
            ),
          )}
        </div>
        {under}
      </>
    );
  else if (look.layout === "marquee") {
    // The name runs across in one band, twice over so it loops unseen.
    const times = Math.max(2, Math.ceil((W * 1.2) / (size * n * 0.5)));
    body = (
      <>
        {head}
        <h2 className="band">
          <span className="sr">{name}</span>
          <span
            className="run"
            aria-hidden="true"
            style={{ "--t": Math.round((times * size * n * 0.62) / 46) + "s" }}
          >
            {Array.from({ length: times * 2 }, (_, i) => (
              <b key={i} data-hollow={i % 2 || undefined}>
                {text}
              </b>
            ))}
          </span>
        </h2>
        {under}
      </>
    );
  } else if (look.layout === "arch") {
    // The name follows the rim of light, a little above it.
    const R = 1.11 * W,
      top = look.at[1] * H - 0.085 * W,
      id = "arch" + look.seed;
    body = (
      <>
        <h2 className="curve">
          <span className="sr">{name}</span>
          <svg aria-hidden="true" width={W} height={H}>
            <path
              id={id}
              fill="none"
              d={`M${W / 2 - R} ${top + R}A${R} ${R} 0 0 1 ${W / 2 + R} ${top + R}`}
            />
            <text textAnchor="middle">
              <textPath href={"#" + id} startOffset="50%">
                {text}
              </textPath>
            </text>
          </svg>
        </h2>
        {head}
        {under}
      </>
    );
  } else if (look.layout === "orbit") {
    // The line circles inside the ring, over and over, closing on itself.
    const fit = W * Math.min(1, H / W / 1.6),
      R = 0.278 * fit,
      round = 2 * Math.PI * R,
      px = 15,
      times = Math.max(1, Math.floor(round / (line.length * px * 0.46 + 26))),
      id = "orbit" + look.seed;
    body = (
      <div
        className="orbit"
        style={{
          left: look.at[0] * W,
          top: look.at[1] * H,
          "--px": px + "px",
        }}
      >
        <svg
          aria-hidden="true"
          viewBox={`${-R - 24} ${-R - 24} ${2 * R + 48} ${2 * R + 48}`}
          width={2 * R + 48}
          height={2 * R + 48}
        >
          <path
            id={id}
            fill="none"
            d={`M0 ${-R}A${R} ${R} 0 1 1 -0.01 ${-R}`}
          />
          <text>
            <textPath href={"#" + id} textLength={round * 0.995}>
              {Array.from({ length: times }, () => line + "  ✦  ").join("")}
            </textPath>
          </text>
        </svg>
        <div className="hub">
          {head}
          {title}
          <span className="sr">{line}</span>
        </div>
      </div>
    );
  } else
    body = (
      <>
        {head}
        {title}
        {under}
      </>
    );
  return (
    <div
      className={
        `words l-${look.layout} e-${look.enter}` +
        (t.whole ? " whole" : "") +
        (leaving ? " leaving" : "")
      }
      style={vars}
      aria-hidden={leaving || undefined}
    >
      {body}
    </div>
  );
});

// How long a poster stays when it turns by itself: long enough to read.
const dwell = (text) => Math.min(14000, 4200 + text.split(/\s+/).length * 330);

// Affirmations as a run of posters: each tenet's light, a soft shape in its
// colour and the palette's, over a deep ground with grain, and its words set
// like a poster. The shapes, their order, the placement, the type and the way
// the letters arrive are drawn again each time it opens. Moving on, the light
// changes into the next poster (Light.js), and the words come in with it.
// After the last tenet it goes round again, as long as you like, each round
// in new light; Finish returns to the app.
//
// A tap moves on. A flick goes on or back. A finger held or drawn slowly
// bends the light.
export const Affirm = memo(function Affirm({
  db,
  day,
  colors,
  start,
  read,
  close,
}) {
  const tenets = db.tenets.filter((t) => !t.archived),
    n = tenets.length,
    // What is said: the opening card, then each tenet.
    words = useMemo(
      () => [
        [db.persona || "Read slowly", "Let each one land."],
        ...tenets.map((t) => [t.name, (t.detail || "").trim()]),
      ],
      [],
    ),
    // What the week says of each, the first time round.
    [proofs] = useState(() => ["", ...tenets.map((t) => proof(db, t, day))]),
    // Steps count every tap: 0 is the opening card, then the tenets in turn,
    // round and round. Each step has its own poster, until the drawn rounds
    // run out and they come round again.
    [shown, setShown] = useState(start || 0),
    poster = (s) => (s === 0 ? 0 : ((s - 1) % (n * rounds)) + 1),
    tenetAt = (s) => (s === 0 ? 0 : ((s - 1) % n) + 1),
    [looks] = useState(() =>
      looksFor(db, tenets, words, colors, 1 + Math.floor(Math.random() * 1e6)),
    ),
    at = tenetAt(shown),
    round = shown > 0 ? Math.floor((shown - 1) / n) + 1 : 0,
    motion = db.motion && !still(),
    look = looks[poster(shown)],
    [box, setBox] = useState(() => [innerWidth, innerHeight]),
    [auto, setAuto] = useState(false);

  // The light, or soft gradients if this device cannot draw it.
  const lights = useRef(null),
    stage = useRef(null),
    [flat, setFlat] = useState(false);
  useEffect(() => {
    const s = (stage.current = getStage());
    s.onfail = () => setFlat(true);
    if (s.failed) return setFlat(true);
    lights.current.prepend(s.canvas);
    s.open = true;
    s.call("size", s.canvas.clientWidth, s.canvas.clientHeight);
    s.call("open", looks, { motion, start: poster(shown) });
    return () => {
      s.open = false;
      s.onfail = null;
      s.call("run", false);
      s.canvas.remove();
    };
    // The posters are drawn once per opening.
  }, []);
  useEffect(() => {
    const size = () => setBox([innerWidth, innerHeight]);
    addEventListener("resize", size);
    // The page underneath stops being drawn once the posters cover it.
    const root = document.documentElement,
      id = setTimeout(() => (root.dataset.affirm = "on"), 420);
    return () => {
      removeEventListener("resize", size);
      clearTimeout(id);
      delete root.dataset.affirm;
    };
  }, []);
  // The next poster's faces unpack while this one is read.
  useEffect(() => {
    const id = setTimeout(() => prime(looks[poster(shown + 1)]), 500);
    return () => clearTimeout(id);
  }, [shown]);
  // Once every tenet has come up, wherever it began, they count as read.
  const seen = useRef(new Set());
  useEffect(() => {
    if (!at || seen.current.add(at).size < n) return;
    seen.current.clear();
    read?.();
  }, [shown]);

  // The words being left, kept a moment as they go.
  const [leaving, setLeaving] = useState(null),
    [closing, setClosing] = useState(false);
  useEffect(() => {
    if (leaving == null) return;
    const id = setTimeout(() => setLeaving(null), 380);
    return () => clearTimeout(id);
  }, [leaving, shown]);
  const move = (by, x = 0.5, y = 0.6) => {
    const to = shown + by;
    if (closing || to < 0) return;
    if (!flat) stage.current?.call("go", poster(to), { x, y });
    setLeaving(motion ? shown : null);
    setShown(to);
    navigator.vibrate?.(12);
  };
  // Leaving fades the posters out first.
  const leave = () => {
    if (closing) return;
    delete document.documentElement.dataset.affirm;
    if (!motion) return close();
    setClosing(true);
    setTimeout(close, 300);
  };
  // Hands free: posters turn by themselves, and the screen stays on.
  useEffect(() => {
    if (!auto || closing) return;
    const id = setTimeout(() => move(1), dwell(words[at].join(" ")));
    return () => clearTimeout(id);
  }, [auto, shown, closing]);
  useEffect(() => {
    if (!auto) return;
    let lock = null,
      on = true;
    const hold = () =>
      navigator.wakeLock
        ?.request("screen")
        .then((l) => (on ? (lock = l) : l.release()))
        .catch(() => {});
    const again = () => !document.hidden && hold();
    hold();
    document.addEventListener("visibilitychange", again);
    return () => {
      on = false;
      document.removeEventListener("visibilitychange", again);
      lock?.release().catch(() => {});
    };
  }, [auto]);

  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") leave();
      else if (
        e.target.closest?.("button") &&
        e.key !== "ArrowRight" &&
        e.key !== "ArrowLeft"
      )
        return;
      else if (e.key === "ArrowLeft") move(-1);
      else if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") {
        e.preventDefault();
        move(1);
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  // One finger: tap, flick, or play with the light.
  const hand = useRef(null),
    spot = (e) => [e.clientX / innerWidth, e.clientY / innerHeight],
    lightTouch = (e, on) =>
      motion && !flat && stage.current?.call("touch", ...spot(e), on);
  const down = (e) => {
      if (e.button || hand.current) return;
      hand.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        t: e.timeStamp,
        far: 0,
      };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    drag = (e) => {
      const h = hand.current;
      if (h?.id !== e.pointerId) return;
      h.far = Math.max(h.far, Math.hypot(e.clientX - h.x, e.clientY - h.y));
      // Not for a tap: only once the finger moves or stays.
      if (h.far > 12) ((h.play = true), lightTouch(e, true));
    },
    up = (e) => {
      const h = hand.current;
      if (h?.id !== e.pointerId) return;
      hand.current = null;
      if (h.play) lightTouch(e, false);
      if (e.type === "pointercancel") return;
      const dx = e.clientX - h.x,
        ms = e.timeStamp - h.t;
      if (h.far <= 12) move(1, ...spot(e));
      else if (
        ms < 350 &&
        Math.abs(dx) > 50 &&
        Math.abs(dx) > 1.5 * Math.abs(e.clientY - h.y)
      )
        move(dx < 0 ? 1 : -1, ...spot(e));
    };

  const glow = (l) => ({
    "--l1": css(l.stops[0]),
    "--l2": css(l.tone),
    "--g0": css(l.ground),
    "--g1": css(l.stops[2], 0.35),
    "--fx": (l.at ? l.at[0] : (l.box[0] + l.box[2]) / 2) * 100 + "%",
    "--fy": (l.at ? l.at[1] : (l.box[1] + l.box[3]) / 2) * 100 + "%",
  });
  return (
    <div
      className={
        "affirm poster" + (motion ? "" : " still") + (closing ? " closing" : "")
      }
      role="dialog"
      aria-modal="true"
      aria-label="Affirmations"
      style={{ "--tone": css(look.tone) }}
    >
      <div className={"lights" + (flat ? " flat" : "")} ref={lights}>
        {flat && (
          <>
            {leaving != null && (
              <i key={"f" + leaving} style={glow(looks[poster(leaving)])} />
            )}
            <i key={"f" + shown} className="on" style={glow(look)} />
          </>
        )}
      </div>
      {flat && <i className="grain" aria-hidden="true" />}
      <div
        className="surface"
        onPointerDown={down}
        onPointerMove={drag}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {[leaving, shown].map(
          (s, i) =>
            s != null &&
            (i || s !== shown) && (
              <Words
                key={s}
                look={looks[poster(s)]}
                name={words[tenetAt(s)][0]}
                line={words[tenetAt(s)][1]}
                kicker={
                  s === 0
                    ? `Affirmations · ${n} ${n === 1 ? "tenet" : "tenets"}`
                    : ""
                }
                proof={proofs[s]}
                W={box[0]}
                H={box[1]}
                leaving={!i}
              />
            ),
        )}
      </div>
      <div className="aff-progress" aria-hidden="true">
        {tenets.map((x, i) => (
          <i
            key={x.id + "-" + round}
            data-on={i < at ? "" : undefined}
            data-now={i === at - 1 ? "" : undefined}
          />
        ))}
      </div>
      <div className="affirm-top">
        <small key={shown}>
          {at
            ? `Tenet ${num(at - 1)} — ${num(n - 1)}` +
              (round > 1 ? ` · Round ${round}` : "")
            : db.name || "ALIGN"}
        </small>
        <button
          className="aff-auto"
          aria-pressed={auto}
          onClick={() => setAuto(!auto)}
        >
          <i aria-hidden="true" /> Auto
        </button>
      </div>
      <button className="aff-end" onClick={leave}>
        Finish
      </button>
      {shown > 0 && (
        <button
          className="aff-back"
          aria-label="Previous"
          onClick={() => move(-1)}
        >
          <i aria-hidden="true" />
        </button>
      )}
      <button
        className="affirm-tap"
        onClick={(e) => move(1, ...(e.clientX ? spot(e) : []))}
      >
        {shown ? "Next" : "Begin"} <i aria-hidden="true" />
      </button>
    </div>
  );
});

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
