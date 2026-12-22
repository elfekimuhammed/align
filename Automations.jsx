import React, { useState } from "react";
import { uid } from "./model";
import { Panel, Door, Sheet } from "./Cards";
import {
  activities,
  evaluate,
  decide,
  undo,
  sensors,
  inside,
  timed,
  windowText,
  HHMM,
} from "./rules";

function Builder({ db, existing, save, close }) {
  const list = activities(db),
    steps = list.filter((x) => x.field === "done");
  const [r, set] = useState(
    existing || {
      source: "first",
      target: "",
      min: 1,
      auto: false,
      paused: false,
      id: uid(),
    },
  );
  const change = (patch) => set({ ...r, ...patch });
  const numeric = ["work", "screen", "unlocks"].includes(r.source);
  const canonical = (id) => list.find((x) => x.id === id)?.ref || id;
  const used = new Set(
    db.rules?.filter((y) => y.id !== r.id).map((y) => canonical(y.target)),
  );
  const targets = list.filter(
    (x) => (x.ref || x.id) !== canonical(r.source) && !used.has(x.ref || x.id),
  );
  const target = targets.find((x) => x.id === r.target);
  const source =
    steps.find((x) => x.id === r.source)?.label ||
    sensors[r.source] ||
    inside[r.source];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const window =
          timed(r.source) &&
          r.window &&
          HHMM.test(r.window.from) &&
          HHMM.test(r.window.to)
            ? r.window
            : undefined;
        if (target && source)
          save({ ...r, min: numeric ? Number(r.min) : 1, window });
      }}
    >
      <h2>{existing ? "Edit link" : "Link an activity"}</h2>
      <label>
        When
        <select
          value={source ? r.source : ""}
          required
          onChange={(e) => change({ source: e.target.value, min: 1 })}
        >
          <option value="" disabled>
            Choose a trigger
          </option>
          <optgroup label="Phone signals">
            {Object.entries(sensors).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </optgroup>
          <optgroup label="In ALIGN">
            {Object.entries(inside).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </optgroup>
          <optgroup label="I complete a habit">
            {steps.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
      {timed(r.source) && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={!!r.window}
              onChange={(e) =>
                change({
                  window: e.target.checked
                    ? { from: "06:00", to: "08:00" }
                    : undefined,
                })
              }
            />
            Only between certain times
          </label>
          {r.window && (
            <div className="row window">
              <label>
                From
                <input
                  type="time"
                  required
                  value={r.window.from}
                  onChange={(e) =>
                    change({ window: { ...r.window, from: e.target.value } })
                  }
                />
              </label>
              <label>
                To
                <input
                  type="time"
                  required
                  value={r.window.to}
                  onChange={(e) =>
                    change({ window: { ...r.window, to: e.target.value } })
                  }
                />
              </label>
            </div>
          )}
          {r.source === "wake" && (
            <p className="hint">
              {r.window
                ? "Your first unlock inside this window counts, even if you unlocked earlier in the night."
                : "Your first unlock of the day counts."}{" "}
              Needs Screen time and unlocks on in Settings. Nothing runs in the
              background: ALIGN reads Android's own unlock history when you open
              it, and widgets check every 30 minutes.
            </p>
          )}
        </>
      )}
      {numeric && (
        <label>
          Reaches at least
          <input
            required
            type="number"
            min="1"
            max="99999"
            value={r.min}
            onChange={(e) => change({ min: e.target.value })}
          />
        </label>
      )}
      <label>
        Mark complete
        <select
          required
          value={target ? r.target : ""}
          onChange={(e) => change({ target: e.target.value })}
        >
          <option value="">Choose an activity</option>
          {targets.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      </label>
      {!targets.length && (
        <p>
          Add a commitment in Library or another habit in Stacks. Each activity
          can have one link.
        </p>
      )}
      <label>
        Approval
        <select
          value={r.auto ? "auto" : "ask"}
          onChange={(e) => change({ auto: e.target.value === "auto" })}
        >
          <option value="ask">Ask me first (also on the widget)</option>
          <option value="auto">Complete automatically</option>
        </select>
      </label>
      {target && source && (
        <p>
          {source}
          {numeric ? " reaches " + r.min : ""}
          {timed(r.source) ? windowText(r.window) : ""} will{" "}
          {r.auto ? "complete" : "suggest completing"} {target.label}.{" "}
          {target.field === "actual" ? "This records the full target. " : ""}
          Today's existing signals count. Only link signals you trust.
        </p>
      )}
      <div className="row footer">
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button className="primary" disabled={!target || !source}>
          {r.auto ? "Allow automatic" : "Save link"}
        </button>
      </div>
    </form>
  );
}

export default function Automations({ db, set, status, day, go, modal }) {
  const [how, setHow] = useState(false);
  const rules = db.rules || [];
  const items = rules.map((r) => ({ ...evaluate(db, day, r, status), r }));
  const pending = items.filter((x) => x.state === "Ready" && !x.r.auto);
  const history = Object.entries(db.days[day]?.actions || {});
  const replace = (rules) => set((prev) => ({ ...prev, rules }));
  function edit(existing) {
    modal(
      <Builder
        db={db}
        existing={existing}
        close={() => modal(null)}
        save={(rule) => {
          replace(
            existing
              ? rules.map((x) => (x.id === rule.id ? rule : x))
              : [...rules, rule],
          );
          modal(null);
        }}
      />,
    );
  }
  return (
    <div
      className={
        pending.length ? "grid links-page pending-review" : "grid links-page"
      }
    >
      <div>
        <Panel
          title="Activity links"
          note={
            items.length
              ? items.length + (items.length > 1 ? " links" : " link")
              : null
          }
          action={
            <button className="primary" onClick={() => edit()}>
              New link
            </button>
          }
        >
          <Door onClick={() => setHow(true)}>How it works</Door>
          <Sheet
            open={how}
            close={() => setHow(false)}
            kicker="Activity links"
            title="How it works"
          >
            <p>
              Link a phone signal, reading your affirmations, or a habit you
              check off to another activity. Links run for today while ALIGN is
              open and when you come back to it. Ask-first links also show as a
              yes/no question on the ALIGN check and board widgets.
            </p>
            <p>
              Scheduled commitments and stack steps can be completed once per
              link each day. Existing progress stays untouched. Skipping or
              undoing silences that link for today. Automatic completions cannot
              trigger another link.
            </p>
          </Sheet>
          {!items.length && (
            <article>
              <h3>Try a morning shortcut</h3>
              <p>
                When your phone is first unlocked between 6 and 8 am, ask
                whether Wake up is done. Or link your Yoga habit to an exercise
                commitment.
              </p>
            </article>
          )}
          {items.map(({ r, title, name, state, reason }) => (
            <article key={r.id}>
              <small>
                {r.auto ? "Automatic" : "Ask first"} · {state}
              </small>
              <h3>{name}</h3>
              <p>{reason || title}</p>
              <div className="choices">
                <button onClick={() => edit(r)}>Edit</button>
                <button
                  onClick={() =>
                    replace(
                      rules.map((x) =>
                        x.id === r.id ? { ...x, paused: !x.paused } : x,
                      ),
                    )
                  }
                >
                  {r.paused ? "Resume" : "Pause"}
                </button>
                <button
                  onClick={() => {
                    if (confirm("Unlink " + name + "? Past logs will stay."))
                      replace(rules.filter((x) => x.id !== r.id));
                  }}
                >
                  Unlink
                </button>
              </div>
            </article>
          ))}
          <button onClick={() => go("Settings")}>
            Phone tracking settings
          </button>
        </Panel>
      </div>
      <div>
        <Panel title="Review today">
          {!pending.length && <p>No suggestions waiting for approval.</p>}
          {pending.map(({ r, name, reason }) => (
            <article key={r.id}>
              <h3>{name}</h3>
              <p>{reason}</p>
              <p>Approve to record this activity in full for today.</p>
              <div className="row">
                <button
                  onClick={() =>
                    set((db) => decide(db, day, r.id, status, true))
                  }
                >
                  Skip today
                </button>
                <button
                  className="primary"
                  onClick={() => set((db) => decide(db, day, r.id, status))}
                >
                  Approve
                </button>
              </div>
            </article>
          ))}
          {history.map(([id, a]) => (
            <article key={id}>
              <small>{a.state}</small>
              <h3>{a.name}</h3>
              <p>{a.reason}</p>
              {a.state === "Completed" && (
                <button onClick={() => set((db) => undo(db, day, id))}>
                  Undo completion
                </button>
              )}
            </article>
          ))}
        </Panel>
      </div>
    </div>
  );
}
