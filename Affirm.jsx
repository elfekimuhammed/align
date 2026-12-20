import React, { useEffect, useState } from "react";
import Field from "./Field";
import { colorOf } from "./colors";

const num = (x) => String(x + 1).padStart(2, "0");
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Each tenet gets its own kind of world, in its own colour: a storm giant,
// a cratered rock, a double-ringed planet, an ice world, a dark crescent,
// a marbled planet, one with moons. The intro card shows a star.
const KINDS = ["giant", "rock", "ringed", "ice", "crescent", "swirl", "moons"];
// Tilt of each kind, and of the orbit drawn round it on the card.
const TILT = {
  giant: -8,
  rock: 0,
  ringed: -22,
  ice: 12,
  crescent: 0,
  swirl: 30,
  moons: -15,
  star: 0,
};
const kindOf = (i) => KINDS[i % KINDS.length];

function Planet({ color, size, kind = "giant", className = "", style }) {
  const ring = kind === "ringed";
  return (
    <div
      className={"planet " + kind + " " + className}
      style={{
        "--p": color,
        "--s": size + "px",
        rotate: TILT[kind] + "deg",
        ...style,
      }}
      aria-hidden="true"
    >
      {ring && <i className="ring back" />}
      {ring && <i className="ring back outer" />}
      <b>
        <i />
      </b>
      {ring && <i className="ring front" />}
      {ring && <i className="ring front outer" />}
      {kind === "moons" && (
        <span className="moons">
          <i />
          <i />
        </span>
      )}
    </div>
  );
}

// Where each tenet's planet sits around the card, and how big it is.
const ORBITS = [
  { left: "-9%", top: "9%", size: 118 },
  { left: "72%", top: "6%", size: 70 },
  { left: "80%", top: "72%", size: 140 },
  { left: "-7%", top: "76%", size: 92 },
  { left: "44%", top: "91%", size: 56 },
  { left: "60%", top: "-3%", size: 44 },
  { left: "88%", top: "38%", size: 38 },
];

// Stars, drawn once as box-shadows on two tiny elements that twinkle.
const STARS = [0, 1].map((layer) => {
  let seed = 7 + layer * 31;
  const r = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  return Array.from(
    { length: 60 },
    () =>
      `${(r() * 100).toFixed(1)}vw ${(r() * 100).toFixed(1)}vh 0 ${
        r() > 0.85 ? 1 : 0
      }px rgba(233,238,247,${(0.25 + r() * 0.6).toFixed(2)})`,
  ).join(",");
});

// A deck of cards, one per tenet, held up among its planets. Each tenet is
// a planet in its own colour; the card shows the current one up close.
export function Affirm({ db, colors, close, checkIn }) {
  const tenets = db.tenets.filter((t) => !t.archived),
    n = tenets.length,
    [shown, setShown] = useState(0),
    done = shown > n,
    t = shown > 0 && !done ? tenets[shown - 1] : null,
    tone = t ? colorOf(db, t.id) : colors[0],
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
      style={{ "--tone": tone }}
    >
      <div className="space" aria-hidden="true">
        {STARS.map((s, i) => (
          <i key={i} className={"stars s" + i} style={{ boxShadow: s }} />
        ))}
        {tenets.slice(0, ORBITS.length).map((x, i) => (
          <Planet
            key={x.id}
            color={colorOf(db, x.id)}
            size={ORBITS[i].size}
            kind={kindOf(i)}
            className={
              done || i + 1 === shown ? "lit" : i + 1 < shown ? "seen" : ""
            }
            style={{ left: ORBITS[i].left, top: ORBITS[i].top, "--k": i }}
          />
        ))}
      </div>
      <div className="affirm-top">
        <small>{db.name || "ALIGN"} · Affirmations</small>
        <button aria-label="Close affirmations" onClick={close}>
          ✕
        </button>
      </div>
      <div className="deck" onClick={advance}>
        {!done && shown < n && <div className="card behind" />}
        {!done && shown < n - 1 && <div className="card behind two" />}
        <div className={"card" + (done ? " all" : "")} key={shown}>
          <i className="sheen" aria-hidden="true" />
          {shown === 0 && (
            <>
              <div className="card-head">
                <small>Your tenets</small>
                <small>
                  {n} tenet{n === 1 ? "" : "s"}
                </small>
              </div>
              <div className="card-sky">
                <Planet color={colors[0]} size={110} kind="star" />
              </div>
              <h2>{db.persona || "Read slowly"}</h2>
              <p>Let each one land.</p>
            </>
          )}
          {t && (
            <>
              <div className="card-head">
                <small style={{ color: tone }}>Tenet {num(shown - 1)}</small>
                <small>of {num(n - 1)}</small>
              </div>
              <div className="card-sky">
                <i
                  className="orbit"
                  style={{ rotate: TILT[kindOf(shown - 1)] * 2 + "deg" }}
                />
                <Planet color={tone} size={130} kind={kindOf(shown - 1)} />
              </div>
              <h2>{t.name}</h2>
              {t.detail && <p>“{t.detail}”</p>}
            </>
          )}
          {done && (
            <>
              <div className="card-head">
                <small>All together</small>
                <small>{num(n - 1)}</small>
              </div>
              <ul>
                {tenets.map((x, i) => (
                  <li key={x.id} style={{ "--k": i }}>
                    <Planet
                      color={colorOf(db, x.id)}
                      size={28}
                      kind={kindOf(i)}
                    />
                    <span>
                      <b>{x.name}</b>
                      {x.detail && <em>{x.detail}</em>}
                    </span>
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
          )}
          {!done && (
            <div className="card-dots" aria-hidden="true">
              {tenets.map((x, i) => (
                <i
                  key={x.id}
                  className={i + 1 === shown ? "on" : ""}
                  style={{ "--c": colorOf(db, x.id) }}
                />
              ))}
            </div>
          )}
        </div>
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
