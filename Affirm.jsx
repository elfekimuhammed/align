import React, { useEffect, useState } from "react";
import Field from "./Field";
import { colorOf } from "./colors";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const PAUSE = 10; // ticks between the tenet's name and its affirmation

// A quiet, full-screen exercise: each tenet is written out, then its
// affirmation, and a tap brings the next one in. One counter drives the
// typing and is reset in the same tap that changes the tenet, so a tap
// never lands on the previous tenet's state.
export function Affirm({ db, colors, close, checkIn }) {
  const tenets = db.tenets.filter((t) => !t.archived),
    motion = db.motion && !still(),
    [step, setStep] = useState(-1),
    [typed, setTyped] = useState(0),
    t = tenets[step],
    color = t ? colorOf(db, t.id) : "var(--c1)",
    name = t?.name || "",
    detail = t?.detail || "",
    total = name.length + (detail ? PAUSE + detail.length : 0),
    shown = motion ? typed : total;
  useEffect(() => {
    if (!t || !motion) return;
    const id = setInterval(() => setTyped((n) => (n >= total ? n : n + 1)), 42);
    return () => clearInterval(id);
  }, [step, motion, total]);
  const title = name.slice(0, shown),
    titled = shown >= name.length,
    line = detail.slice(0, Math.max(0, shown - name.length - PAUSE)),
    lined = shown >= total;
  const done = step >= tenets.length;
  const ready = !t || lined;
  const advance = () => {
    if (t && !lined) return setTyped(total);
    if (done) return;
    setTyped(0);
    setStep(step + 1);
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
      className="affirm"
      role="dialog"
      aria-modal="true"
      aria-label="Affirmations"
      style={{ "--tone": color }}
    >
      <Field colors={colors} motion={db.motion} />
      <div className="affirm-top">
        <small>
          {done
            ? "Complete"
            : step < 0
              ? "Affirmations"
              : num(step) + " / " + num(tenets.length - 1)}
        </small>
        <button aria-label="Close affirmations" onClick={close}>
          ✕
        </button>
      </div>
      <div className="affirm-stage" onClick={advance}>
        {step < 0 && (
          <div className="affirm-card" key="intro">
            <small>{db.name ? "Breathe in, " + db.name : "Breathe in"}</small>
            <h2>Read each tenet slowly. Let it land before you move on.</h2>
          </div>
        )}
        {t && (
          <div className="affirm-card" key={t.id}>
            <small>Tenet {num(step)}</small>
            <h2 className="typed">
              {title}
              {!titled && <i className="caret" />}
            </h2>
            {t.detail && (
              <p className="typed">
                {line}
                {titled && !lined && <i className="caret" />}
              </p>
            )}
          </div>
        )}
        {done && (
          <div className="affirm-card" key="end">
            <small>{tenets.length} tenets read</small>
            <h2>
              {db.name ? "You're aligned, " + db.name + "." : "You're aligned."}
            </h2>
          </div>
        )}
      </div>
      <div className="affirm-bar">
        <div className="affirm-dots" aria-hidden="true">
          {tenets.map((x, i) => (
            <i
              key={x.id}
              data-on={i <= step || undefined}
              style={{ background: i <= step ? colorOf(db, x.id) : undefined }}
            />
          ))}
        </div>
        {done ? (
          <button className="primary" onClick={checkIn}>
            Start check-in
          </button>
        ) : (
          <button className="primary" onClick={advance}>
            {step < 0
              ? "Begin"
              : !ready
                ? "Show all"
                : step === tenets.length - 1
                  ? "Finish"
                  : "Next tenet"}
          </button>
        )}
      </div>
    </div>
  );
}

const num = (x) => String(x + 1).padStart(2, "0");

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
