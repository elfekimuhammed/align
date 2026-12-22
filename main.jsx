import logo from "./align.svg?inline";
import Automations from "./Automations";
import { Panel, Door, More, Sheet, Modal, closeTop } from "./Cards";
import { AutoBackup, seal, useAutoBackup } from "./Backup";
import { manual, runRules, evaluate } from "./rules";
import {
  useTracking,
  TrackingSettings,
  DailySignals,
  SignalAnalysis,
} from "./Tracking";
import React, {
  useState,
  useEffect,
  useCallback,
  useLayoutEffect,
  useRef,
  useDeferredValue,
  startTransition,
} from "react";
import { createRoot } from "react-dom/client";
import "./fonts.css";
import "./style.css";
import "./poster.css";
import Field from "./Field";
import { colorOf, UNLINKED, SERIES } from "./colors";
import { Affirm, Welcome } from "./Affirm";
import { Evening } from "./Evening";
import Glow from "./Glow";
import { getStage } from "./Stage";
import { addFaces } from "./posters";
import { Meter, Count, trend } from "./Signals";
import {
  breakdown,
  segments,
  keeping,
  moods,
  trends,
  punch,
  readings,
} from "./breakdown";
import { TrendChart, Columns, Punch } from "./Trend";
import { widgetState, applyWidget } from "./widget";
import { PALETTES, RANDOM, pickIndex, resolve } from "./palette";
import {
  initial,
  uid,
  validate,
  dateKey,
  dayOf,
  ROLLOVER,
  stackDue,
  syncTenets,
  shift,
  score,
  avg,
  isEvening,
  scheduled,
  due,
  isDone,
  weekCount,
  weekStart,
  weekly,
  plannedOn,
  weighted,
  reorder,
  logDone,
  stepOf,
  stepDone,
  stackDone,
  several,
  notesOf,
  tap,
  nextHue,
  migrate,
  live as liveOn,
  fmtMin,
  stackMinutes,
} from "./model";

const key = "align.personal.v1",
  labels = {
    tenets: "Tenet",
    points: "Vital",
    commitments: "Commitment",
    stacks: "Stack",
  },
  tabs = ["Today", "Library", "Stacks", "Analysis", "Settings"];
const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const toggle = (a, x) => (a.includes(x) ? a.filter((v) => v !== x) : [...a, x]);
const num = (x) => String(x + 1).padStart(2, "0");
const often = (c) =>
  c.perWeek
    ? c.perWeek + "× a week"
    : (c.week.length === 7
        ? "Daily"
        : days.filter((_, i) => c.week.includes(i)).join(" ")) +
      (several(c) ? " · " + c.target + "× a day" : "");
const withTime = (text, m) => (m ? text + " · ~" + fmtMin(m) : text);
// "22:00" minus 90 minutes, shown in the phone's own clock format.
// The palette lives on the root element. A new one fades in as a view
// transition: the browser snapshots the screen, the page restyles once, and
// the graphics chip crossfades old into new. Restyling the whole page on
// every frame, or even ten times a second, made phones stutter on long
// pages. A touch, scroll or key press during the fade finishes it at once.
// Browsers without view transitions step the colours instead (FADE, STEP).
const FADE = 4000,
  STEP = 100,
  PARTS = ["--c1", "--c2", "--c3"];
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function useLivePalette(colors, motion) {
  const shown = useRef(null),
    key = colors.join();
  useEffect(() => {
    const root = document.documentElement.style,
      to = colors.map(rgbOf),
      put = (cols) => {
        cols.forEach((c, i) =>
          root.setProperty(PARTS[i], "rgb(" + c.join(",") + ")"),
        );
        root.setProperty("--accent", "rgb(" + cols[0].join(",") + ")");
        shown.current = cols;
      };
    const from = shown.current;
    if (
      !from ||
      !motion ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      put(to);
      return;
    }
    if (document.startViewTransition) {
      const vt = document.startViewTransition(() => put(to)),
        stop = ["pointerdown", "wheel", "touchstart", "keydown", "scroll"],
        skip = () => vt.skipTransition();
      stop.forEach((e) =>
        addEventListener(e, skip, { capture: true, passive: true }),
      );
      vt.ready.catch(() => {});
      vt.finished
        .catch(() => {})
        .then(() =>
          stop.forEach((e) => removeEventListener(e, skip, { capture: true })),
        );
      return;
    }
    const t0 = performance.now();
    let id;
    const step = () => {
      const now = performance.now();
      let done = true;
      put(
        to.map((c, i) => {
          const k = Math.min(1, Math.max(0, (now - t0 - i * 400) / FADE)),
            e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
          if (k < 1) done = false;
          return c.map((v, j) => Math.round(from[i][j] + (v - from[i][j]) * e));
        }),
      );
      if (!done) id = setTimeout(step, STEP);
    };
    step();
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, motion]);
}
// Page title. It tears into three slices that jump sideways with an RGB
// split as it arrives, then once more at a random moment every 15 to 20
// seconds. Nothing animates in between.
// Visited pages stay mounted but hidden: switching back replays the built
// page instead of rebuilding it, and display:none keeps hidden pages out of
// style and layout work while the colours drift.
// With warm, a page not yet visited is built ahead, hidden, so even the
// first tap on it only shows what is already there.
function Keep({ on, warm, children }) {
  const last = useRef(null);
  if (on || (warm && last.current === null)) last.current = children;
  if (last.current === null) return null;
  return (
    <div className="keep" hidden={!on}>
      {last.current}
    </div>
  );
}

function Glitch({ children, motion: on }) {
  const [phase, setPhase] = useState("in"),
    motion = on && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (!motion) return;
    let id;
    const later = () => {
      id = setTimeout(
        () => {
          if (!document.hidden) setPhase("burst");
          later();
        },
        15000 + Math.random() * 5000,
      );
    };
    later();
    return () => clearTimeout(id);
  }, [motion]);
  return (
    <h1
      className={"glitch " + phase}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && e.animationName.startsWith("tear"))
          setPhase("idle");
      }}
    >
      <span className="g-base">{children}</span>
      {/* The colour ghosts and torn copies exist only while a glitch plays. */}
      {motion &&
        phase !== "idle" && [
          ...["r", "b"].map((c) => (
            <span key={c} className={"g-ghost g-" + c} aria-hidden="true">
              {children}
            </span>
          )),
          ...[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={"g-slice g" + i} aria-hidden="true">
              {children}
            </span>
          )),
        ]}
    </h1>
  );
}
const clockAt = (hhmm, minus = 0) => {
  const [h, m] = hhmm.split(":").map(Number),
    d = new Date();
  // Past midnight but before 4 am, the day being lived started yesterday.
  if (d.getHours() < ROLLOVER) d.setDate(d.getDate() - 1);
  d.setHours(h, m - minus, 0, 0);
  return d;
};
const fmtClock = (d) =>
  d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const DAYS = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(
    " ",
  ),
  MONTHS =
    "January February March April May June July August September October November December".split(
      " ",
    );
// "Tuesday, December 22, 2026". Written out here because the phone's own date
// formatter takes a moment to load, which would hold up the first screen.
const display = (d) => {
  const at = new Date(d + "T12:00:00");
  return `${DAYS[at.getDay()]}, ${MONTHS[at.getMonth()]} ${at.getDate()}, ${at.getFullYear()}`;
};
const getTags = (db, x) =>
  db.tenets
    .filter((t) => !t.archived && x.tags.includes(t.id))
    .map((t) => t.name)
    .join("  /  ");
const active = (x) => !x.archived;
// Measures a commitment feeds, and the commitments that feed a measure.
const feedsOf = (db, c) =>
  db.points.filter((m) => active(m) && (c.feeds || []).includes(m.id));
const fedBy = (db, m) =>
  db.commitments.filter((c) => active(c) && (c.feeds || []).includes(m.id));
const plural = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
const buzz = () => navigator.vibrate?.(12);
// The tabs, each a few thin lines like the posters' and one point of light
// (.light), which is lit on the open tab: the sun coming up over water, a
// thought rising from an open book, the first step of a chart, the latest point
// of a wave, the knobs of two sliders. The parts marked m move into place as
// the tab opens (style.css, "the tabs").
const ICONS = {
  Today: (
    <>
      <path className="m rise light" d="M5.8 12.9a6.2 6.2 0 0 1 12.4 0z" />
      <path d="M1.8 12.9h20.4" />
      <path className="m ebb" d="M6 16.6h12" />
      <path className="m ebb faint" style={{ "--i": 1 }} d="M9.6 20.2h4.8" />
    </>
  ),
  Library: (
    <>
      <path
        className="m open"
        d="M12 11.2C9.6 9.3 6 8.5 2.2 9v10.4c3.8-.5 7.4.3 9.8 2.2z"
      />
      <path
        className="m open"
        d="M12 11.2c2.4-1.9 6-2.7 9.8-2.2v10.4c-3.8-.5-7.4.3-9.8 2.2z"
      />
      <circle className="m lift light" cx="12" cy="4.6" r="2.4" />
    </>
  ),
  Stacks: (
    <>
      <path className="m swell" d="M12 8.2v3.9M5.8 15.6v-3.5h12.4v3.5" />
      <path className="m drop light" d="M8 2.6h8v5.6H8z" />
      <path className="m drop" style={{ "--i": 1 }} d="M2 15.6h7.6v5.6H2z" />
      <path
        className="m drop"
        style={{ "--i": 2 }}
        d="M14.4 15.6H22v5.6h-7.6z"
      />
    </>
  ),
  Analysis: (
    <>
      <path
        className="m swell"
        d="M1.8 19.2c3.8 0 4-12.2 7.6-12.2 3.4 0 3.2 8.4 6 8.4 2 0 2.7-2.6 3.3-5.6"
      />
      <circle className="m pop light" cx="19.3" cy="6.6" r="2.6" />
    </>
  ),
  Settings: (
    <>
      <path d="M1.8 7.4h20.4M1.8 16.6h20.4" />
      <circle className="m slip light" cx="15.6" cy="7.4" r="3" />
      <circle
        className="m slip light"
        style={{ "--i": 1 }}
        cx="8.4"
        cy="16.6"
        r="3"
      />
    </>
  ),
};
const short = { Automations: "Auto" };
function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="icon tab-icon">
      {ICONS[name]}
    </svg>
  );
}
const plus = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="icon">
    <path d="M12 4v16M4 12h16" />
  </svg>
);
function Setup({ db, edit, nav, hide }) {
  const steps = [
    ["tenets", "Write a tenet", "A principle you hold yourself to."],
    ["points", "Add a vital", "A question you rate 1 to 5 each day."],
    [
      "commitments",
      "Set a commitment",
      "Something you do, like gym 3× a week. One tap when it's done.",
    ],
    ["stacks", "Build a stack", "A chain of habits after a trigger."],
  ];
  const done = steps.filter(([k]) => db[k].some(active)).length;
  return (
    <Panel title="Get started" action={<small>Set up · {done} of 4</small>}>
      <p>Nothing comes preloaded. Build the system you answer to.</p>
      {steps.map(([k, title, detail], i) => {
        const has = db[k].some(active);
        return (
          <article key={k} className={has ? "setup ready" : "setup"}>
            <span className="numeral">{num(i)}</span>
            <div>
              <h3>{title}</h3>
              <p>{has ? "Done. Add more any time." : detail}</p>
            </div>
            <button
              className={i === done ? "primary square" : "chip square"}
              aria-label={"New " + labels[k].toLowerCase()}
              onClick={() => edit(k)}
            >
              {plus}
            </button>
          </article>
        );
      })}
      <div className="row">
        <button onClick={() => nav("Settings")}>
          Have a backup? Restore it in Settings
        </button>
        {hide && <button onClick={hide}>Hide setup</button>}
      </div>
    </Panel>
  );
}
// When something leaves a list or joins it, what is around it slides to its
// new place instead of jumping. Call glide() just before the change; only
// transforms move, and only for what is on screen.
function useGlide(on) {
  const box = useRef(null),
    fixed = useRef(null),
    before = useRef(null),
    places = () =>
      new Map(
        [
          ...(box.current?.querySelectorAll(
            ":scope > * > *, .cgroup, .commit, .measure",
          ) || []),
        ].map((el) => [el, el.getBoundingClientRect().top]),
      );
  useLayoutEffect(() => {
    const still = fixed.current;
    fixed.current = null;
    if (still?.el.isConnected) {
      // The page scrolls by as much as this one would have moved.
      scrollBy({
        top: still.el.getBoundingClientRect().top - still.top,
        behavior: "instant",
      });
      requestAnimationFrame(
        () => (document.documentElement.style.overflowAnchor = ""),
      );
    }
    const was = before.current;
    before.current = null;
    if (!was) return;
    const now = places(),
      moved = new Map();
    for (const [el, top] of now)
      if (was.has(el)) moved.set(el, was.get(el) - top);
    for (const [el, by] of moved) {
      // Less what the panel around it already moves it by.
      const outer = el.parentElement.closest(".cgroup, section"),
        rest = by - (moved.get(outer) || 0),
        top = now.get(el);
      if (Math.abs(rest) < 1 || Math.min(top, top + by) > innerHeight) continue;
      const run = el.animate(
        { transform: [`translateY(${rest}px)`, "none"] },
        { duration: 320, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
      // Rows on the move keep inside their panel.
      const panel = outer?.closest("section");
      // Its cut corner may see to that already.
      if (!panel || getComputedStyle(panel).clipPath !== "none") continue;
      panel.style.clipPath = "inset(-1px)";
      run.onfinish = run.oncancel = () => (panel.style.clipPath = "");
    }
  });
  // `el` stays where it is on the screen, whatever closes up above it: a
  // finger may be on its way there.
  const glide = (el) => {
    if (el) {
      fixed.current = { el, top: el.getBoundingClientRect().top };
      // The browser would do some of the same by itself, on top of this.
      document.documentElement.style.overflowAnchor = "none";
    }
    if (on && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      before.current = places();
  };
  return [box, glide];
}
function Editor({ type, item, db, save, close }) {
  const [x, set] = useState(
    item || {
      id: uid(),
      name: "",
      detail: "",
      tags: [],
      ...(type === "commitments"
        ? {
            target: 1,
            unit: "times",
            start: dayOf(),
            week: [0, 1, 2, 3, 4, 5, 6],
          }
        : {}),
      ...(type === "stacks" ? { steps: [] } : {}),
      ...(type === "tenets" ? { hue: nextHue(db.tenets) } : {}),
    },
  );
  const change = (patch) => set({ ...x, ...patch });
  const [error, warn] = useState("");
  const tags = ["points", "commitments"].includes(type);
  const freq = x.perWeek ? "week" : x.week?.length === 7 ? "daily" : "days";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!x.name.trim()) return warn("Enter a name.");
        if (type === "commitments" && !x.week.length)
          return warn("Select at least one day.");
        if (
          db[type].some(
            (y) =>
              active(y) &&
              y.id !== x.id &&
              y.name.toLowerCase() === x.name.trim().toLowerCase(),
          )
        )
          return warn("That name is already in use.");
        save({
          ...x,
          name: x.name.trim(),
          ...(type === "commitments"
            ? { target: Number(x.target), perWeek: x.perWeek || undefined }
            : {}),
        });
      }}
    >
      <h2>
        {item ? "Edit" : "New"} {labels[type].toLowerCase()}
      </h2>
      <label>
        Name
        <input
          required
          autoFocus
          maxLength={65}
          value={x.name}
          placeholder={
            {
              points: "Focus",
              tenets: "Integrity",
              commitments: "Exercise",
              stacks: "After work",
            }[type]
          }
          onChange={(e) => change({ name: e.target.value })}
        />
      </label>
      <label>
        {
          {
            tenets: "Affirmation",
            points: "Check-in question",
            commitments: "Notes",
            stacks: "Trigger",
          }[type]
        }{" "}
        (optional)
        <input
          value={x.detail}
          maxLength={220}
          onChange={(e) => change({ detail: e.target.value })}
        />
      </label>
      {type === "commitments" && (
        <>
          <label>How often</label>
          <div className="choices seg">
            {[
              ["daily", "Daily"],
              ["days", "Some days"],
              ["week", "Times / week"],
            ].map(([k, label]) => (
              <button
                type="button"
                key={k}
                className="chip"
                aria-pressed={freq === k}
                onClick={() =>
                  change(
                    k === "daily"
                      ? { week: [0, 1, 2, 3, 4, 5, 6], perWeek: undefined }
                      : k === "days"
                        ? {
                            week: x.week.length === 7 ? [1, 3, 5] : x.week,
                            perWeek: undefined,
                          }
                        : {
                            week: [0, 1, 2, 3, 4, 5, 6],
                            perWeek: x.perWeek || 3,
                            ...(x.unit === "times" ? { target: 1 } : {}),
                          },
                  )
                }
              >
                {label}
              </button>
            ))}
          </div>
          {freq === "days" && (
            <div className="choices">
              {days.map((d, i) => (
                <button
                  className="chip"
                  type="button"
                  key={i}
                  aria-pressed={x.week.includes(i)}
                  onClick={() => change({ week: toggle(x.week, i) })}
                >
                  {d}
                </button>
              ))}
            </div>
          )}
          {freq === "week" && (
            <div className="stepper" role="group" aria-label="Times per week">
              <button
                type="button"
                aria-label="Fewer"
                disabled={x.perWeek <= 1}
                onClick={() => change({ perWeek: x.perWeek - 1 })}
              >
                −
              </button>
              <b>{x.perWeek}×</b>
              <button
                type="button"
                aria-label="More"
                disabled={x.perWeek >= 7}
                onClick={() => change({ perWeek: x.perWeek + 1 })}
              >
                +
              </button>
            </div>
          )}
          {freq !== "week" && x.unit === "times" && (
            <>
              <label>Times a day</label>
              <div className="stepper" role="group" aria-label="Times a day">
                <button
                  type="button"
                  aria-label="Fewer times a day"
                  disabled={x.target <= 1}
                  onClick={() => change({ target: x.target - 1 })}
                >
                  −
                </button>
                <b>{x.target}×</b>
                <button
                  type="button"
                  aria-label="More times a day"
                  disabled={x.target >= 6}
                  onClick={() => change({ target: x.target + 1 })}
                >
                  +
                </button>
              </div>
            </>
          )}
          <label>
            Takes about{x.target > 1 && freq !== "week" ? " each time" : ""} ·
            optional
          </label>
          <div className="choices durations">
            {[0, 15, 30, 45, 60, 90].map((m) => (
              <button
                type="button"
                key={m}
                className="chip"
                aria-pressed={(x.minutes || 0) === m}
                onClick={() => change({ minutes: m || undefined })}
              >
                {m ? fmtMin(m) : "—"}
              </button>
            ))}
            <input
              aria-label="Minutes it takes"
              type="number"
              inputMode="numeric"
              min="0"
              max="1440"
              placeholder="min"
              value={x.minutes || ""}
              onChange={(e) =>
                change({
                  minutes:
                    Math.min(1440, Math.max(0, Math.round(+e.target.value))) ||
                    undefined,
                })
              }
            />
          </div>
        </>
      )}
      {type === "stacks" && (
        <label>
          Starts at · optional, places it on your day dial
          <input
            type="time"
            value={x.at || ""}
            onChange={(e) => change({ at: e.target.value || undefined })}
          />
        </label>
      )}
      {type === "stacks" && (
        <>
          <label>Days · every day unless you pick some</label>
          <div className="choices">
            {days.map((d, i) => (
              <button
                className="chip"
                type="button"
                key={i}
                aria-pressed={!x.week || x.week.includes(i)}
                onClick={() => {
                  const next = toggle(x.week || [0, 1, 2, 3, 4, 5, 6], i);
                  // All seven is every day; at least one day stays on.
                  if (next.length)
                    change({
                      week:
                        next.length === 7
                          ? undefined
                          : next.sort((a, b) => a - b),
                    });
                }}
              >
                {d}
              </button>
            ))}
          </div>
        </>
      )}
      {type === "commitments" && db.points.some(active) && (
        <>
          <label>Feeds a vital · optional</label>
          <div className="choices">
            {db.points.filter(active).map((m) => {
              const on = (x.feeds || []).includes(m.id);
              return (
                <button
                  className="chip"
                  type="button"
                  key={m.id}
                  aria-pressed={on}
                  onClick={() => change({ feeds: toggle(x.feeds || [], m.id) })}
                >
                  {m.name}
                </button>
              );
            })}
          </div>
        </>
      )}
      {/* A commitment that feeds measures takes their tenets. */}
      {type === "commitments" && feedsOf(db, x).length > 0 && (
        <>
          <label>Tenets · from its vitals</label>
          <p className="hint">
            {getTags(
              db,
              syncTenets({ ...db, commitments: [x] }).commitments[0],
            ) || "Its vitals aren't linked to a tenet yet."}
          </p>
        </>
      )}
      {tags && !(type === "commitments" && feedsOf(db, x).length > 0) && (
        <>
          <label>Linked tenets · select any</label>
          <div className="choices">
            {db.tenets.filter(active).map((t) => (
              <button
                className="chip"
                type="button"
                key={t.id}
                aria-pressed={x.tags.includes(t.id)}
                onClick={() => change({ tags: toggle(x.tags, t.id) })}
              >
                {t.name}
              </button>
            ))}
            {!db.tenets.some(active) && "You can link tenets later."}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="row footer">
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button className="primary">Save {labels[type].toLowerCase()}</button>
      </div>
    </form>
  );
}
function Shelf({ page, type, setType, go }) {
  return (
    <div className="choices shelf">
      {["tenets", "points", "commitments"].map((k) => (
        <button
          className="chip"
          key={k}
          aria-pressed={page === "Library" && type === k}
          onClick={() => {
            setType(k);
            go("Library");
          }}
        >
          {labels[k]}s
        </button>
      ))}
      <button
        className="chip"
        aria-pressed={page === "Automations"}
        onClick={() => go("Automations")}
      >
        Automations
      </button>
    </div>
  );
}
// Small line icons for card actions.
const GLYPH = {
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  archive: (
    <>
      <rect x="3" y="4" width="18" height="5" />
      <path d="M5 9v11h14V9M10 13h4" />
    </>
  ),
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" />,
};
const glyph = (k) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="icon">
    {GLYPH[k]}
  </svg>
);
// The way to change what a card lists.
const pencil = (label, onClick) => (
  <button className="icon-btn" aria-label={label} onClick={onClick}>
    {glyph("edit")}
  </button>
);
// What an item is connected to, for its detail sheet: groups of
// [heading, names].
function linksOf(db, type, x) {
  const names = (list) => list.filter(active).map((y) => y.name);
  const tenetsOf = (y) =>
    names(db.tenets.filter((t) => y.tags?.includes(t.id)));
  const stacksWith = (c) =>
    names(db.stacks.filter((s) => s.steps.some((st) => st.ref === c.id)));
  if (type === "tenets")
    return [
      ["Vitals", names(db.points.filter((p) => p.tags.includes(x.id)))],
      [
        "Commitments",
        names(db.commitments.filter((c) => c.tags.includes(x.id))),
      ],
    ];
  if (type === "points")
    return [
      ["Tenets", tenetsOf(x)],
      ["Fed by", names(fedBy(db, x))],
    ];
  if (type === "commitments")
    return [
      ["Tenets", tenetsOf(x)],
      ["Feeds", names(feedsOf(db, x))],
      ["In stacks", stacksWith(x)],
    ];
  return [["Habits", x.steps.map((st) => stepOf(db, st).name)]];
}
function Library({ db, update, edit, type, setType }) {
  const [open, setOpen] = useState(null);
  const items = db[type],
    live = items.filter(active),
    label = labels[type].toLowerCase(),
    move = (i, j) =>
      update(type, reorder(live, i, j).concat(items.filter((y) => y.archived))),
    shown = open && live.find((x) => x.id === open.id),
    at = live.indexOf(shown);
  return (
    <Panel
      title={labels[type] + "s"}
      note={plural(live.length, label)}
      action={
        <button className="primary" onClick={() => edit(type)}>
          New {label}
        </button>
      }
    >
      {!live.length && <p>Create your first {label} here.</p>}
      <div className="lib">
        {live.map((x, i) => (
          <article key={x.id} className="lib-card" style={{ "--i": i }}>
            <button
              className="lib-open"
              aria-label={"Open " + x.name}
              onClick={() => setOpen({ id: x.id })}
            >
              <h3>{x.name}</h3>
              {type === "commitments" && (
                <small>{withTime(often(x), x.minutes)}</small>
              )}
              <More />
            </button>
            <button
              className="icon-btn"
              aria-label={"Edit " + x.name}
              onClick={() => edit(type, x)}
            >
              {glyph("edit")}
            </button>
          </article>
        ))}
      </div>
      <Sheet
        open={!!shown}
        close={() => setOpen(null)}
        kicker={labels[type]}
        title={shown?.name}
        actions={
          <button
            className="primary"
            onClick={() => {
              setOpen(null);
              edit(type, shown);
            }}
          >
            Edit
          </button>
        }
      >
        {shown && (
          <>
            {shown.detail && <p>{shown.detail}</p>}
            {type === "commitments" && (
              <p>
                {withTime(often(shown), shown.minutes)} · Since{" "}
                {fmtSince(shown.start)}
              </p>
            )}
            {linksOf(db, type, shown).map(([head, list]) => (
              <div className="lib-links" key={head}>
                <h4>{head}</h4>
                {list.length ? (
                  <ul>
                    {list.map((n, k) => (
                      <li key={k} style={{ "--i": k }}>
                        {n}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">None yet</p>
                )}
              </div>
            ))}
            <div className="lib-links">
              <h4>
                Place · {at + 1} of {live.length}
              </h4>
              <div className="lib-tools">
                <button
                  className="ghost"
                  aria-label={"Move " + shown.name + " up"}
                  disabled={!at}
                  onClick={() => move(at, at - 1)}
                >
                  {glyph("up")} Up
                </button>
                <button
                  className="ghost"
                  aria-label={"Move " + shown.name + " down"}
                  disabled={at === live.length - 1}
                  onClick={() => move(at, at + 1)}
                >
                  {glyph("down")} Down
                </button>
                <button
                  className="ghost"
                  aria-label={"Archive " + shown.name}
                  onClick={() => {
                    setOpen(null);
                    update(
                      type,
                      items.map((y) =>
                        y === shown ? { ...y, archived: dayOf() } : y,
                      ),
                    );
                  }}
                >
                  {glyph("archive")} Archive
                </button>
              </div>
            </div>
          </>
        )}
      </Sheet>
      {items.some((x) => x.archived) && (
        <details>
          <summary>Archived</summary>
          {items
            .filter((x) => x.archived)
            .map((x) => (
              <div key={x.id} className="row">
                {x.name}
                <button
                  onClick={() =>
                    update(
                      type,
                      items.map((y) =>
                        y === x ? { ...y, archived: null } : y,
                      ),
                    )
                  }
                >
                  Restore
                </button>
              </div>
            ))}
        </details>
      )}
    </Panel>
  );
}
// Planned time for a day: one entry per commitment or stack with a time,
// { kind, item, total, left } in minutes.
function planItems(db, day, record) {
  const items = [];
  for (const c of db.commitments) {
    if (!(due(c, day) || record.actual?.[c.id] != null)) continue;
    const done = isDone(c, record.actual?.[c.id]);
    // "3× a week" is open every day but only done on some: its time counts
    // on the days you plan it, the days it is needed, and the days you do it.
    if (c.perWeek && !plannedOn(db, c, day, record)) continue;
    const m = c.minutes || 0;
    if (!m) continue;
    if (!several(c))
      items.push({ kind: "c", item: c, total: m, left: done ? 0 : m });
    else {
      const n = Math.min(c.target, record.actual?.[c.id] || 0);
      items.push({
        kind: "c",
        item: c,
        total: m * c.target,
        left: m * (c.target - n),
      });
    }
  }
  for (const st of db.stacks) {
    if (!stackDue(st, day) && !stackDone(db, record, st)) continue;
    const m = stackMinutes(st);
    if (m)
      items.push({
        kind: "s",
        item: st,
        total: m,
        left: stackDone(db, record, st) ? 0 : m,
      });
  }
  return items;
}
function Today({
  status,
  db,
  day,
  record,
  patch,
  mark,
  manage,
  edit,
  modal,
  nav,
  affirm,
  evening,
  checkIn,
  hideSetup,
  pick,
  today,
  update,
}) {
  const [just, flash] = useState(null),
    [column, glide] = useGlide(db.motion);
  const [wave, setWave] = useState(null),
    // The stack whose habits are showing.
    [opened, unfold] = useState(null),
    [trayOpen, setTray] = useState(false);
  // Vitals just rated, still open for a moment, and one opened to change it.
  const [settling, settle] = useState([]),
    [changing, change] = useState(null),
    settleTimer = useRef();
  useEffect(() => () => clearTimeout(settleTimer.current), []);
  const flashTimer = useRef();
  useEffect(() => () => clearTimeout(flashTimer.current), []);
  const kinds = ["tenets", "points", "commitments", "stacks"],
    started = kinds.filter((k) => db[k].some(active)).length,
    // Stacks are optional: setup steps aside once the core three exist.
    core = ["tenets", "points", "commitments"].every((k) => db[k].some(active));
  if (!started) return <Setup db={db} edit={edit} nav={nav} />;
  // Done taps get a short flash and a buzz; undo stays quiet.
  const celebrate = (id, done) => {
    clearTimeout(flashTimer.current);
    if (!done) {
      glide();
      return flash(null);
    }
    buzz();
    flash(id);
    flashTimer.current = setTimeout(() => {
      glide();
      flash(null);
    }, 600);
  };
  const measures = db.points.filter(
      (x) => active(x) || record.ratings?.[x.id] != null,
    ),
    ratings = record.ratings || {},
    // A dot marks what was given the day before.
    before = db.days[shift(day, -1)]?.ratings || {};
  // Vitals the evening check-in would ask about, and what the day came to.
  const vitals = measures.filter(active),
    open = vitals.filter((x) => ratings[x.id] == null).length,
    looking = evening && day === today && vitals.length > 0,
    given = vitals.map((x) => ratings[x.id]).filter(score);
  // Commitments always list here; one that is also a habit in a stack
  // ticks in both places at once.
  const commitments = db.commitments.filter(
    (c) => due(c, day) || record.actual?.[c.id] != null,
  );
  // Planned time: what's due today, and what of it is still open.
  // What is done comes first, so the bar fills from the left.
  const plan = planItems(db, day, record).sort(
      (a, b) => a.left / a.total - b.left / b.total,
    ),
    planned = plan.reduce((t, x) => t + x.total, 0),
    left = plan.reduce((t, x) => t + x.left, 0),
    ends = day === dayOf() && db.dayEnds ? clockAt(db.dayEnds) : null,
    startBy = ends && left ? clockAt(db.dayEnds, left) : null,
    late = startBy && new Date() > startBy;
  function put(field, id, v) {
    const next = { ...record[field] };
    if (v === undefined) delete next[id];
    else next[id] = v;
    patch({ [field]: next });
  }
  function rate(id, v) {
    put("ratings", id, v);
    clearTimeout(settleTimer.current);
    if (changing === id) change(null);
    settle(
      v === undefined
        ? settling.filter((x) => x !== id)
        : [...settling.filter((x) => x !== id), id],
    );
    // A ripple runs out from the picked number.
    if (v !== undefined) setWave({ id, v, n: Date.now() });
    settleTimer.current = setTimeout(() => {
      const last = [
        ...(column.current?.querySelectorAll(".measure[data-held]") || []),
      ].at(-1);
      if (last?.contains(document.activeElement))
        last.querySelector(".vital").focus({ preventScroll: true });
      // What comes next stays put while this one folds away above it.
      glide(last?.nextElementSibling || last?.parentElement.nextElementSibling);
      settle([]);
    }, 900);
  }
  return (
    <>
      {(db.tenets.some(active) || vitals.length > 0) && (
        <div className="duo">
          {db.tenets.some(active) && (
            <button
              className="portal"
              aria-label="Read your tenets"
              data-now={(!record.read && !looking) || undefined}
              onPointerDown={getStage}
              onClick={() => affirm(0)}
            >
              <svg viewBox="0 0 160 200" aria-hidden="true">
                {[34, 11, 2].map((w) => (
                  <path
                    key={w}
                    d="M-20 62C40 10 62 128 104 84S150 22 190 58"
                    strokeWidth={w}
                  />
                ))}
              </svg>
              <small>
                {record.read
                  ? "✓ read" + (record.read > 1 ? ` ${record.read}×` : "")
                  : plural(db.tenets.filter(active).length, "tenet")}
              </small>
              <b>Read your tenets</b>
            </button>
          )}
          {vitals.length > 0 && (
            <button
              className="portal moon"
              aria-label="Rate your day"
              data-now={(looking && open > 0) || undefined}
              onPointerDown={getStage}
              onClick={checkIn}
            >
              <Moon lit={1 - open / vitals.length} />
              <small>
                {open
                  ? `${vitals.length - open} of ${vitals.length} rated`
                  : given.length
                    ? `✓ a ${avg(given).toFixed(1)} day`
                    : "✓ done"}
              </small>
              <b>Rate your day</b>
            </button>
          )}
        </div>
      )}
      {started < 4 && !core && !db.setupHidden && (
        <Setup db={db} edit={edit} nav={nav} hide={hideSetup} />
      )}
      {planned > 0 && (
        <div className={late ? "budget late" : "budget"}>
          <div className="row">
            <span>
              {left
                ? "~" + fmtMin(left) + " still planned"
                : "All planned time done"}
            </span>
            <small>of {fmtMin(planned)} today</small>
          </div>
          <div className="budget-bar" aria-hidden="true">
            {/* A piece per item, as long as it takes, in its own colour. */}
            {plan.map(({ kind, item, total, left }) => (
              <i
                key={kind + item.id}
                style={{ "--tc": hueOf(db, item), flexGrow: total }}
              >
                <i style={{ transform: `scaleX(${1 - left / total})` }} />
              </i>
            ))}
          </div>
          {startBy && (
            <p>
              {late
                ? "Not enough time left before " + fmtClock(ends)
                : "Start by " +
                  fmtClock(startBy) +
                  " to finish by " +
                  fmtClock(ends)}
            </p>
          )}
        </div>
      )}
      <div className="grid" ref={column}>
        <div>
          {(() => {
            // Done items step aside into the tray, once their flash is over.
            // A weekly quota that is already met goes there too; you can still
            // log another one from the tray.
            const cState = (c) => {
                const done = isDone(c, record.actual?.[c.id]),
                  count = c.perWeek ? weekCount(db, c, day) : 0;
                return {
                  done,
                  count,
                  met: c.perWeek > 0 && count >= c.perWeek,
                };
              },
              settled = (id, out) => out && just !== id,
              openC = commitments.filter((c) => {
                const { done, met } = cState(c);
                return !settled(c.id, done || met);
              }),
              trayC = commitments.filter((c) => !openC.includes(c)),
              dueS = db.stacks.filter(
                (st) => stackDue(st, day) || stackDone(db, record, st),
              ),
              openS = dueS.filter(
                (st) => !settled(st.id, stackDone(db, record, st)),
              ),
              trayS = dueS.filter((st) => !openS.includes(st));
            const commitRow = (c, tray) => {
              const { done, count, met } = cState(c),
                sessions = record.actual?.[c.id] || 0;
              const standing = c.perWeek
                  ? count + " of " + c.perWeek + " this week"
                  : several(c)
                    ? sessions + " of " + c.target + " today"
                    : null,
                tenet = db.tenets.find((t) => c.tags.includes(t.id))?.name,
                tap = () => {
                  mark("commitment", c.id, !done);
                  celebrate(c.id, !done);
                },
                // In its tenet's colour, a piece per time asked for.
                ring = (
                  <Ring
                    color={hueOf(db, c)}
                    done={done || met}
                    on={c.perWeek ? count : several(c) ? sessions : +done}
                    of={c.perWeek || (several(c) ? c.target : 1)}
                    label={standing}
                    tick={!tray}
                  />
                );
              return (
                <article
                  className={
                    (just === c.id ? "commit just" : "commit") +
                    (tray ? " tray-row" : "")
                  }
                  data-done={done || undefined}
                  key={c.id}
                >
                  {tray ? (
                    ring
                  ) : (
                    <Tick
                      name={c.name}
                      done={done}
                      about={standing}
                      onClick={tap}
                    >
                      {ring}
                    </Tick>
                  )}
                  <div>
                    <h3>{c.name}</h3>
                    <Sub parts={[tray ? standing || tenet : tenet]} />
                  </div>
                  {c.perWeek && !done && !met && !tray && planPill(c)}
                  {several(c) && !done && sessions > 0 && (
                    <button
                      className="ghost minus"
                      aria-label={"Undo one " + c.name}
                      onClick={() => mark("commitment", c.id, false)}
                    >
                      −
                    </button>
                  )}
                  {tray ? (
                    <button
                      className="ghost"
                      aria-pressed={done}
                      aria-label={(done ? "Undo " : "Done: ") + c.name}
                      onClick={tap}
                    >
                      {done ? "Undo" : "+ Again"}
                    </button>
                  ) : (
                    <Mins m={c.minutes} />
                  )}
                </article>
              );
            };
            // A weekly quota is planned for today with a tap, which moves it
            // up among today's commitments and into the planned time. When
            // the week can't be met without today, it is planned already and
            // says so; you can still take it off.
            const planPill = (c) => {
              const w = weekly(db, c, day),
                on = plannedOn(db, c, day, record);
              return (
                <button
                  className={"plan-pill" + (w.must ? " must" : "")}
                  aria-pressed={on}
                  aria-label={
                    (on ? "Not today: " : "Plan for today: ") + c.name
                  }
                  onClick={() => {
                    glide();
                    put("plan", c.id, on === w.must ? !on : undefined);
                  }}
                >
                  {on ? (w.must ? "Needed today" : "✓ Today") : "+ Today"}
                </button>
              );
            };
            const stackRow = (st, tray) => {
              const done = stackDone(db, record, st),
                tap = () => {
                  mark("stack", st.id, !done);
                  celebrate(st.id, !done);
                };
              return (
                <article
                  className={
                    (just === st.id ? "commit just" : "commit") +
                    (tray ? " tray-row" : "")
                  }
                  data-done={done || undefined}
                  key={st.id}
                >
                  {tray ? (
                    <Habits db={db} record={record} stack={st} />
                  ) : (
                    <Tick name={st.name} done={done} onClick={tap}>
                      <Habits db={db} record={record} stack={st} tick />
                    </Tick>
                  )}
                  <button
                    className="commit-open"
                    aria-label={"Open " + st.name}
                    onClick={() => unfold({ id: st.id })}
                  >
                    <span>
                      <h3>{st.name}</h3>
                      <Sub parts={[plural(st.steps.length, "habit")]} />
                    </span>
                    {!tray && <Mins m={stackMinutes(st, db)} />}
                    <More />
                  </button>
                  {tray && (
                    <button
                      className="ghost"
                      aria-pressed={done}
                      aria-label={"Undo " + st.name}
                      onClick={tap}
                    >
                      Undo
                    </button>
                  )}
                </article>
              );
            };
            const trayN = trayC.length + trayS.length;
            return (
              <>
                <Panel
                  title="Commitments"
                  note={
                    commitments.length
                      ? openC.length
                        ? openC.length + " open"
                        : "All done"
                      : null
                  }
                  full={commitments.length > 0 && !openC.length}
                  action={pencil("Manage commitments", () =>
                    manage("commitments"),
                  )}
                >
                  {[
                    [
                      "Today",
                      openC.filter(
                        (c) => !c.perWeek || plannedOn(db, c, day, record),
                      ),
                    ],
                    [
                      "This week",
                      openC.filter(
                        (c) => c.perWeek && !plannedOn(db, c, day, record),
                      ),
                    ],
                  ].map(
                    ([group, list], _, all) =>
                      list.length > 0 && (
                        <div className="cgroup" key={group}>
                          {all.every(([, l]) => l.length) && <h4>{group}</h4>}
                          {list.map((c) => commitRow(c))}
                        </div>
                      ),
                  )}
                  {!commitments.length && <p>Nothing due today.</p>}
                  {commitments.length > 0 && !openC.length && (
                    <p className="cleared">✓ All commitments done for today.</p>
                  )}
                </Panel>
                {db.stacks.length > 0 && openS.length > 0 && (
                  <Panel
                    title="Stacks"
                    note={openS.length + " open"}
                    action={pencil("Manage stacks", () => nav("Stacks"))}
                  >
                    {openS.map((st) => stackRow(st))}
                  </Panel>
                )}
                {trayN > 0 && (
                  <Panel
                    title="Done today"
                    note={trayN + " cleared"}
                    full
                    className={trayOpen ? "cleared-card open" : "cleared-card"}
                    action={
                      <button
                        className="fold"
                        aria-expanded={trayOpen}
                        aria-label={
                          trayOpen ? "Hide what is done" : "Show what is done"
                        }
                        onClick={() => setTray(!trayOpen)}
                      >
                        <More />
                      </button>
                    }
                  >
                    <div hidden={!trayOpen}>
                      {trayC.map((c) => commitRow(c, true))}
                      {trayS.map((st) => stackRow(st, true))}
                    </div>
                  </Panel>
                )}
              </>
            );
          })()}
          <Panel
            title="Daily vitals"
            action={<>{pencil("Customize vitals", () => manage("points"))}</>}
          >
            {measures.map((x) => {
              const v = ratings[x.id],
                given = v != null,
                // Rated ones fold to a line, a moment after the tap; a tap on
                // the line opens it again.
                held = given && settling.includes(x.id),
                shown = !given || held || changing === x.id;
              return (
                <article
                  className={shown ? "measure" : "measure folded"}
                  key={x.id}
                  data-unrated={!given || undefined}
                  data-held={held || undefined}
                >
                  <h3>
                    {given ? (
                      <button
                        className="vital"
                        aria-expanded={shown}
                        aria-label={x.name + ": " + (v || "Skipped")}
                        onClick={() => {
                          glide();
                          change(shown ? null : x.id);
                          if (shown)
                            settle(settling.filter((id) => id !== x.id));
                        }}
                      >
                        {x.name}
                      </button>
                    ) : (
                      x.name
                    )}
                  </h3>
                  {shown ? (
                    <div
                      className={wave?.id === x.id ? "scale wave" : "scale"}
                      key={wave?.id === x.id ? wave.n : "scale"}
                    >
                      {[1, 2, 3, 4, 5, 0].map((n, i, all) => (
                        <button
                          key={n}
                          aria-label={x.name + " " + (n || "Skip")}
                          aria-pressed={v === n}
                          data-was={(n && before[x.id] === n) || undefined}
                          style={{
                            "--d":
                              wave?.id === x.id
                                ? Math.abs(i - all.indexOf(wave.v))
                                : 0,
                          }}
                          onClick={() => rate(x.id, v === n ? undefined : n)}
                        >
                          {n || "Skip"}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="level" aria-hidden="true">
                      {v ? (
                        <>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <i key={n} data-on={n <= v || undefined} />
                          ))}
                          <b>{v}</b>
                        </>
                      ) : (
                        "Skipped"
                      )}
                    </div>
                  )}
                </article>
              );
            })}
            {!measures.length && (
              <button onClick={() => edit("points")}>Add a vital</button>
            )}
          </Panel>
          <DailySignals key={day} {...{ record, patch, status }} />
          <Notes {...{ db, day, record, patch, modal, pick, today }} />
        </div>
        <div>
          <Panel
            title="My tenets"
            note="Tap one to read it"
            action={pencil("Manage tenets", () => manage("tenets"))}
          >
            {db.tenets.filter(active).map((t, i) => (
              <article className="tenet" key={t.id}>
                <Ring on={1} of={1} color={colorOf(db, t.id)} />
                <div>
                  <h3>{t.name}</h3>
                </div>
                {/* Opens the affirmations at this one. */}
                <button
                  className="tenet-open"
                  aria-label={"Read " + t.name}
                  onPointerDown={getStage}
                  onClick={() => affirm(i + 1)}
                >
                  <More />
                </button>
              </article>
            ))}
            {!db.tenets.some(active) && (
              <button onClick={() => edit("tenets")}>Add a tenet</button>
            )}
          </Panel>
        </div>
      </div>
      <StackSheet
        {...{ db, record, mark, update, edit, modal }}
        open={opened}
        setOpen={unfold}
        finish={(id) => celebrate(id, true)}
      />
    </>
  );
}
// A quick note from anywhere: a slim tab on the screen's edge opens a small
// sheet; the note goes into today's notes with its time.
function QuickNote({ save }) {
  const [open, setOpen] = useState(false),
    [text, setText] = useState(""),
    [tone, setTone] = useState(null),
    [saved, setSaved] = useState(0);
  useEffect(() => {
    if (!saved) return;
    const id = setTimeout(() => setSaved(0), 1800);
    return () => clearTimeout(id);
  }, [saved]);
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    save(text.trim(), tone);
    buzz();
    setText("");
    setTone(null);
    setOpen(false);
    setSaved(Date.now());
  };
  return (
    <>
      <button
        className="qn-tab"
        aria-label="Quick note"
        onClick={() => setOpen(true)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="icon">
          <path d="M5 3h10l4 4v14H5z" />
          <path d="M15 3v4h4M8.5 11h7M8.5 14.5h7M8.5 18h4" />
        </svg>
      </button>
      {saved > 0 && (
        <div className="qn-toast" role="status" key={saved}>
          ✓ Saved to today's notes
        </div>
      )}
      <Modal close={() => setOpen(false)}>
        {open && (
          <form className="qn" onSubmit={submit}>
            <small className="kicker">Quick note · today</small>
            <textarea
              autoFocus
              aria-label="Quick note text"
              placeholder="What's on your mind?"
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="row qn-row">
              <div className="qn-tones">
                {[
                  ["good", "+ Good"],
                  ["bad", "− Bad"],
                ].map(([k, label]) => (
                  <button
                    type="button"
                    key={k}
                    className={"qn-tone " + k}
                    aria-pressed={tone === k}
                    onClick={() => setTone(tone === k ? null : k)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button className="primary" disabled={!text.trim()}>
                Save
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
// Notes: save as many as you like through the day; each keeps its time.
function Notes({ db, day, record, patch, modal, pick, today }) {
  const [draft, setDraft] = useState("");
  const list = notesOf(record);
  const time = (at) =>
    at
      ? new Date(at).toLocaleTimeString(undefined, {
          hour: "numeric",
          minute: "2-digit",
        })
      : "";
  // tone: "good" (green) or "bad" (pink).
  function save(tone) {
    const text = draft.trim();
    if (!text) return;
    patch({
      notes: [
        ...(record.notes || []),
        { id: uid(), at: new Date().toISOString(), text, tone },
      ],
    });
    setDraft("");
  }
  // Tapping a note's tone flips it, in case you picked the wrong one.
  const flip = (n) =>
    patch({
      notes: record.notes.map((x) =>
        x.id === n.id ? { ...x, tone: x.tone === "good" ? "bad" : "good" } : x,
      ),
    });
  function remove(n) {
    if (!confirm("Delete this note?")) return;
    if (n.id === "note") patch({ note: "" });
    else patch({ notes: record.notes.filter((x) => x.id !== n.id) });
  }
  const stack = (items, del) => (
    <ol className="notes">
      {items.map((n, i) => (
        <li key={n.id} style={{ "--i": i }} data-tone={n.tone}>
          {del && n.tone ? (
            <button
              className="note-tone"
              aria-label={"Mark as " + (n.tone === "good" ? "bad" : "good")}
              onClick={() => flip(n)}
            >
              {time(n.at)} · {n.tone}
            </button>
          ) : (
            <small>
              {time(n.at) || "Earlier"}
              {n.tone ? " · " + n.tone : ""}
            </small>
          )}
          <p>{n.text}</p>
          {del && (
            <button
              className="ghost note-x"
              aria-label="Delete note"
              onClick={() => remove(n)}
            >
              ×
            </button>
          )}
        </li>
      ))}
    </ol>
  );
  function all() {
    const days = Object.keys(db.days)
      .filter((d) => notesOf(db.days[d]).length)
      .sort()
      .reverse();
    modal(
      <div>
        <h2>All notes</h2>
        {!days.length && <p>No notes yet.</p>}
        <div className="notes-all">
          {days.map((d) => (
            <section key={d}>
              <button
                className="note-day"
                onClick={() => {
                  pick(d === today ? "" : d);
                  modal(null);
                }}
              >
                {display(d)} →
              </button>
              {stack(notesOf(db.days[d]))}
            </section>
          ))}
        </div>
        <div className="row footer">
          <button type="button" onClick={() => modal(null)}>
            Close
          </button>
        </div>
      </div>,
    );
  }
  return (
    <Panel
      title="Notes"
      note={list.length ? plural(list.length, "note") + " today" : null}
      action={<button onClick={all}>All notes</button>}
    >
      {list.length > 0 && stack(list, true)}
      <div className="note-new" data-draft={!!draft.trim() || undefined}>
        <textarea
          aria-label="New note"
          placeholder="A thought, what helped, what you'd change…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className="note-save">
          <button
            className="chip good"
            disabled={!draft.trim()}
            onClick={() => save("good")}
          >
            + Good
          </button>
          <button
            className="chip bad"
            disabled={!draft.trim()}
            onClick={() => save("bad")}
          >
            − Bad
          </button>
        </div>
      </div>
    </Panel>
  );
}
// A 24-hour ring: timed stacks at their hour, the rest of today's planned
// time ending at bedtime, and a hand for now.
function Dial({ db, record, day, update }) {
  const [now, tick] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => tick(new Date()), 60000);
    return () => clearInterval(id);
  }, []);
  const R = 108,
    mins = (hhmm) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3),
    pt = (m, r) => {
      const a = (m / 1440) * 2 * Math.PI - Math.PI / 2;
      return [Math.cos(a) * r, Math.sin(a) * r];
    },
    arc = (from, len, r) => {
      len = Math.max(6, Math.min(1439, len));
      const [x1, y1] = pt(from, r),
        [x2, y2] = pt(from + len, r);
      return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${r} ${r} 0 ${len > 720 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    };
  const nowM = now.getHours() * 60 + now.getMinutes(),
    isToday = day === dayOf(),
    stacks = db.stacks
      .filter((st) => stackDue(st, day) || stackDone(db, record, st))
      .map((st, i) => ({
        st,
        color: ["var(--c1)", "var(--c2)", "var(--c3)"][i % 3],
        len: stackMinutes(st, db) || 10,
        done: stackDone(db, record, st),
      })),
    timed = stacks.filter((x) => x.st.at),
    // Untimed planned time still open: commitments and untimed stacks.
    floating = planItems(db, day, record)
      .filter((x) => !(x.kind === "s" && x.item.at))
      .reduce((t, x) => t + x.left, 0),
    bed = db.dayEnds ? mins(db.dayEnds) : null;
  const setAt = (id, at) =>
    update(
      "stacks",
      db.stacks.map((s) =>
        s.id === id
          ? { ...s, at: /^([01]\d|2[0-3]):[0-5]\d$/.test(at) ? at : undefined }
          : s,
      ),
    );
  const [hx, hy] = pt(nowM, R - 30),
    [ox, oy] = pt(nowM, R + 9),
    fmt = (m) =>
      fmtClock(new Date(2000, 0, 1, Math.floor(m / 60) % 24, m % 60));
  return (
    <Panel title="Your day">
      <div className="dial">
        <svg viewBox="-150 -150 300 300" role="img" aria-label="Day dial">
          <circle r={R} className="dial-track" />
          {Array.from({ length: 24 }, (_, h) => {
            const [x1, y1] = pt(h * 60, R + 13),
              [x2, y2] = pt(h * 60, R + (h % 6 ? 17 : 22));
            return (
              <line key={h} x1={x1} y1={y1} x2={x2} y2={y2} className="tick" />
            );
          })}
          {[0, 6, 12, 18].map((h) => {
            const [x, y] = pt(h * 60, R + 34);
            return (
              <text key={h} x={x} y={y + 3} className="dial-hour">
                {h === 0
                  ? "12a"
                  : h === 12
                    ? "12p"
                    : h > 12
                      ? h - 12 + "p"
                      : h + "a"}
              </text>
            );
          })}
          {bed != null && floating > 0 && (
            <path
              d={arc(bed - floating, floating, R - 20)}
              className="dial-plan"
              pathLength="1"
            />
          )}
          {timed.map(({ st, color, len, done }, i) => (
            <path
              key={st.id}
              d={arc(mins(st.at), len, R)}
              className={done ? "dial-arc done" : "dial-arc"}
              style={{ "--col": color, "--i": i }}
              pathLength="1"
            />
          ))}
          {bed != null &&
            (() => {
              const [x, y] = pt(bed, R);
              return (
                <g className="dial-bed">
                  <circle cx={x} cy={y} r="9" />
                  <text x={x} y={y + 4}>
                    ☾
                  </text>
                </g>
              );
            })()}
          {isToday && (
            <g className="dial-now">
              <line x1={hx} y1={hy} x2={ox} y2={oy} />
              <circle cx={pt(nowM, R)[0]} cy={pt(nowM, R)[1]} r="5" />
            </g>
          )}
          <text y="-6" className="dial-time">
            {isToday ? fmtClock(now) : "—"}
          </text>
          <text y="16" className="dial-sub">
            {floating
              ? "~" + fmtMin(floating) + " planned"
              : "nothing left planned"}
          </text>
          {bed != null && floating > 0 && (
            <text y="32" className="dial-sub">
              start by {fmt((bed - floating + 1440) % 1440)}
            </text>
          )}
        </svg>
        <ul className="dial-key">
          {stacks.map(({ st, color, done }) => (
            <li
              key={st.id}
              style={{ "--col": color }}
              data-done={done || undefined}
            >
              <i />
              <span>{st.name}</span>
              {/* The native time picker opens from the chip itself. */}
              <label className="dial-at" data-empty={!st.at || undefined}>
                {st.at ? fmt(mins(st.at)) : "Set time"}
                <input
                  type="time"
                  aria-label={st.name + " starts at"}
                  value={st.at || ""}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker();
                    } catch {}
                  }}
                  onChange={(e) => setAt(st.id, e.target.value)}
                />
              </label>
              {st.at && (
                <button
                  type="button"
                  className="ghost dial-clear"
                  aria-label={"Clear " + st.name + " start time"}
                  onClick={() => setAt(st.id, "")}
                >
                  ×
                </button>
              )}
            </li>
          ))}
          {floating > 0 && bed != null && (
            <li className="plan">
              <i />
              <span>Still planned</span>
              <small>ends at bedtime</small>
            </li>
          )}
        </ul>
        {stacks.length > 0 && !timed.length && (
          <p className="readout-note">
            Tap Set time next to a stack to place it on the dial.
          </p>
        )}
        {!bed && (
          <p className="readout-note">
            Set “Day ends at” in Settings to place your planned time.
          </p>
        )}
      </div>
    </Panel>
  );
}
// Where a stack stands, in a line and in a row of lights: one per habit.
const stackNote = (db, record, st) => {
  const n = st.steps.length,
    on = st.steps.filter((x) => stepDone(db, record, x)).length,
    m = stackMinutes(st, db);
  return [
    n ? (on ? on + " of " : "") + plural(n, "habit") : "No habits yet",
    m > 0 && "~" + fmtMin(m),
  ]
    .filter(Boolean)
    .join(" · ");
};
// The colour of a commitment's first tenet; the palette's own for the rest.
const hueOf = (db, x) =>
  db.tenets.some((t) => t.id === x.tags?.[0])
    ? colorOf(db, x.tags[0])
    : "var(--c1)";
// How far along something is: a ring with a piece per time asked for. `on` is
// how many are lit, or which. One that is asked for once has a point of light
// in place of a number, or, where a
// tap ticks it, is empty until then.
function Ring({ on, of, color, label, done, tick }) {
  const n = Array.isArray(on) ? on.filter(Boolean).length : on,
    piece = 100 / Math.max(of, 1),
    gap = of > 1 ? Math.min(7, piece * 0.6) : 0;
  return (
    <svg
      className="ring"
      viewBox="0 0 40 40"
      style={{ "--tc": color }}
      data-done={done || undefined}
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
    >
      {Array.from({ length: Math.max(of, 1) }, (_, i) => (
        <circle
          key={i}
          cx="20"
          cy="20"
          r="17"
          pathLength="100"
          strokeDasharray={gap ? `${piece - gap} ${100 - piece + gap}` : null}
          strokeDashoffset={-(i * piece + gap / 2)}
          data-on={(Array.isArray(on) ? on[i] : i < n) || undefined}
        />
      ))}
      {done && n <= of ? (
        <path d="M13.5 20.5l4.5 4.5 8.5-9.5" />
      ) : of > 1 ? (
        <text x="20" y="24">
          {n}/{of}
        </text>
      ) : (
        !tick && <circle className="point" cx="20" cy="20" r="4" />
      )}
    </svg>
  );
}
// The ring is the button: a tap ticks it. It answers well outside its edge.
const Tick = ({ name, done, about, onClick, children }) => (
  <button
    className="tick"
    aria-pressed={done}
    aria-label={(done ? "Undo " : "Done: ") + name}
    aria-description={about}
    onClick={onClick}
  >
    {children}
  </button>
);
// How long it takes, at the end of its row.
const Mins = ({ m }) => (m > 0 ? <em className="mins">{fmtMin(m)}</em> : null);
// A ring with a piece per habit.
const Habits = ({ db, record, stack, tick }) => {
  const on = stack.steps.map((x) => stepDone(db, record, x)),
    n = on.filter(Boolean).length;
  return (
    <Ring
      on={on}
      of={on.length}
      color="var(--c1)"
      done={stackDone(db, record, stack)}
      label={n + " of " + plural(on.length, "habit") + " done"}
      tick={tick}
    />
  );
};
// The quiet line under a name.
const Sub = ({ parts }) => {
  const said = parts.filter(Boolean);
  return said.length ? <small className="sub">{said.join(" · ")}</small> : null;
};
// The day as a moon: a sliver when nothing is rated yet, full when all is.
function Moon({ lit }) {
  const x = 98,
    y = 72,
    r = 42,
    k = 0.1 + 0.9 * lit,
    // The edge between light and dark is half an ellipse, that bulges into
    // the light before half moon and into the dark after it.
    phase = `M${x} ${y - r}A${r} ${r} 0 0 1 ${x} ${y + r}A${r * Math.abs(1 - 2 * k)} ${r} 0 0 ${k > 0.5 ? 1 : 0} ${x} ${y - r}Z`;
  return (
    <svg viewBox="0 0 160 200" aria-hidden="true">
      <clipPath id="moon-disc">
        <circle cx={x} cy={y} r={r} />
      </clipPath>
      <linearGradient id="moon-light" x1="1" y1="0.2" x2="0" y2="0.8">
        <stop offset="0" stopColor="#fff" />
        <stop offset="1" stopColor="var(--c1)" />
      </linearGradient>
      <g transform={`rotate(-24 ${x} ${y})`}>
        <path className="halo wide" d={phase} />
        <path className="halo" d={phase} />
        <circle className="dark" cx={x} cy={y} r={r} />
        <g clipPath="url(#moon-disc)">
          <path className="soft" d={phase} />
          <path className="face" d={phase} />
        </g>
      </g>
    </svg>
  );
}
// What a stack is made of, one tap away: its habits to tick, add to and
// arrange. Today and Stacks open the same sheet. `open` is { id, editing }.
function StackSheet({
  db,
  record,
  mark,
  update,
  edit,
  modal,
  open,
  setOpen,
  finish,
}) {
  const stack = open && db.stacks.find((s) => s.id === open.id),
    editing = !!open?.editing;
  const steps = (stack?.steps || []).map((x) => stepOf(db, x)),
    ticked = steps.filter((x) => stepDone(db, record, x)).length,
    finished = !!stack && stackDone(db, record, stack);
  function save(next) {
    update(
      "stacks",
      db.stacks.map((s) => (s === stack ? { ...s, steps: next } : s)),
    );
    modal(null);
  }
  const raw = stack?.steps || [];
  // Add a habit: reuse a commitment (one Done for both), or write a new one.
  function habitAt(x) {
    const i = x ? raw.findIndex((y) => y.id === x.id) : raw.length,
      put = (step) => {
        const next = [...raw];
        next.splice(i, x ? 1 : 0, step);
        save(next);
      },
      free = db.commitments.filter(
        (c) => active(c) && !raw.some((y) => y.ref === c.id),
      );
    modal(
      x?.linked ? (
        <div>
          <h2>{x.name}</h2>
          <p>
            This habit is your commitment <b>{x.name}</b>. Its name and time
            come from the commitment, and ticking it here marks the commitment
            done too.
          </p>
          <div className="row footer">
            <button type="button" onClick={() => modal(null)}>
              Close
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => save(raw.filter((y) => y.id !== x.id))}
            >
              Remove from stack
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.target;
            if (!form.habit.value.trim()) return;
            put({
              id: x?.id || uid(),
              name: form.habit.value.trim(),
              minutes: Number(form.minutes.value) || 0,
            });
          }}
        >
          <h2>{x ? "Edit habit" : "Add habit"}</h2>
          {!x && free.length > 0 && (
            <>
              <label>Use a commitment · one tap does both</label>
              <div className="choices">
                {free.map((c) => (
                  <button
                    type="button"
                    className="chip"
                    key={c.id}
                    onClick={() =>
                      put({ id: uid(), name: c.name, minutes: 0, ref: c.id })
                    }
                  >
                    {withTime(c.name, c.minutes)}
                  </button>
                ))}
              </div>
              <label className="or">Or a new habit</label>
            </>
          )}
          <label>
            Habit
            <input
              autoFocus={!free.length || !!x}
              name="habit"
              maxLength={60}
              placeholder="Drink water"
              defaultValue={x?.name}
            />
          </label>
          <label>
            Takes about · minutes, optional
            <input
              type="number"
              min="0"
              max="1440"
              name="minutes"
              inputMode="numeric"
              placeholder="—"
              defaultValue={x?.minutes || ""}
            />
          </label>
          <div className="row footer">
            <button type="button" onClick={() => modal(null)}>
              Cancel
            </button>
            {x && (
              <button
                type="button"
                className="danger"
                onClick={() => save(raw.filter((y) => y.id !== x.id))}
              >
                Remove
              </button>
            )}
            <button className="primary">Save habit</button>
          </div>
        </form>
      ),
    );
  }
  return (
    <Sheet
      open={!!stack}
      close={() => setOpen(null)}
      kicker={stack?.detail || "Stack"}
      title={stack?.name}
      actions={
        <button
          aria-pressed={editing}
          className="ghost"
          onClick={() => setOpen({ ...open, editing: !editing })}
        >
          {editing ? "Done editing" : "Edit"}
        </button>
      }
    >
      {stack && (
        <>
          <p>{stackNote(db, record, stack)}</p>
          {steps.length > 0 && (
            <div className="stack-bar" aria-hidden="true">
              <i style={{ transform: `scaleX(${ticked / steps.length})` }} />
            </div>
          )}
          <ol className="checklist">
            {steps.map((x, i) => {
              const on = stepDone(db, record, x),
                meta = (
                  <>
                    <b>{num(i)}</b>
                    <span>{x.name}</span>
                    {x.linked && (
                      <em className="linked" title="Commitment">
                        commitment
                      </em>
                    )}
                    {x.minutes > 0 && <small>{fmtMin(x.minutes)}</small>}
                  </>
                );
              return (
                <li key={x.id} style={{ "--i": i }} data-done={on || undefined}>
                  {editing ? (
                    <>
                      <button className="check edit" onClick={() => habitAt(x)}>
                        {meta}
                      </button>
                      <button
                        className="ghost icon-btn"
                        aria-label={"Move " + x.name + " up"}
                        disabled={!i}
                        onClick={() => save(reorder(raw, i, i - 1))}
                      >
                        ↑
                      </button>
                      <button
                        className="ghost icon-btn"
                        aria-label={"Move " + x.name + " down"}
                        disabled={i === steps.length - 1}
                        onClick={() => save(reorder(raw, i, i + 1))}
                      >
                        ↓
                      </button>
                    </>
                  ) : (
                    <button
                      className="check"
                      aria-pressed={on}
                      aria-label={(on ? "Undo " : "Done: ") + x.name}
                      onClick={() => {
                        mark("step", x.id, !on, stack.id);
                        if (!on) buzz();
                        // The last habit finishes the stack.
                        if (!on && ticked === steps.length - 1)
                          finish?.(stack.id);
                      }}
                    >
                      <i className="box" aria-hidden="true" />
                      {meta}
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
          <button className="ghost add" onClick={() => habitAt()}>
            {steps.length ? "+ Add habit" : "+ Add the first habit"}
          </button>
          {editing ? (
            <div className="row stack-actions">
              <button className="ghost" onClick={() => edit("stacks", stack)}>
                Name, time & days
              </button>
              <button
                className="danger"
                onClick={() => {
                  if (confirm("Remove this stack and its habits?"))
                    update(
                      "stacks",
                      db.stacks.filter((s) => s !== stack),
                    );
                }}
              >
                Delete stack
              </button>
            </div>
          ) : (
            steps.length > 0 && (
              <button
                className={finished ? "chip all" : "chip go all"}
                aria-pressed={finished}
                onClick={() => {
                  mark("stack", stack.id, !finished);
                  if (!finished) (finish || buzz)(stack.id);
                }}
              >
                {finished
                  ? "✓ Stack done"
                  : ticked
                    ? "Done all · " + ticked + " of " + steps.length
                    : "Done all"}
              </button>
            )
          )}
        </>
      )}
    </Sheet>
  );
}
function Stacks({ db, edit, update, record, mark, modal, day }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <Panel
        title="My stacks"
        note={plural(db.stacks.length, "stack")}
        action={
          <button
            className="primary"
            onClick={() => edit("stacks", null, (id) => setOpen({ id }))}
          >
            New stack
          </button>
        }
      >
        {!db.stacks.length && (
          <p>A stack chains habits you do in a row, like a morning routine.</p>
        )}
        <div className="lib">
          {db.stacks.map((st, i) => {
            const finished = stackDone(db, record, st);
            return (
              <article
                key={st.id}
                className="lib-card"
                data-done={finished || undefined}
                style={{ "--i": i }}
              >
                {st.steps.length > 0 ? (
                  <Tick
                    name={st.name}
                    done={finished}
                    onClick={() => {
                      mark("stack", st.id, !finished);
                      if (!finished) buzz();
                    }}
                  >
                    <Habits db={db} record={record} stack={st} tick />
                  </Tick>
                ) : (
                  <Habits db={db} record={record} stack={st} />
                )}
                <button
                  className="lib-open"
                  aria-label={"Open " + st.name}
                  onClick={() => setOpen({ id: st.id })}
                >
                  <h3>{st.name}</h3>
                  <Sub
                    parts={[
                      fmtMin(stackMinutes(st, db)),
                      plural(st.steps.length, "habit"),
                    ]}
                  />
                  <More />
                </button>
                <button
                  className="icon-btn"
                  aria-label={"Edit " + st.name}
                  onClick={() => setOpen({ id: st.id, editing: true })}
                >
                  {glyph("edit")}
                </button>
              </article>
            );
          })}
        </div>
      </Panel>
      <StackSheet
        {...{ db, record, mark, update, edit, modal, open, setOpen }}
      />
      <Dial {...{ db, record, day, update }} />
    </>
  );
}
const fmtSince = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(d.slice(0, 4) === dateKey().slice(0, 4) ? {} : { year: "numeric" }),
  });
const fmtShort = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
const Analysis = React.memo(function Analysis({ db, day }) {
  const [period, set] = useState(90),
    [why, setWhy] = useState(false);
  const start =
      period === "YTD" ? day.slice(0, 4) + "-01-01" : shift(day, 1 - period),
    len =
      Math.round(
        (new Date(day + "T12:00:00") - new Date(start + "T12:00:00")) / 864e5,
      ) + 1,
    dates = Array.from({ length: len }, (_, i) => shift(start, i)),
    prior = Array.from({ length: len }, (_, i) => shift(start, i - len));
  const ratingsOf = (points, days) => {
    const values = [];
    for (const d of days) {
      const ratings = db.days[d]?.ratings;
      if (!ratings) continue;
      for (const p of points)
        if (score(ratings[p.id])) values.push(ratings[p.id]);
    }
    return values;
  };
  // Weeks (Sunday to Saturday) that overlap the period.
  const weeks = [];
  for (let w = weekStart(start); w <= day; w = shift(w, 7))
    weeks.push(
      Array.from({ length: 7 }, (_, i) => shift(w, i)).filter(
        (d) => d >= start && d <= day,
      ),
    );
  // A week is pulled toward the tenet's usual level over all history up to
  // `day`, so a week keeps the same score whichever period is picked.
  const history = Object.keys(db.days).filter((d) => d <= day);
  const tenets = db.tenets.filter(active).map((t) => {
    const pts = db.points.filter((p) => p.tags.includes(t.id)),
      now = ratingsOf(pts, dates),
      usual = avg(ratingsOf(pts, history)) ?? 3;
    return {
      ...t,
      color: colorOf(db, t.id),
      mean: avg(now),
      n: now.length,
      values: weeks.map((w) => weighted(ratingsOf(pts, w), usual)),
    };
  });
  const all = ratingsOf(db.points, dates),
    before = ratingsOf(db.points, prior),
    mean = avg(all),
    delta = all.length >= 3 && before.length >= 3 ? mean - avg(before) : null,
    label = period === "YTD" ? "year to date" : period + " days",
    weekly = tenets.flatMap((t) => t.values.filter((v) => v != null)),
    lo = weekly.length ? Math.max(1, Math.min(...weekly) - 0.25) : 1,
    hi = weekly.length ? Math.min(5, Math.max(...weekly) + 0.1) : 5,
    // Skip the empty weeks before the first rating so the strips start with data.
    from = Math.max(
      0,
      Math.min(
        ...tenets.map((t) => {
          const i = t.values.findIndex((v) => v != null);
          return i < 0 ? Infinity : i;
        }),
      ),
    ),
    shown = from === Infinity ? 0 : from,
    parts = breakdown(db, dates, tenets, UNLINKED),
    SEG = 30,
    lit = mean == null ? 0 : Math.round((mean / 5) * SEG),
    early = all.length > 0 && all.length < 7,
    spanned = weeks.length - shown,
    kept = keeping(db, weeks, day, {
      stackDue,
      scheduled,
      live: liveOn,
      isDone,
      weekStart,
      shift,
      colorOf,
    }),
    mood = moods(db, dates, notesOf),
    // How much of a tenet's commitments you kept: the average keep rate of
    // the commitments linked to it, beside how it felt (its ratings).
    keptOf = (t) => {
      const rates = kept
        .filter(
          (k) =>
            k.rate != null &&
            db.commitments.some((c) => c.id === k.id && c.tags.includes(t.id)),
        )
        .map((k) => k.rate);
      return rates.length ? avg(rates) : null;
    },
    // Measures as trend lines, each in its own colour, in a fixed order.
    measureList = db.points.filter(active),
    lineColor = Object.fromEntries(
      measureList.map((p, i) => [p.id, SERIES[i % SERIES.length]]),
    ),
    lines = trends(db, dates, measureList),
    // Commitments and stacks as a punch card of the period's last 5 weeks.
    card = punch(db, dates, day, { due, isDone, stackDue, stackDone }),
    reads = readings(db, dates, day),
    keptBy = Object.fromEntries(kept.map((k) => [k.id, k])),
    punchRows = card.rows.map((r) => {
      const c = db.commitments.find((x) => x.id === r.id),
        t = c && db.tenets.find((x) => !x.archived && c.tags.includes(x.id));
      return {
        ...r,
        name: c?.name ?? db.stacks.find((x) => x.id === r.id)?.name,
        color: t ? colorOf(db, t.id) : "var(--c1)",
        rate: keptBy[r.id]?.rate ?? null,
      };
    }),
    motion = db.motion;
  return (
    <>
      <div className="choices seg periods">
        {[7, 30, 90, "YTD"].map((n) => (
          <button
            key={n}
            className="chip"
            aria-pressed={n === period}
            onClick={() => set(n)}
          >
            {n === "YTD" ? "YTD" : n + "D"}
          </button>
        ))}
      </div>
      <Panel
        className="readout"
        key={"r" + period}
        title="Weighted average"
        note={
          <>
            {label} · {plural(all.length, "rating")}
            {early && <em className="early">Early read</em>}
          </>
        }
      >
        <div className="hud-big">
          <b>
            <Count value={mean} on={motion} />
          </b>
          <span className="of">/5</span>
          {delta != null && (
            <small className={delta >= 0 ? "up" : "down"}>
              {delta >= 0 ? "▲ +" : "▼ "}
              {delta.toFixed(2)}
            </small>
          )}
        </div>
        <Meter
          n={SEG}
          value={mean}
          colors={parts.length ? segments(parts, lit) : undefined}
          prev={delta == null ? null : avg(before)}
          label={
            mean == null
              ? "No ratings yet"
              : `${mean.toFixed(2)} of 5` +
                (delta == null ? "" : `, previous ${avg(before).toFixed(2)}`)
          }
        />
        {delta != null && (
          <p className="readout-note">
            <i /> previous {period === "YTD" ? "period" : label}{" "}
            {avg(before).toFixed(2)}
          </p>
        )}
        {early && (
          <p className="readout-note">
            Based on {plural(all.length, "rating")}. It settles as you rate
            more.
          </p>
        )}
        {parts.length > 0 && (
          <Door onClick={() => setWhy(true)}>Where it comes from</Door>
        )}
        {!all.length && <p>Rate a vital on Today to start your history.</p>}
        <Sheet
          open={why && parts.length > 0}
          close={() => setWhy(false)}
          kicker={"Weighted average · " + label}
          title="Where it comes from"
        >
          <div className="parts">
            {parts.map((x, i) => (
              <div
                className="part"
                key={x.id}
                style={{ "--tc": x.color, "--i": i }}
              >
                <i />
                <span>{x.name}</span>
                <small>
                  <u style={{ width: x.share * 100 + "%" }} />
                  {Math.round(x.share * 100)}%
                </small>
                <b>
                  <Count value={x.part} on={motion} />
                </b>
              </div>
            ))}
            <div className="part total">
              <span>Weighted average</span>
              <b>{mean?.toFixed(2)}</b>
            </div>
          </div>
        </Sheet>
      </Panel>
      {tenets.length > 0 && (
        <Panel className="signals" key={"s" + period} title="Tenets">
          <Columns
            Count={Count}
            motion={motion}
            tenets={tenets.map((t) => {
              const tr = trend(t.values);
              return {
                ...t,
                kept: keptOf(t),
                arrow:
                  tr && Math.abs(tr.change) >= 0.05
                    ? tr.change > 0
                      ? "up"
                      : "down"
                    : null,
              };
            })}
          />
        </Panel>
      )}
      {lines.lines.length > 0 && (
        <TrendChart
          data={lines}
          colors={lineColor}
          fmt={fmtShort}
          label={`Vitals over ${label}`}
          key={"q" + period}
        />
      )}
      {mood.good + mood.bad > 0 && (
        <Panel
          className="mood"
          key={"m" + period}
          title="Notes"
          note={
            <>
              <span className="good">{mood.good} good</span> ·{" "}
              <span className="bad">{mood.bad} bad</span>
            </>
          }
        >
          <div className="mood-bar" aria-hidden="true">
            <i className="good" style={{ flexGrow: mood.good }} />
            <i className="bad" style={{ flexGrow: mood.bad }} />
          </div>
          <div
            className="mood-days"
            role="img"
            aria-label={`Notes by day: ${mood.good} good, ${mood.bad} bad`}
          >
            {mood.cells.map((c, i) => (
              <i key={i} data-tone={c || undefined} style={{ "--i": i }} />
            ))}
          </div>
          {mood.lift && (
            <p className="readout-note">
              Days with mostly good notes average {mood.lift.good.toFixed(1)};
              mostly bad, {mood.lift.bad.toFixed(1)}.
            </p>
          )}
        </Panel>
      )}
      {punchRows.length > 0 && (
        <Panel className="kept" key={"k" + period} title="Commitments & stacks">
          <Punch
            rows={
              reads
                ? [
                    {
                      id: "read",
                      name: "Tenets",
                      color: "var(--c1)",
                      ...reads,
                    },
                    ...punchRows,
                  ]
                : punchRows
            }
            days={card.days}
            fmt={fmtShort}
          />
          {reads?.lift && (
            <p className="readout-note">
              Days you read your affirmations average {reads.lift.on.toFixed(1)}
              ; days you didn't, {reads.lift.off.toFixed(1)}.
            </p>
          )}
        </Panel>
      )}
      <SignalAnalysis
        {...{
          dates,
          db,
          rows: db.points.filter(active),
        }}
      />
    </>
  );
});
// Every Done and Undo on commitments and stacks, newest first.
function DoneLog({ db }) {
  const [open, setOpen] = useState(false),
    [n, more] = useState(40),
    foot = useRef();
  const log = (db.log || []).slice().reverse(),
    when = (at) =>
      new Date(at).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
  // More of it is drawn as its end comes near.
  useEffect(() => {
    if (!open || !foot.current) return;
    const near = new IntersectionObserver(
      ([e]) => e.isIntersecting && more((k) => k + 60),
      { rootMargin: "400px" },
    );
    near.observe(foot.current);
    return () => near.disconnect();
  }, [open, n]);
  return (
    <Panel title="Done log" note={plural(log.length, "entry", "entries")}>
      {log.length ? (
        <Door
          label="Open the done log"
          value={when(log[0].at)}
          onClick={() => (more(40), setOpen(true))}
        >
          {log[0].done ? "✓" : "↺"} {log[0].name}
        </Door>
      ) : (
        <p>Tap Done on a commitment or stack and it shows up here.</p>
      )}
      <Sheet
        open={open}
        close={() => setOpen(false)}
        kicker={plural(log.length, "entry", "entries")}
        title="Done log"
      >
        <ol className="donelog">
          {log.slice(0, n).map((e, i) => (
            <li
              key={log.length - i}
              data-undo={!e.done || undefined}
              style={{ "--i": Math.min(i, 12) }}
            >
              <time dateTime={e.at}>{when(e.at)}</time>
              <b>{e.done ? "✓" : "↺"}</b>
              <span>{e.name}</span>
              <small>
                {e.kind}
                {e.via === "widget" ? " · widget" : ""}
                {e.day !== dayOf(new Date(e.at)) ? " · for " + e.day : ""}
              </small>
            </li>
          ))}
        </ol>
        {n < log.length && <div ref={foot} />}
      </Sheet>
    </Panel>
  );
}
function Settings({ status, db, update, replace, hue }) {
  const [colours, setColours] = useState(false);
  function backup() {
    const data = JSON.stringify(db);
    if (window.AlignNative) return window.AlignNative.backup(data);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([data], { type: "application/json" }),
    );
    a.download = "align-" + dateKey() + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function restore(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const next = migrate(JSON.parse(await file.text()));
      if (!validate(next)) throw Error();
      if (confirm("Replace all current data with this backup?"))
        replace({
          ...next,
          rules: next.rules?.map((r) => ({ ...r, paused: true })),
        });
    } catch {
      alert("Could not read this ALIGN backup. Your data is unchanged.");
    }
  }
  return (
    <div className="grid">
      <Panel title="Profile">
        <label>
          Your name
          <input
            value={db.name || ""}
            maxLength={60}
            placeholder="Shown in your welcome"
            onChange={(e) => update("name", e.target.value)}
          />
        </label>
        <label>
          Persona line
          <input
            value={db.persona || ""}
            maxLength={120}
            placeholder="Calm, curious, relentless."
            onChange={(e) => update("persona", e.target.value)}
          />
        </label>
        <p>Shown at the top of your affirmations.</p>
        <label>
          Day ends at · optional
          <input
            type="time"
            value={db.dayEnds || ""}
            onChange={(e) => update("dayEnds", e.target.value || undefined)}
          />
        </label>
        <p>
          With a bedtime set, Today tells you when to start so everything with a
          time on it still fits. The evening check-in comes up four hours before
          it.
        </p>
      </Panel>
      <TrackingSettings status={status} />
      <Panel title="Appearance">
        <Door
          label="Choose colours"
          value={
            <>
              <u className="ink-line" />
              {hue}
            </>
          }
          onClick={() => setColours(true)}
        >
          {(db.palette ?? RANDOM) === RANDOM ? "Random colours" : "Colours"}
        </Door>
        <Sheet
          open={colours}
          close={() => setColours(false)}
          kicker="Appearance"
          title="Colours"
        >
          <p>
            Random fades to a new gradient about every 40 seconds while you use
            ALIGN. Tap the logo to shuffle now.
          </p>
          <div className="swatches">
            {[[RANDOM], ...PALETTES].map(([name, colors]) => (
              <button
                key={name}
                className="swatch"
                aria-pressed={(db.palette ?? RANDOM) === name}
                onClick={() => update("palette", name)}
              >
                <i
                  style={{
                    background: colors
                      ? `linear-gradient(90deg, ${colors.join(", ")})`
                      : undefined,
                  }}
                  className={colors ? "" : "random"}
                />
                {name}
              </button>
            ))}
          </div>
        </Sheet>
        <button
          className="chip"
          aria-pressed={db.motion}
          onClick={() => update("motion", !db.motion)}
        >
          Motion {db.motion ? "on" : "off"}
        </button>
      </Panel>
      <DoneLog db={db} />
      <Panel title="Your data">
        <p>
          Saved only on this device. Keep a copy before uninstalling, clearing
          storage or switching devices.
        </p>
        <AutoBackup />
        <button className="chip" onClick={backup}>
          Export backup
        </button>
        <label className="file">
          <span>Restore a backup</span>
          <input
            type="file"
            accept=".json,application/json"
            onChange={restore}
          />
        </label>
        <button
          className="danger"
          onClick={() => {
            if (
              confirm(
                "Erase all tenets, vitals, commitments, stacks, links and history on this device? Export a backup first if you might want them back.",
              )
            )
              replace({ ...initial(), palette: db.palette, motion: db.motion });
          }}
        >
          Erase all data
        </button>
      </Panel>
    </div>
  );
}
function load() {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return initial();
    const db = JSON.parse(raw);
    if (validate(db)) return migrate(db);
  } catch {}
  return null;
}
// Work that nobody is waiting to see (saving, the widgets) runs once the
// result of a tap is on screen, not before it. It never waits past the app
// being put away.
function useAfterPaint(work, deps) {
  useEffect(() => {
    let done = false,
      timer;
    const run = () => {
        if (done) return;
        done = true;
        work();
      },
      away = () => document.hidden && run();
    if (document.hidden) return run();
    const frame = requestAnimationFrame(() => (timer = setTimeout(run)));
    document.addEventListener("visibilitychange", away);
    addEventListener("pagehide", run);
    return () => {
      done = true;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", away);
      removeEventListener("pagehide", run);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
function App() {
  const [db, set] = useState(load),
    status = useTracking(set),
    [page, nav] = useState("Today"),
    [type, setType] = useState("tenets"),
    [selected, select] = useState(""),
    [turned, setTurned] = useState(0),
    [today, clock] = useState(() => dayOf()),
    [dialog, modal] = useState(null),
    [err, warn] = useState(false),
    [randomHue, setRandomHue] = useState(() => pickIndex()),
    // Which poster the affirmations opened on, or null when closed.
    [affirming, setAffirming] = useState(null),
    // The day the evening check-in is open for, which it keeps even past the
    // rollover; and whether it is time for it.
    [checking, setChecking] = useState(null),
    [evening, setEvening] = useState(() => !!db && isEvening(db)),
    reading = affirming != null || checking != null,
    closePosters = useCallback(
      () => (setAffirming(null), setChecking(null)),
      [],
    );
  // The header, tab bar and title switch at once on a tap; the page body
  // follows from a background render that yields to the browser, so the
  // title's glitch starts right away instead of after the new page is built.
  const view = useDeferredValue(page);
  // Once the app has settled, build the other main pages while the phone
  // is idle. It is a background render: a tap interrupts it.
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    const later = window.requestIdleCallback || ((f) => setTimeout(f, 200)),
      id = setTimeout(
        () => later(() => startTransition(() => setWarm(true))),
        1500,
      );
    return () => clearTimeout(id);
  }, []);
  // The posters' light and typefaces are made ready ahead of time too, so
  // opening them is only a matter of showing them.
  const posters = !!db?.tenets.some(active) || !!db?.points.some(active);
  useEffect(() => {
    if (!warm || !posters) return;
    const later = window.requestIdleCallback || ((f) => setTimeout(f, 200)),
      id = setTimeout(
        () =>
          later(() => {
            getStage();
            later(addFaces);
          }),
        600,
      );
    return () => clearTimeout(id);
  }, [warm, posters]);
  // On Random, drift to a new gradient about every 40 seconds while the app
  // is open. Changing every colour takes the phone a moment, so it waits for
  // a pause: never under a finger, while typing or scrolling, or while the
  // affirmations or a sheet are up.
  const drifting =
    (db?.palette ?? RANDOM) === RANDOM && !!db?.motion && !reading && !dialog;
  useLivePalette(resolve(db?.palette ?? RANDOM, randomHue)[1], !!db?.motion);
  useEffect(() => {
    if (!drifting) return;
    let id,
      last = 0;
    const touch = () => (last = Date.now()),
      signs = ["pointerdown", "touchmove", "wheel", "scroll", "keydown"],
      wait = (ms) => {
        id = setTimeout(() => {
          const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(
            document.activeElement?.tagName,
          );
          if (
            !document.hidden &&
            (typing ||
              Date.now() - last < 4000 ||
              document.querySelector("dialog[open]"))
          )
            return wait(3000);
          if (!document.hidden) setRandomHue((i) => pickIndex(i));
          wait(40000);
        }, ms);
      },
      how = { capture: true, passive: true };
    signs.forEach((e) => addEventListener(e, touch, how));
    wait(40000);
    return () => {
      clearTimeout(id);
      signs.forEach((e) => removeEventListener(e, touch, how));
    };
  }, [drifting]);
  useEffect(() => {
    const tick = () => {
      if (document.hidden) return;
      clock(dayOf());
      setEvening(!!db && isEvening(db));
    };
    tick();
    const id = setInterval(tick, 15000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [db?.dayEnds]);
  useAfterPaint(() => {
    if (!db) return;
    try {
      localStorage.setItem(key, JSON.stringify(db));
      warn(false);
    } catch {
      warn(true);
    }
  }, [db]);
  // After the save above, so a copy never holds less than the phone does.
  const unsafe = useAutoBackup(db);
  // A widget can open the app straight into the affirmations: the app asks
  // Android for the request once it is ready, and again when a widget is
  // tapped while it is open.
  useEffect(() => {
    if (!db) return;
    window.alignOpen = () => {
      const what = window.AlignNative?.takeOpen?.();
      if (what === "affirm" && db.tenets.some(active)) setAffirming(0);
    };
    window.alignOpen();
    return () => delete window.alignOpen;
  }, [db]);
  // Keep the home-screen widget current, and apply taps made on it.
  const lastWidget = useRef(null);
  useAfterPaint(() => {
    if (!db || !window.AlignNative?.widget) return;
    const left = planItems(db, today, db.days[today] || {}).reduce(
        (t, x) => t + x.left,
        0,
      ),
      // On Random the app drifts every 40 s; the widgets take one palette a
      // day instead, so they aren't redrawn each time it moves.
      hue = resolve(
        db.palette ?? RANDOM,
        Math.floor(Date.parse(today + "T12:00:00Z") / 864e5) % PALETTES.length,
      ),
      payload = JSON.stringify({
        ...widgetState(
          db,
          today,
          {
            left,
            startBy:
              db.dayEnds && left ? fmtClock(clockAt(db.dayEnds, left)) : "",
          },
          status,
        ),
        // The widgets wear the app's current palette.
        palette: PALETTES.indexOf(hue),
        colors: hue[1],
      });
    if (lastWidget.current === payload) return;
    window.AlignNative.widget(payload);
    lastWidget.current = payload;
  }, [db, today, status]);
  useEffect(() => {
    window.alignWidgetSync = () => {
      let queue = [];
      try {
        queue = JSON.parse(window.AlignNative?.takeWidgetQueue?.() || "[]");
      } catch {}
      if (Array.isArray(queue) && queue.length) {
        lastWidget.current = null;
        set((prev) => prev && queue.reduce(applyWidget, prev));
      }
    };
    window.alignWidgetSync();
    return () => delete window.alignWidgetSync;
  }, []);
  useEffect(() => {
    if (db?.rules?.some((r) => r.auto && !r.paused))
      set((prev) => runRules(prev, today, status));
  }, [db, status, today]);
  if (!db)
    return (
      <main>
        Unable to open local data. Nothing was overwritten. Check device storage
        and restart.
      </main>
    );
  const day = selected || today,
    record = db.days[day] || {};
  // Measures and commitments keep commitment tenets in step (syncTenets).
  const update = (k, v) =>
    set((prev) => {
      const next = { ...prev, [k]: v };
      return k === "points" || k === "commitments" ? syncTenets(next) : next;
    });
  const patch = (v) => set((prev) => manual(prev, day, v));
  // A Done / Undo tap: commitments, linked habits and stacks move together,
  // and every item that flipped goes in the log.
  const mark = (kind, id, done, stackId) =>
    set((prev) => {
      const r = tap(prev, prev.days[day] || {}, kind, id, done, stackId);
      return r.events.reduce(
        (next, e) => logDone(next, { ...e, day }),
        manual(prev, day, { actual: r.actual, done: r.done }),
      );
    });
  // Every tenet has gone by once more today.
  const markRead = () =>
    set((prev) =>
      manual(prev, today, { read: (prev.days[today]?.read || 0) + 1 }),
    );
  // An answer in the evening check-in. The page under it can take its time.
  const rate = (id, v) =>
    startTransition(() =>
      set((prev) =>
        manual(prev, checking, {
          ratings: { ...prev.days[checking]?.ratings, [id]: v },
        }),
      ),
    );
  const pending = (db.rules || []).filter(
    (r) => !r.auto && evaluate(db, today, r, status).state === "Ready",
  ).length;
  // Tabs visited, so Android's Back steps back through them before leaving.
  const trail = useRef([]);
  // To another day, which comes in from the side it lies on.
  const turn = (next) => {
    const to = next || today;
    if (to !== day) setTurned(to < day ? -1 : 1);
    select(next);
  };
  const go = (p) => {
    setTurned(0);
    if (p !== page)
      trail.current = [...trail.current.filter((x) => x !== p), page].slice(-8);
    nav(p);
    window.scrollTo(0, 0);
  };
  // Back closes what's open first, then returns to earlier tabs, then Today.
  // Returns false when there's nothing left, and the app may close.
  useEffect(() => {
    window.alignBack = () => {
      // Leaves the way Finish does.
      if (reading)
        return (
          dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })),
          true
        );
      if (closeTop()) return true;
      if (selected) return (turn(""), true);
      const prev = trail.current.pop() || (page !== "Today" && "Today");
      if (!prev) return false;
      setTurned(0);
      nav(prev);
      window.scrollTo(0, 0);
      return true;
    };
  });
  const manage = (k) => {
    setType(k);
    go("Library");
  };
  function edit(k, item, after) {
    modal(
      <Editor
        type={k}
        item={item}
        db={db}
        close={() => modal(null)}
        save={(x) => {
          update(
            k,
            item ? db[k].map((y) => (y.id === x.id ? x : y)) : [...db[k], x],
          );
          modal(null);
          after?.(x.id);
        }}
      />,
    );
  }
  const live = db.points.filter(active),
    rated = live.filter((x) => score(record.ratings?.[x.id])).length;
  const hue = resolve(db.palette ?? RANDOM, randomHue);
  const shuffle = () => {
    const cur = PALETTES.indexOf(hue);
    setRandomHue(pickIndex(cur));
    if ((db.palette ?? RANDOM) !== RANDOM) update("palette", RANDOM);
  };
  const strip = {
    Today: live.length
      ? rated + " of " + live.length + " rated"
      : "Day 001 // empty",
    Library:
      plural(db.tenets.filter(active).length, "tenet") +
      " // " +
      plural(live.length, "vital"),
    Stacks: plural(db.stacks.length, "stack"),
    Automations: pending + " pending",
    Analysis: "Analysis // local only",
    Settings: "Saved on this device",
  }[page];
  return (
    <div className={db.motion ? "app" : "app still"}>
      <Glow
        colors={hue[1]}
        motion={db.motion}
        paused={reading || db.name == null}
      />
      <header>
        <div className="wrap row">
          <strong>
            <button
              className="brand"
              aria-label="Shuffle colours"
              title="Shuffle colours"
              onClick={shuffle}
            >
              <img src={logo} alt="" />
            </button>
            ALIGN
          </strong>
          <nav
            style={{
              "--tab": tabs.indexOf(page === "Automations" ? "Library" : page),
            }}
          >
            {/* The open tab's icon is drawn in the palette's colours. */}
            <svg className="ink" aria-hidden="true">
              <linearGradient
                id="tab-ink"
                gradientUnits="userSpaceOnUse"
                x1="3"
                y1="4"
                x2="21"
                y2="20"
              >
                <stop stopColor="var(--c1)" />
                <stop offset=".55" stopColor="var(--c2)" />
                <stop offset="1" stopColor="var(--c3)" />
              </linearGradient>
            </svg>
            {tabs.map((p) => (
              <button
                key={p}
                aria-label={short[p] ? p : undefined}
                aria-current={
                  page === p || (p === "Library" && page === "Automations")
                    ? "page"
                    : undefined
                }
                onClick={() => {
                  if (p === "Today") select("");
                  go(p);
                }}
              >
                <Icon name={p} />
                <span className="long">{p}</span>
                <span className="short">{short[p] || p}</span>
              </button>
            ))}
          </nav>
          <small className="status">
            {err ? "Save failed" : "Local // offline"}
            <i className="pulse" />
          </small>
        </div>
      </header>
      <div className="strip">
        <div className="wrap row">
          {!err &&
          page === "Today" &&
          live.some((x) => record.ratings?.[x.id] == null) ? (
            <button
              className="strip-go"
              aria-label={strip + ". Go to the next one to rate"}
              onClick={() =>
                document.querySelector("[data-unrated]")?.scrollIntoView({
                  block: "center",
                  behavior: db.motion ? "smooth" : "auto",
                })
              }
            >
              {strip} <i aria-hidden="true">↓</i>
            </button>
          ) : (
            <span>{err ? "Save failed" : strip}</span>
          )}
          <span>Hue: {hue[0]}</span>
        </div>
      </div>
      <main
        className="wrap"
        data-stale={view !== page || undefined}
        data-turn={turned || undefined}
        style={{ "--turn": turned }}
      >
        {err && (
          <p role="alert">
            Storage full. Export a backup now. Changes may be lost.
          </p>
        )}
        {unsafe && page !== "Settings" && (
          <p role="alert" className="row">
            Automatic backup is not working.
            <button onClick={() => go("Settings")}>Fix it</button>
          </p>
        )}
        <div className="hero">
          <Field
            colors={hue[1]}
            motion={db.motion}
            paused={reading || db.name == null || !!dialog}
          />
          <div>
            {["Library", "Settings", "Automations"].includes(page) ? (
              <small>
                {
                  {
                    Automations: "Library · " + pending + " pending today",
                    Library: "Your system, your words",
                    Settings: "Personal settings",
                  }[page]
                }
              </small>
            ) : (
              <div className="date">
                <label>
                  {page === "Analysis"
                    ? "Through " +
                      new Date(day + "T12:00:00").toLocaleDateString("en-US", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      })
                    : display(day)}
                  <input
                    aria-label="Choose date"
                    type="date"
                    value={day}
                    max={today}
                    min="1900-01-01"
                    onChange={(e) => {
                      if (e.target.value && e.target.validity.valid)
                        turn(e.target.value === today ? "" : e.target.value);
                    }}
                  />
                </label>
                <span className="day-step">
                  <button
                    className="ghost"
                    aria-label="Previous day"
                    onClick={() => turn(shift(day, -1))}
                  >
                    ‹
                  </button>
                  <button
                    className="ghost"
                    aria-label="Next day"
                    disabled={day >= today}
                    onClick={() => {
                      const next = shift(day, 1);
                      turn(next >= today ? "" : next);
                    }}
                  >
                    ›
                  </button>
                </span>
                {selected && <button onClick={() => turn("")}>Today</button>}
              </div>
            )}
            {(() => {
              const title = {
                Today: db.name
                  ? "Welcome, " + db.name + "."
                  : live.length
                    ? "Check-in"
                    : "Blank slate.",
                Library: "My library",
                Stacks: "Habit stacker",
                Analysis: "Analysis",
                Automations: "Automations",
                Settings: "Settings",
              }[page];
              return (
                <Glitch key={page} motion={!!db.motion}>
                  {page === "Today" && db.name ? (
                    <>
                      Welcome, <span className="who">{db.name}</span>.
                    </>
                  ) : (
                    title
                  )}
                </Glitch>
              );
            })()}
          </div>
        </div>
        {["Library", "Automations"].includes(view) && (
          <Shelf {...{ page: view, type, setType, go }} />
        )}
        {view === "Automations" && (
          <Automations {...{ db, set, status, day: today, go, modal }} />
        )}
        {view === "Today" && day === today && pending > 0 && (
          <section className="row">
            <h3>{pending} awaiting approval</h3>
            <button onClick={() => go("Automations")}>
              Review suggestions
            </button>
          </section>
        )}
        <Keep on={view === "Today"}>
          <Today
            key={day}
            {...{
              status,
              db,
              day,
              record,
              patch,
              mark,
              manage,
              edit,
              modal,
              nav: go,
              affirm: setAffirming,
              evening,
              checkIn: () => setChecking(day),
              hideSetup: () => update("setupHidden", true),
              pick: turn,
              today,
              update,
            }}
          />
        </Keep>
        <Keep on={view === "Library"} warm={warm}>
          <Library {...{ db, update, edit, type, setType }} />
        </Keep>
        <Keep on={view === "Stacks"} warm={warm}>
          <Stacks {...{ db, edit, update, record, mark, modal, day }} />
        </Keep>
        <Keep on={view === "Analysis"} warm={warm}>
          <Analysis db={db} day={day} />
        </Keep>
        <Keep on={view === "Settings"}>
          <Settings
            status={status}
            db={db}
            update={update}
            // What is there now is kept in its own copy first.
            replace={(next) => (seal(db), set(next))}
            hue={hue[0]}
          />
        </Keep>
      </main>
      <Modal close={() => modal(null)}>{dialog}</Modal>
      {!reading && db.name != null && (
        <QuickNote
          save={(text, tone) =>
            set((prev) =>
              manual(prev, today, {
                notes: [
                  ...(prev.days[today]?.notes || []),
                  {
                    id: uid(),
                    at: new Date().toISOString(),
                    text,
                    ...(tone ? { tone } : {}),
                  },
                ],
              }),
            )
          }
        />
      )}
      {checking != null && (
        <Evening
          db={db}
          day={checking}
          today={today}
          colors={hue[1]}
          rate={rate}
          close={closePosters}
        />
      )}
      {affirming != null && (
        <Affirm
          db={db}
          day={today}
          colors={hue[1]}
          start={affirming}
          read={markRead}
          close={closePosters}
        />
      )}
      {db.name == null && (
        <Welcome
          logo={logo}
          colors={hue[1]}
          motion={db.motion}
          save={(name) => update("name", name)}
        />
      )}
    </div>
  );
}
document.querySelector('link[rel="icon"]').href = logo;
createRoot(document.getElementById("root")).render(<App />);
