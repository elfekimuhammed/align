import React, { memo, useEffect, useRef, useState } from "react";
import { colorOf } from "./colors";
import { rgb } from "./Light";
import { avg, dayLine, isDone, score, shift } from "./model";
import { Posters, Progress, motionOf, num, spot, usePosters } from "./Poster";
import { evening, graphemes, looksFor } from "./posters";

// Kept free under the words for the scale and the buttons (px).
const FOOT = 212,
  // How the light feels: waiting for an answer, then by the answer, 1 to 5.
  WAITING = 0.45,
  MOODS = [0.05, 0.28, 0.52, 0.76, 1],
  moodOf = (v) => (v ? MOODS[Math.floor(v) - 1] + (v % 1) * 0.24 : WAITING),
  // Moves that suit a good answer, and a hard one.
  BRIGHT = ["bloom", "spark", "prism", "ripple", "dive", "mirror", "pour"],
  QUIET = ["ink", "melt", "curtain", "sand", "current", "glass"];

// The day drawn in light: a line for each vital, as high as it was rated,
// with a tick where it stood the day before.
function Shape({ db, day, given }) {
  const live = db.points.filter((p) => !p.archived),
    then = db.days[shift(day, -1)]?.ratings || {};
  return (
    <ul className="shape" aria-label="The day, vital by vital">
      {live.map((p, i) => {
        const v = score(given[p.id]) ? given[p.id] : 0,
          t = db.tenets.find((x) => !x.archived && p.tags.includes(x.id));
        return (
          <li
            key={p.id}
            aria-label={p.name + " " + (v || "not rated")}
            style={{
              "--i": i,
              "--v": v / 5,
              "--hue": t ? colorOf(db, t.id) : undefined,
            }}
          >
            {v > 0 && (
              <>
                <i />
                <b />
              </>
            )}
            {score(then[p.id]) && (
              <u style={{ bottom: (then[p.id] / 5) * 100 + "%" }} />
            )}
            <span aria-hidden="true">{graphemes(p.name).slice(0, 3)}</span>
          </li>
        );
      })}
    </ul>
  );
}

// The evening check-in: the day's vitals as a run of posters, rated with one
// tap each. The light answers: as a finger touches or slides along the scale
// it sinks to an ember or swells to a blaze, and the next vital comes up on
// its own. Each rating is kept as it is given, so leaving halfway loses
// nothing. The last poster says the day in a line, lit by how it went.
export const Evening = memo(function Evening({
  db,
  day,
  today,
  colors,
  rate,
  close,
}) {
  const row = db.days[day] || {},
    // What is still open; or, when nothing is, all of them once more.
    [vitals] = useState(() => {
      const live = db.points.filter((p) => !p.archived),
        open = live.filter((p) => row.ratings?.[p.id] == null);
      return open.length ? open : live;
    }),
    n = vitals.length,
    motion = motionOf(db),
    [given, give] = useState(() => ({ ...row.ratings })),
    end = [
      day !== today
        ? "Day closed"
        : db.name
          ? `Rest well, ${db.name}`
          : "Rest well",
      dayLine(
        { ...db, days: { ...db.days, [day]: { ...row, ratings: given } } },
        day,
      ),
    ],
    words = [...vitals.map((p) => [p.name, (p.detail || "").trim()]), end],
    // The last line is not known yet: its poster has room for a long one.
    room = [...words.slice(0, n), [end[0], "a ".repeat(55)]],
    // What fed a vital today, to bring it back to mind.
    did = (p) =>
      db.commitments
        .filter(
          (c) =>
            !c.archived &&
            c.feeds?.includes(p.id) &&
            isDone(c, row.actual?.[c.id]),
        )
        .slice(0, 2)
        .map((c) => "✓ " + c.name)
        .join("  "),
    [looks] = useState(() =>
      looksFor(
        room,
        [
          ...vitals.map((p) => {
            const t = db.tenets.find(
              (x) => !x.archived && p.tags.includes(x.id),
            );
            return t ? rgb(colorOf(db, t.id)) : null;
          }),
          null,
        ],
        colors,
        1 + Math.floor(Math.random() * 1e6),
        { only: evening(innerHeight, FOOT) },
      ).map((l, i) => ({
        ...l,
        mood: moodOf(given[vitals[i]?.id]),
        // The light ends above the scale too.
        box: l.at
          ? l.box
          : [
              ...l.box.slice(0, 3),
              Math.min(l.box[3], 1 - (FOOT - 24) / innerHeight),
            ],
      })),
    ),
    run = usePosters({ looks, motion, close }),
    { shown, closing, leave, light } = run,
    vital = vitals[shown],
    before = vital && db.days[shift(day, -1)]?.ratings?.[vital.id],
    rated = vital && score(given[vital.id]),
    // The number under the finger, before it is let go.
    [touched, touch] = useState(null),
    // The answer just given, while the light takes it in.
    next = useRef(null),
    value = touched ?? (vital && given[vital.id]) ?? 0;
  useEffect(() => () => clearTimeout(next.current), []);

  const go = (to, at) => {
      clearTimeout(next.current);
      if (to > n) return leave();
      if (to < 0) return;
      if (to === n) {
        const all = db.points
          .filter((p) => !p.archived)
          .map((p) => given[p.id])
          .filter(score);
        light("mood", n, all.length ? moodOf(avg(all)) : WAITING);
      }
      run.go(to, at);
    },
    // The light turns to a value; a tick for each number passed.
    turn = (v) => {
      light("mood", shown, moodOf(v));
      if (v) navigator.vibrate?.(6);
    };
  // The timer outlives the render it was set in.
  const go_ = useRef(go);
  go_.current = go;
  const answer = (v, at = {}) => {
    if (!vital || closing) return;
    const from = shown;
    give((g) => ({ ...g, [vital.id]: v }));
    rate(vital.id, v);
    touch(null);
    light("mood", shown, moodOf(v));
    clearTimeout(next.current);
    next.current = setTimeout(
      () =>
        go_.current(from + 1, {
          ...at,
          among: v > 3 ? BRIGHT : v && v < 3 ? QUIET : null,
        }),
      motion ? (v ? 640 : 60) : 220,
    );
  };

  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") leave();
      else if (e.key === "ArrowLeft") go(shown - 1);
      else if (e.key === "ArrowRight") go(shown + 1);
      else if (vital && /^[1-5]$/.test(e.key)) answer(+e.key);
      else if (!vital && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        leave();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  // The scale is one strip: a tap or a slide, answered when let go. Sliding
  // well off it takes the finger's answer back.
  const under = (e) => {
      const b = e.currentTarget.getBoundingClientRect(),
        off = Math.max(b.top - e.clientY, e.clientY - b.bottom);
      return off > 70
        ? null
        : Math.min(
            5,
            Math.max(1, Math.ceil(((e.clientX - b.left) / b.width) * 5)),
          );
    },
    held = useRef(null),
    slide = (e) => {
      if (held.current !== e.pointerId) return;
      const v = under(e);
      if (v === touched) return;
      touch(v);
      turn(v ?? given[vital.id]);
    },
    lift = (e) => {
      if (held.current !== e.pointerId) return;
      held.current = null;
      const v = e.type === "pointerup" ? under(e) : null;
      if (v) return answer(v, spot(e));
      touch(null);
      turn(given[vital.id]);
    };
  return (
    <Posters
      run={run}
      label="Evening check-in"
      foot={FOOT}
      mood={0.35 + 0.65 * moodOf(value)}
      say={(s) => ({
        name: words[s][0],
        line: words[s][1],
        kicker: s < n ? did(vitals[s]) : "",
      })}
      tap={() => !vital && leave()}
      flick={(by, at) => go(shown + by, at)}
    >
      <Progress ids={vitals.map((p) => p.id)} at={shown + (vital ? 1 : 0)} />
      <div className="affirm-top">
        <small key={shown}>
          {vital
            ? `Vital ${num(shown)} — ${num(n - 1)}`
            : new Date(day + "T12:00:00").toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
        </small>
      </div>
      {vital && (
        <div className="rate" data-on={value || undefined}>
          <div className="rate-ends" aria-hidden="true">
            <span>Not how I wanted</span>
            <span>How I wanted</span>
          </div>
          <div
            className="rate-strip"
            role="group"
            aria-label={"Rate " + vital.name}
            onPointerDown={(e) => {
              if (e.button || held.current != null) return;
              held.current = e.pointerId;
              // Changing the answer: this vital stays until it is let go.
              clearTimeout(next.current);
              e.currentTarget.setPointerCapture?.(e.pointerId);
              slide(e);
            }}
            onPointerMove={slide}
            onPointerUp={lift}
            onPointerCancel={lift}
          >
            <i
              aria-hidden="true"
              style={{ transform: `translateX(${((value || 3) - 1) * 100}%)` }}
            />
            {[1, 2, 3, 4, 5].map((v) => (
              <button
                key={v}
                aria-label={
                  vital.name + " " + v + (v === before ? ", as yesterday" : "")
                }
                aria-pressed={value === v}
                data-before={v === before || undefined}
                // Fingers and mice are the strip's; this is for keyboards and
                // screen readers.
                onClick={(e) => e.detail === 0 && answer(v)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      )}
      {vital && (
        <button className="aff-end" onClick={leave}>
          Finish
        </button>
      )}
      {shown > 0 && (
        <button
          className="aff-back"
          aria-label="Previous"
          onClick={() => go(shown - 1)}
        >
          <i aria-hidden="true" />
        </button>
      )}
      {!vital && <Shape {...{ db, day, given }} />}
      <button
        className="affirm-tap"
        // One that has its rating keeps it: this only moves on.
        onClick={() => (!vital ? leave() : rated ? go(shown + 1) : answer(0))}
      >
        {!vital ? "Done" : rated ? "Next" : "Skip"} <i aria-hidden="true" />
      </button>
    </Posters>
  );
});
