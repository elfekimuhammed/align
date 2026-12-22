import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import Field from "./Field";
import { colorOf } from "./colors";
import { rgb } from "./Light";
import { proof } from "./model";
import { Posters, Progress, motionOf, num, spot, usePosters } from "./Poster";
import { looksFor } from "./posters";

// Rounds drawn ahead: each round round the tenets gets new light.
const ROUNDS = 20;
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
  start = 0,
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
    tenetAt = (s) => (s === 0 ? 0 : ((s - 1) % n) + 1),
    [looks] = useState(() =>
      looksFor(
        words,
        [null, ...tenets.map((t) => rgb(colorOf(db, t.id)))],
        colors,
        1 + Math.floor(Math.random() * 1e6),
        { count: n * ROUNDS + 1, card: tenetAt },
      ),
    ),
    run = usePosters({
      looks,
      poster: (s) => (s === 0 ? 0 : ((s - 1) % (n * ROUNDS)) + 1),
      motion: motionOf(db),
      start,
      close,
    }),
    { shown, closing, leave } = run,
    at = tenetAt(shown),
    round = shown > 0 ? Math.floor((shown - 1) / n) + 1 : 0,
    move = (by, where) => run.go(shown + by, where),
    [auto, setAuto] = useState(false);
  // Once every tenet has come up, wherever it began, they count as read.
  const seen = useRef(new Set());
  useEffect(() => {
    if (!at || seen.current.add(at).size < n) return;
    seen.current.clear();
    read?.();
  }, [shown]);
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

  return (
    <Posters
      run={run}
      label="Affirmations"
      say={(s) => ({
        name: words[tenetAt(s)][0],
        line: words[tenetAt(s)][1],
        kicker:
          s === 0 ? `Affirmations · ${n} ${n === 1 ? "tenet" : "tenets"}` : "",
        proof: proofs[s],
      })}
      tap={(where) => move(1, where)}
      flick={move}
    >
      <Progress ids={tenets.map((t) => t.id + "-" + round)} at={at} />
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
        onClick={(e) => move(1, e.clientX ? spot(e) : {})}
      >
        {shown ? "Next" : "Begin"} <i aria-hidden="true" />
      </button>
    </Posters>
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
