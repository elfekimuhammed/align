import React, { useEffect, useRef, useState } from "react";
import Field from "./Field";
import { colorOf } from "./colors";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// One page that builds up: each tap adds the next tenet below the ones
// already read. Earlier blocks dim; the newest glows. At the end they all
// light up together, like a manifesto.
export function Affirm({ db, colors, close, checkIn }) {
  const tenets = db.tenets.filter((t) => !t.archived),
    [shown, setShown] = useState(0),
    done = shown >= tenets.length,
    end = useRef(null);
  const advance = () => {
    if (!done) {
      setShown(shown + 1);
      navigator.vibrate?.(12);
    }
  };
  useEffect(() => {
    end.current?.scrollIntoView({
      behavior: db.motion && !still() ? "smooth" : "auto",
      block: "end",
    });
  }, [shown]);
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") close();
      else if (e.key === " " || e.key === "Enter" || e.key === "ArrowDown") {
        e.preventDefault();
        advance();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  return (
    <div
      className={done ? "affirm complete" : "affirm"}
      role="dialog"
      aria-modal="true"
      aria-label="Affirmations"
    >
      <Field colors={colors} motion={db.motion} />
      <div className="affirm-top">
        <small>
          Affirmations · {Math.min(shown, tenets.length)} / {tenets.length}
        </small>
        <button aria-label="Close affirmations" onClick={close}>
          ✕
        </button>
      </div>
      <div className="affirm-scroll" onClick={advance}>
        <div className="affirm-persona">
          {db.name && <small>{db.name}</small>}
          <h2>{db.persona || "Read slowly. Let each one land."}</h2>
        </div>
        {tenets.slice(0, shown).map((t, i) => (
          <div
            key={t.id}
            className={
              i === shown - 1 && !done ? "affirm-block new" : "affirm-block"
            }
            style={{ "--tone": colorOf(db, t.id) }}
          >
            <small>Tenet {num(i)}</small>
            <h3>{t.name}</h3>
            {t.detail && <p>{t.detail}</p>}
          </div>
        ))}
        {!done && (
          <div className="affirm-next" aria-hidden="true">
            {num(shown)}
          </div>
        )}
        {done && (
          <div className="affirm-end">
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
        <div ref={end} />
      </div>
      {!done && (
        <button className="affirm-tap" onClick={advance}>
          {shown ? "Next" : "Begin"} <i aria-hidden="true" />
        </button>
      )}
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
