// What the affirmations and the evening check-in are both made of: a run of
// posters, each a soft light (Light.js) with words set over it (posters.js).
import React, {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { getStage } from "./Stage";
import {
  APART,
  LAYOUTS,
  TYPES,
  fitLine,
  fitText,
  graphemes,
  lineOf,
  prime,
  setCase,
  textZoom,
} from "./posters";

export const num = (x) => String(x + 1).padStart(2, "0");
export const motionOf = (db) =>
  db.motion && !matchMedia("(prefers-reduced-motion: reduce)").matches;
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
// Height kept free at the foot of the screen for the buttons.
const FOOT = 122;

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
  foot = FOOT,
  W,
  H,
  leaving,
}) {
  const t = TYPES[look.type],
    l = LAYOUTS[look.layout],
    face = lineOf(look),
    split = APART.test(name) && !t.whole,
    [, again] = useState(0),
    [zoom] = useState(textZoom),
    page = useRef(null);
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
  const below = fitLine(
      line,
      face,
      // A tilted one starts further in.
      look.layout === "tilt" ? inner - 32 : inner,
      zoom.page,
    ),
    // What is left of the shared stretch once the line has its place.
    room = l.from
      ? (l.to ? l.to * H : H - foot) -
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
      h: H * (1 - l.from) - foot - 30,
      max,
      min: 18,
    });
  else if (l.down) size = Math.min(max, (l.h * H) / (n * 0.98));
  else
    size = fitText(text, t, {
      w: l.up ? Math.min(l.w * H, H - 128 - foot - below.tall) : wide,
      h: l.up ? l.h * W : high,
      max,
      one: l.one,
      split,
    });
  // Each letter a third of its height below the last.
  if (look.layout === "stairs")
    size = Math.min(size, (l.h * H) / ((n - 1) * 0.36 + 1));
  // The last word is what is really on the screen: a name still wider than
  // its place is set smaller by as much. Only what lies flat and in one piece
  // can be told this way.
  useLayoutEffect(() => {
    const el = page.current,
      h2 = el.querySelector("h2");
    el.style.setProperty("--fs", size.toFixed(1) + "px");
    if (!h2 || l.up || l.down || ["marquee", "arch"].includes(look.layout))
      return;
    const parts = l.one
        ? [h2.querySelector(".set")]
        : [...h2.querySelectorAll(".wd, .set > .w")],
      most = Math.max(0, ...parts.map((x) => x?.offsetWidth || 0)),
      over = most / (look.layout === "quote" ? inner : wide);
    if (over > 1.01)
      el.style.setProperty("--fs", (size / over).toFixed(1) + "px");
  });
  const vars = {
      "--tz": zoom.page,
      "--td": zoom.drawn,
      "--tone": css(look.tone),
      "--vh": H / 100 + "px",
      "--foot": foot + "px",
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
      ref={page}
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

// ---------- the run ----------

// Which poster is up, and getting from one to the next. Steps count from 0;
// poster(step) is the look it shows, so a run can go round.
export function usePosters({
  looks,
  poster = (step) => step,
  motion,
  start = 0,
  close,
}) {
  const [shown, setShown] = useState(start),
    // The words being left, kept a moment as they go.
    [leaving, setLeaving] = useState(null),
    [closing, setClosing] = useState(false),
    [box, setBox] = useState(() => [innerWidth, innerHeight]),
    // Soft gradients, if this device cannot draw the light.
    [flat, setFlat] = useState(false),
    lights = useRef(null),
    stage = useRef(null),
    light = (...call) => !flat && stage.current?.call(...call);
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
    const next = looks[poster(shown + 1)],
      id = next && setTimeout(() => prime(next), 500);
    return () => clearTimeout(id);
  }, [shown]);
  useEffect(() => {
    if (leaving == null) return;
    const id = setTimeout(() => setLeaving(null), 380);
    return () => clearTimeout(id);
  }, [leaving, shown]);
  return {
    looks,
    poster,
    motion,
    shown,
    leaving,
    closing,
    box,
    flat,
    lights,
    light,
    // at: where the tap was (x, y in 0..1), and which moves would suit.
    go(to, at = {}) {
      if (closing || to < 0) return;
      light("go", poster(to), { x: at.x ?? 0.5, y: at.y ?? 0.6, ...at });
      setLeaving(motion ? shown : null);
      setShown(to);
      navigator.vibrate?.(12);
    },
    // Leaving fades the posters out first.
    leave() {
      if (closing) return;
      delete document.documentElement.dataset.affirm;
      if (!motion) return close();
      setClosing(true);
      setTimeout(close, 300);
    },
  };
}

// Where a pointer is, in 0..1 of the screen.
export const spot = (e) => ({
  x: e.clientX / innerWidth,
  y: e.clientY / innerHeight,
});
// One finger on the posters: a tap, a flick on (1) or back (-1), or drawn
// slowly, which bends the light.
function useHand({ motion, light }, tap, flick) {
  const hand = useRef(null),
    bend = (e, on) => {
      const { x, y } = spot(e);
      if (motion) light("touch", x, y, on);
    },
    up = (e) => {
      const h = hand.current;
      if (h?.id !== e.pointerId) return;
      hand.current = null;
      if (h.play) bend(e, false);
      if (e.type === "pointercancel") return;
      const dx = e.clientX - h.x,
        ms = e.timeStamp - h.t;
      if (h.far <= 12) tap(spot(e));
      else if (
        ms < 350 &&
        Math.abs(dx) > 50 &&
        Math.abs(dx) > 1.5 * Math.abs(e.clientY - h.y)
      )
        flick(dx < 0 ? 1 : -1, spot(e));
    };
  return {
    onPointerDown(e) {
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
    onPointerMove(e) {
      const h = hand.current;
      if (h?.id !== e.pointerId) return;
      h.far = Math.max(h.far, Math.hypot(e.clientX - h.x, e.clientY - h.y));
      // Not for a tap: only once the finger moves.
      if (h.far > 12) ((h.play = true), bend(e, true));
    },
    onPointerUp: up,
    onPointerCancel: up,
  };
}

const glow = (l) => ({
  "--l1": css(l.stops[0]),
  "--l2": css(l.tone),
  "--g0": css(l.ground),
  "--g1": css(l.stops[2], 0.35),
  "--fx": (l.at ? l.at[0] : (l.box[0] + l.box[2]) / 2) * 100 + "%",
  "--fy": (l.at ? l.at[1] : (l.box[1] + l.box[3]) / 2) * 100 + "%",
});
// The posters full screen. run: from usePosters; say(step): the words of a
// step ({ name, line, kicker, proof }); mood: how bright the soft gradients
// are, where the light cannot be drawn; children: what lies over them.
export function Posters({ run, label, say, tap, flick, foot, mood, children }) {
  const { looks, poster, shown, leaving, closing, motion, box, flat } = run,
    look = looks[poster(shown)],
    hand = useHand(run, tap, flick);
  return (
    <div
      className={
        "affirm poster" + (motion ? "" : " still") + (closing ? " closing" : "")
      }
      role="dialog"
      aria-modal="true"
      aria-label={label}
      style={{ "--tone": css(look.tone) }}
    >
      <div className={"lights" + (flat ? " flat" : "")} ref={run.lights}>
        {flat && (
          <>
            {leaving != null && (
              <i key={"f" + leaving} style={glow(looks[poster(leaving)])} />
            )}
            <i
              key={"f" + shown}
              className="on"
              style={{ ...glow(look), opacity: mood }}
            />
          </>
        )}
      </div>
      {flat && <i className="grain" aria-hidden="true" />}
      <div className="surface" {...hand}>
        {[leaving, shown].map(
          (s, i) =>
            s != null &&
            (i || s !== shown) && (
              <Words
                key={s}
                look={looks[poster(s)]}
                {...say(s)}
                foot={foot}
                W={box[0]}
                H={box[1]}
                leaving={!i}
              />
            ),
        )}
      </div>
      {children}
    </div>
  );
}
// A thin line per card along the foot.
export function Progress({ ids, at }) {
  return (
    <div className="aff-progress" aria-hidden="true">
      {ids.map((id, i) => (
        <i
          key={id}
          data-on={i < at ? "" : undefined}
          data-now={i === at - 1 ? "" : undefined}
        />
      ))}
    </div>
  );
}
