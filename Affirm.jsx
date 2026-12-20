import React, { useEffect, useState } from "react";
import Field from "./Field";
import { colorOf } from "./colors";

const num = (x) => String(x + 1).padStart(2, "0");
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Letters (or words) as spans, each with its index for a staggered entrance.
const split = (text, by) =>
  (by === "word" ? text.split(/(\s+)/) : [...text]).map((x, i) =>
    /^\s+$/.test(x) ? (
      x
    ) : (
      <span key={i} style={{ "--i": i }}>
        {x}
      </span>
    ),
  );

// One tenet at a time, full screen, in its own colour: the dot field turns
// to that colour, the name assembles letter by letter and its line follows
// word by word. After the last one, all of them stand together.
export function Affirm({ db, colors, close, checkIn }) {
  const tenets = db.tenets.filter((t) => !t.archived),
    n = tenets.length,
    [shown, setShown] = useState(0),
    done = shown > n,
    t = shown > 0 && !done ? tenets[shown - 1] : null,
    tone = t ? colorOf(db, t.id) : null,
    motion = db.motion && !still();
  const advance = () => {
    if (done) return;
    setShown(shown + 1);
    navigator.vibrate?.(12);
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
        "affirm" + (done ? " complete" : "") + (motion ? "" : " still")
      }
      role="dialog"
      aria-modal="true"
      aria-label="Affirmations"
      style={{ "--tone": tone || colors[0] }}
    >
      <Field
        colors={tone ? [tone, colors[1], tone] : colors}
        motion={db.motion}
      />
      <div className="aff-glow" aria-hidden="true" />
      <div className="affirm-top">
        <small>{db.name || "ALIGN"} · Affirmations</small>
        <button aria-label="Close affirmations" onClick={close}>
          ✕
        </button>
      </div>
      <ol className="aff-rail" aria-hidden="true">
        {tenets.map((x, i) => (
          <li
            key={x.id}
            data-at={i + 1 === shown ? "now" : i + 1 < shown ? "past" : ""}
            style={{ "--c": colorOf(db, x.id) }}
          />
        ))}
      </ol>
      <div className="aff-stage" onClick={advance}>
        {shown === 0 && (
          <div className="aff-slide aff-intro" key="intro">
            <small>
              {n} tenet{n === 1 ? "" : "s"} · read slowly
            </small>
            <h2>{split(db.persona || "Let each one land.", "word")}</h2>
          </div>
        )}
        {t && (
          <div className="aff-slide" key={t.id}>
            <b className="aff-num" aria-hidden="true">
              {num(shown - 1)}
            </b>
            <small>
              Tenet {num(shown - 1)} / {num(n - 1)}
            </small>
            <h2 aria-label={t.name}>{split(t.name)}</h2>
            <i className="aff-rule" aria-hidden="true" />
            {t.detail && (
              <p style={{ "--d": [...t.name].length }}>
                {split(t.detail, "word")}
              </p>
            )}
          </div>
        )}
        {done && (
          <div className="aff-slide aff-all" key="all">
            <small>All together</small>
            <ul>
              {tenets.map((x, i) => (
                <li key={x.id} style={{ "--c": colorOf(db, x.id), "--k": i }}>
                  <b>{x.name}</b>
                  {x.detail && <span>{x.detail}</span>}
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
          </div>
        )}
      </div>
      {!done && (
        <>
          <button className="affirm-tap" onClick={advance}>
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
