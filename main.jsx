import logo from "./align.svg?inline";
import Automations from "./Automations";
import { manual, runRules, evaluate } from "./rules";
import {
  useTracking,
  TrackingSettings,
  DailySignals,
  SignalAnalysis,
} from "./Tracking";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/space-grotesk/index.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "./style.css";
import Field from "./Field";
import { PALETTES, RANDOM, pickIndex, resolve, cssVars } from "./palette";
import {
  initial,
  uid,
  validate,
  dateKey,
  shift,
  stats,
  score,
  avg,
  scheduled,
  reorder,
  compare,
} from "./model";

const key = "align.personal.v1",
  labels = {
    tenets: "Tenet",
    points: "Measure",
    commitments: "Commitment",
    stacks: "Stack",
  },
  tabs = ["Today", "Library", "Stacks", "Analysis", "Settings"];
const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const toggle = (a, x) => (a.includes(x) ? a.filter((v) => v !== x) : [...a, x]);
const num = (x) => String(x + 1).padStart(2, "0");
const display = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
const getTags = (db, x) =>
  db.tenets
    .filter((t) => !t.archived && x.tags.includes(t.id))
    .map((t) => t.name)
    .join("  /  ");
const active = (x) => !x.archived;
const ICONS = {
  Today: (
    <>
      <rect x="5" y="5" width="14" height="14" />
      <path d="M12 1v4M12 19v4M1 12h4M19 12h4" />
      <rect
        x="10"
        y="10"
        width="4"
        height="4"
        fill="currentColor"
        stroke="none"
      />
    </>
  ),
  Library: (
    <>
      <rect x="3" y="3" width="5" height="18" />
      <rect x="10" y="3" width="5" height="18" />
      <path d="M17.6 4.4l3.6 1-3.9 15-3.6-1" />
    </>
  ),
  Stacks: (
    <>
      <rect x="2" y="2" width="12" height="6" />
      <rect x="6" y="9" width="12" height="6" />
      <rect x="10" y="16" width="12" height="6" />
    </>
  ),
  Automations: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  Analysis: (
    <>
      <path d="M2 21h20" />
      <rect x="4" y="12" width="4" height="6" />
      <rect x="10" y="7" width="4" height="11" />
      <rect x="16" y="3" width="4" height="15" />
    </>
  ),
  Settings: (
    <>
      <path d="M2 6h20M2 12h20M2 18h20" />
      <rect x="5" y="3" width="4" height="6" className="knob" />
      <rect x="14" y="9" width="4" height="6" className="knob" />
      <rect x="8" y="15" width="4" height="6" className="knob" />
    </>
  ),
};
const short = { Automations: "Auto" };
function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="icon">
      {ICONS[name]}
    </svg>
  );
}
const plus = (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="icon">
    <path d="M12 4v16M4 12h16" />
  </svg>
);
function Setup({ db, edit, nav }) {
  const steps = [
    ["tenets", "Write a tenet", "A principle you hold yourself to."],
    ["points", "Add a measure", "A question you rate 1 to 5 each day."],
    [
      "commitments",
      "Set a commitment",
      "A target you log, like 30 min of reading.",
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
      <button onClick={() => nav("Settings")}>
        Have a backup? Restore it in Settings
      </button>
    </Panel>
  );
}
function Panel({ title, action, children }) {
  return (
    <section>
      <div className="row">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
function Modal({ close, children }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet">{children}</div>
    </dialog>
  );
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
            target: 30,
            unit: "min",
            start: dateKey(),
            week: [0, 1, 2, 3, 4, 5, 6],
          }
        : {}),
      ...(type === "stacks" ? { steps: [] } : {}),
    },
  );
  const change = (patch) => set({ ...x, ...patch });
  const [error, warn] = useState("");
  const tags = ["points", "commitments"].includes(type);
  const locked =
    type === "commitments" &&
    item &&
    Object.values(db.days).some((d) => d.actual?.[x.id] != null);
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
          ...(type === "commitments" ? { target: Number(x.target) } : {}),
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
          <div className="row">
            <label>
              Target
              <input
                type="number"
                min="1"
                max="1000000"
                required
                disabled={locked}
                value={x.target}
                onChange={(e) => change({ target: e.target.value })}
              />
            </label>
            <label>
              Unit
              <select
                disabled={locked}
                value={x.unit}
                onChange={(e) => change({ unit: e.target.value })}
              >
                {[
                  "min",
                  "times",
                  "pages",
                  "reps",
                  "km",
                  "steps",
                  "sessions",
                ].map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            From
            <input
              disabled={locked}
              type="date"
              required
              value={x.start}
              onChange={(e) => change({ start: e.target.value })}
            />
          </label>
          <label>Repeat on</label>
          <div className="choices">
            {days.map((d, i) => (
              <button
                disabled={locked}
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
          {locked && (
            <p>
              To keep past targets accurate, archive this commitment and create
              a new one to change its schedule or goal.
            </p>
          )}
        </>
      )}
      {tags && (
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
function Library({ db, update, edit, type, setType }) {
  const items = db[type],
    live = items.filter(active);
  return (
    <Panel
      title={labels[type] + "s"}
      action={
        <button className="primary" onClick={() => edit(type)}>
          New {labels[type].toLowerCase()}
        </button>
      }
    >
      {!live.length && (
        <p>Create your first {labels[type].toLowerCase()} here.</p>
      )}
      {live.map((x, i) => (
        <article key={x.id}>
          <div className="row">
            <h3>{x.name}</h3>
            <button onClick={() => edit(type, x)}>Edit</button>
          </div>
          <p>{x.detail}</p>
          {type === "commitments" && (
            <p>
              {x.target} {x.unit} ·{" "}
              {x.week.length === 7
                ? "Daily"
                : days.filter((_, i) => x.week.includes(i)).join(", ")}{" "}
              · From {x.start}
            </p>
          )}
          <small>
            {type === "tenets"
              ? [...db.points, ...db.commitments]
                  .filter((y) => active(y) && y.tags.includes(x.id))
                  .map((y) => y.name)
                  .join(" / ") || "No links yet"
              : getTags(db, x) || "Unlinked"}
          </small>
          <div className="choices">
            <button
              disabled={!i}
              onClick={() =>
                update(
                  type,
                  reorder(live, i, i - 1).concat(
                    items.filter((y) => y.archived),
                  ),
                )
              }
            >
              Move up
            </button>
            <button
              disabled={i === live.length - 1}
              onClick={() =>
                update(
                  type,
                  reorder(live, i, i + 1).concat(
                    items.filter((y) => y.archived),
                  ),
                )
              }
            >
              Move down
            </button>
            <button
              onClick={() =>
                update(
                  type,
                  items.map((y) =>
                    y === x ? { ...x, archived: dateKey() } : y,
                  ),
                )
              }
            >
              Archive
            </button>
          </div>
        </article>
      ))}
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
function Log({ c, value, save, close }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(Number(e.target.amount.value));
      }}
    >
      <h2>{c.name}</h2>
      <p>
        Target · {c.target} {c.unit}
      </p>
      <label>
        Actual {c.unit}
        <input
          autoFocus
          required
          type="number"
          min="0"
          max="1000000"
          step="any"
          name="amount"
          defaultValue={value}
        />
      </label>
      <div className="row footer">
        <button type="button" onClick={close}>
          Cancel
        </button>
        {value != null && (
          <button type="button" onClick={() => save(undefined)}>
            Clear
          </button>
        )}
        <button className="primary">Save progress</button>
      </div>
    </form>
  );
}
function Today({ status, db, day, record, patch, manage, edit, modal, nav }) {
  const kinds = ["tenets", "points", "commitments", "stacks"],
    started = kinds.filter((k) => db[k].some(active)).length;
  if (!started) return <Setup db={db} edit={edit} nav={nav} />;
  const measures = db.points.filter(
      (x) => active(x) || record.ratings?.[x.id] != null,
    ),
    ratings = record.ratings || {},
    rated = measures.filter((x) => score(ratings[x.id])).length;
  const commitments = db.commitments.filter(
    (c) => scheduled(c, day) || record.actual?.[c.id] != null,
  );
  function put(field, id, v) {
    const next = { ...record[field] };
    if (v === undefined) delete next[id];
    else next[id] = v;
    patch({ [field]: next });
  }
  return (
    <>
      {started < 4 && <Setup db={db} edit={edit} nav={nav} />}
      <div className="grid">
        <div>
          <Panel
            title="Daily measures"
            action={<button onClick={() => manage("points")}>Customize</button>}
          >
            <p>5 means I handled it the way I wanted.</p>
            <div className="row progress">
              <div className="track">
                <i
                  style={{
                    width: (rated / (measures.length || 1)) * 100 + "%",
                  }}
                />
              </div>
              <small>
                {rated} / {measures.length} rated
              </small>
            </div>
            {measures.map((x) => (
              <article className="measure" key={x.id}>
                <div>
                  <h3>{x.name}</h3>
                  <p>{x.detail || getTags(db, x)}</p>
                </div>
                <div className="scale">
                  {[1, 2, 3, 4, 5, 0].map((v) => (
                    <button
                      key={v}
                      aria-label={x.name + " " + (v || "Skip")}
                      aria-pressed={ratings[x.id] === v}
                      onClick={() =>
                        put(
                          "ratings",
                          x.id,
                          ratings[x.id] === v ? undefined : v,
                        )
                      }
                    >
                      {v || "Skip"}
                    </button>
                  ))}
                </div>
              </article>
            ))}
            {!measures.length && (
              <button onClick={() => edit("points")}>Add a measure</button>
            )}
          </Panel>
          <DailySignals key={day} {...{ record, patch, status }} />
          <Panel title="Reflection">
            <textarea
              aria-label="Reflection"
              placeholder="What helped today? What would you change?"
              value={record.note || ""}
              onChange={(e) => patch({ note: e.target.value })}
            />
          </Panel>
        </div>
        <div>
          <Panel
            title="My tenets"
            action={<button onClick={() => manage("tenets")}>Manage</button>}
          >
            {db.tenets.filter(active).map((t, i) => (
              <article className="tenet" key={t.id}>
                <small>{num(i)}</small>
                <div>
                  <h3>{t.name}</h3>
                  <p>{t.detail}</p>
                </div>
              </article>
            ))}
            {!db.tenets.some(active) && (
              <button onClick={() => edit("tenets")}>Add a tenet</button>
            )}
          </Panel>
          <Panel
            title="Commitments"
            action={
              <button onClick={() => manage("commitments")}>Manage</button>
            }
          >
            {commitments.map((c) => {
              const v = record.actual?.[c.id];
              return (
                <article key={c.id}>
                  <h3>{c.name}</h3>
                  <p>{getTags(db, c)}</p>
                  <div className="row">
                    <small>
                      {v ?? "—"} / {c.target} {c.unit}
                    </small>
                    <button
                      onClick={() =>
                        modal(
                          <Log
                            c={c}
                            value={v}
                            close={() => modal(null)}
                            save={(n) => {
                              put("actual", c.id, n);
                              modal(null);
                            }}
                          />,
                        )
                      }
                    >
                      Log actual
                    </button>
                    <button
                      className="chip"
                      aria-pressed={v >= c.target}
                      onClick={() => {
                        if (
                          v == null ||
                          confirm(
                            "Replace the logged amount of " +
                              v +
                              " " +
                              c.unit +
                              "?",
                          )
                        )
                          put(
                            "actual",
                            c.id,
                            v >= c.target ? undefined : c.target,
                          );
                      }}
                    >
                      {v >= c.target ? "Done" : "Mark done"}
                    </button>
                  </div>
                </article>
              );
            })}
            {!commitments.length && (
              <p>No commitments scheduled for this day.</p>
            )}
          </Panel>
          {db.stacks.length > 0 && (
            <Panel
              title="Stacks"
              action={<button onClick={() => nav("Stacks")}>Open</button>}
            >
              {db.stacks.map((st) => (
                <article key={st.id}>
                  <div className="row">
                    <h3>{st.name}</h3>
                    <small>
                      {st.steps.filter((x) => record.done?.[x.id]).length} /{" "}
                      {st.steps.length} done
                    </small>
                  </div>
                  {st.detail && <p>{st.detail}</p>}
                  <div className="choices">
                    {st.steps.map((x) => (
                      <button
                        key={x.id}
                        className="chip"
                        aria-pressed={!!record.done?.[x.id]}
                        onClick={() =>
                          patch({
                            done: {
                              ...record.done,
                              [x.id]: !record.done?.[x.id],
                            },
                          })
                        }
                      >
                        {x.name}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
function Stacks({ db, edit, update, record, patch, modal }) {
  const [selected, select] = useState(null),
    [drag, start] = useState(null);
  const stack = db.stacks.find((s) => s.id === selected) || db.stacks[0];
  const steps = stack?.steps || [];
  function save(next) {
    update(
      "stacks",
      db.stacks.map((s) => (s === stack ? { ...s, steps: next } : s)),
    );
    modal(null);
  }
  function stepAt(i, x) {
    modal(
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.target;
          if (!form.habit.value.trim()) return;
          const next = [...steps];
          next.splice(i, x ? 1 : 0, {
            id: x?.id || uid(),
            name: form.habit.value.trim(),
            minutes: Number(form.minutes.value),
          });
          save(next);
        }}
      >
        <h2>{x ? "Edit habit" : "Insert habit"}</h2>
        <label>
          Habit
          <input
            autoFocus
            name="habit"
            required
            maxLength={60}
            defaultValue={x?.name}
          />
        </label>
        <label>
          Minutes
          <input
            type="number"
            min="0"
            max="1440"
            name="minutes"
            defaultValue={x?.minutes ?? 5}
            required
          />
        </label>
        <div className="row footer">
          <button type="button" onClick={() => modal(null)}>
            Cancel
          </button>
          {x && (
            <button
              type="button"
              onClick={() => save(steps.filter((y) => y !== x))}
            >
              Remove
            </button>
          )}
          <button className="primary">Save habit</button>
        </div>
      </form>,
    );
  }
  return (
    <Panel
      title="My stacks"
      action={
        <button
          className="primary"
          onClick={() => edit("stacks", null, select)}
        >
          New stack
        </button>
      }
    >
      <div className="choices">
        {db.stacks.map((s) => (
          <button
            key={s.id}
            className="chip"
            aria-pressed={s === stack}
            onClick={() => select(s.id)}
          >
            {s.name}
          </button>
        ))}
      </div>
      {stack && (
        <>
          <div className="row">
            <p>
              {stack.detail} · {steps.reduce((sum, x) => sum + x.minutes, 0)}{" "}
              min · {steps.filter((x) => record.done?.[x.id]).length} /{" "}
              {steps.length} done
            </p>
            <button onClick={() => edit("stacks", stack)}>Edit stack</button>
            <button
              onClick={() => {
                if (confirm("Remove this stack and its habits?"))
                  update(
                    "stacks",
                    db.stacks.filter((s) => s !== stack),
                  );
              }}
            >
              Delete
            </button>
          </div>
          <div className="flow">
            {steps.map((x, i) => (
              <React.Fragment key={x.id}>
                <button className="wire" onClick={() => stepAt(i)}>
                  Insert
                </button>
                <div
                  className="node"
                  draggable
                  onDragStart={() => start(i)}
                  onDragEnd={() => start(null)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (drag !== null) save(reorder(steps, drag, i));
                    start(null);
                  }}
                >
                  <small>
                    {num(i)} · {x.minutes} min
                  </small>
                  <h3>{x.name}</h3>
                  <div className="choices">
                    <button onClick={() => stepAt(i, x)}>Edit</button>
                    <button
                      disabled={!i}
                      onClick={() => save(reorder(steps, i, i - 1))}
                    >
                      Earlier
                    </button>
                    <button
                      disabled={i === steps.length - 1}
                      onClick={() => save(reorder(steps, i, i + 1))}
                    >
                      Later
                    </button>
                  </div>
                  <button
                    className="chip"
                    aria-pressed={!!record.done?.[x.id]}
                    onClick={() =>
                      patch({
                        done: { ...record.done, [x.id]: !record.done?.[x.id] },
                      })
                    }
                  >
                    {record.done?.[x.id] ? "Done" : "Mark done"}
                  </button>
                </div>
              </React.Fragment>
            ))}
            <button className="wire" onClick={() => stepAt(steps.length)}>
              Add habit
            </button>
          </div>
        </>
      )}
    </Panel>
  );
}
const fmt = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
function Analysis({ db, day, go }) {
  const [period, set] = useState(7),
    [tag, filter] = useState("");
  const matches = (x) => !tag || x.tags.includes(tag);
  const rows = db.points
    .filter(matches)
    .map((x) => stats(db, x, day, period))
    .filter((x) => !x.archived || x.count);
  const dates = Array.from({ length: period }, (_, i) =>
    shift(day, i - period + 1),
  );
  const values = rows.flatMap((r) => r.series.filter(score));
  const daily = dates.map((d) => {
    const v = rows.map((r) => db.days[d]?.ratings?.[r.id]).filter(score);
    return { d, mean: avg(v), n: v.length };
  });
  const checked = daily.filter((x) => x.n).length;
  const weak = rows
    .filter((x) => x.count >= 3 && !x.archived)
    .sort((a, b) => a.mean - b.mean)[0];
  const trend = rows
    .filter((x) => x.delta != null)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0];
  const commitments = db.commitments.filter(matches).map((c) => {
    const due = dates.filter(
      (d) => scheduled(c, d) || db.days[d]?.actual?.[c.id] != null,
    );
    const logs = due
      .map((d) => db.days[d]?.actual?.[c.id])
      .filter(Number.isFinite);
    const met = logs.filter((v) => v >= c.target).length,
      partial = logs.filter((v) => v > 0 && v < c.target).length,
      missed = logs.filter((v) => v === 0).length;
    return {
      c,
      met,
      partial,
      missed,
      unlogged: due.length - logs.length,
      total: logs.reduce((a, b) => a + b, 0),
      due: due.length,
    };
  });
  const logged = commitments.reduce(
      (s, x) => s + x.met + x.partial + x.missed,
      0,
    ),
    metAll = commitments.reduce((s, x) => s + x.met, 0);
  const cols = period === 7 ? 7 : period === 30 ? 10 : 15;
  return (
    <>
      <div className="row filters">
        <div className="choices">
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              className="chip"
              aria-pressed={n === period}
              onClick={() => set(n)}
            >
              {n} days
            </button>
          ))}
        </div>
        <select
          aria-label="Filter by tenet"
          value={tag}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All tenets</option>
          {db.tenets.filter(active).map((t) => (
            <option value={t.id} key={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <div className="tiles">
        <div className="tile">
          <small>Average</small>
          <b>{values.length ? avg(values).toFixed(2) : "—"}</b>
          <span>out of 5 · {values.length} ratings</span>
        </div>
        <div className="tile">
          <small>Check-in days</small>
          <b>{checked}</b>
          <span>of the last {period}</span>
        </div>
        <div className="tile">
          <small>Commitments met</small>
          <b>{logged ? Math.round((metAll / logged) * 100) + "%" : "—"}</b>
          <span>
            {metAll} of {logged} logged
          </span>
        </div>
        <div className="tile">
          <small>Biggest shift</small>
          <b>
            {trend
              ? (trend.delta > 0 ? "+" : "") + trend.delta.toFixed(2)
              : "—"}
          </b>
          <span>
            {trend
              ? trend.name + " vs previous " + period + " days"
              : "Needs 3 ratings in each period"}
          </span>
        </div>
      </div>
      <div className="grid">
        <div>
          <Panel title="Rhythm" action={<small>Daily average</small>}>
            <div
              className="heat"
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
              {daily.map(({ d, mean, n }) => {
                const tip =
                  fmt(d) +
                  " · " +
                  (n
                    ? mean.toFixed(1) + " avg, " + n + " rated"
                    : "no ratings");
                return (
                  <button
                    key={d}
                    data-level={n ? Math.max(1, Math.round(mean)) : 0}
                    data-tip={tip}
                    aria-label={tip}
                    onClick={() => go(d)}
                  />
                );
              })}
            </div>
            <div className="legend">
              <small>Lower</small>
              {[1, 2, 3, 4, 5].map((l) => (
                <i key={l} data-level={l} />
              ))}
              <small>Higher</small>
              <i data-level={0} />
              <small>No rating</small>
            </div>
          </Panel>
          <Panel
            title="Measures"
            action={<small>{values.length} ratings</small>}
          >
            <p>
              {values.length
                ? "Average " +
                  avg(values).toFixed(2) +
                  " / 5 across recorded ratings."
                : "Rate a measure to start your history."}{" "}
              Skips and blank days are excluded.
            </p>
            {rows.map((r) => (
              <article key={r.id}>
                <div className="row">
                  <h3>{r.name}</h3>
                  <div className="row">
                    {r.delta != null && (
                      <span
                        className={r.delta >= 0 ? "delta up" : "delta down"}
                      >
                        {r.delta > 0 ? "▲ +" : r.delta < 0 ? "▼ " : ""}
                        {r.delta.toFixed(2)}
                      </span>
                    )}
                    <small>
                      {r.mean?.toFixed(2) ?? "—"} / 5 · {r.count} days
                    </small>
                  </div>
                </div>
                <div className={period > 30 ? "chart dense" : "chart"}>
                  {r.series.map((v, i) => {
                    const tip =
                      fmt(dates[i]) +
                      " · " +
                      (score(v) ? v + " / 5" : v === 0 ? "skipped" : "unrated");
                    return (
                      <button
                        key={i}
                        className={score(v) ? "" : "empty"}
                        aria-label={dates[i] + " " + (v || "unrated")}
                        data-tip={tip}
                        style={{ height: score(v) ? v * 20 + "%" : undefined }}
                        onClick={() => go(dates[i])}
                      />
                    );
                  })}
                </div>
                {r.delta != null && (
                  <p>
                    {r.delta > 0 ? "+" : ""}
                    {r.delta.toFixed(2)} vs previous {period} days ({r.before}{" "}
                    ratings)
                  </p>
                )}
              </article>
            ))}
            {!rows.length && <p>No measures yet. Add one in Library.</p>}
            <p>
              Select a bar or a day to review it. Trends need three ratings in
              each period.
            </p>
          </Panel>
        </div>
        <div>
          <Panel title="What stands out">
            {trend && Math.abs(trend.delta) >= 0.1 && (
              <p>
                {trend.name} {trend.delta > 0 ? "rose" : "fell"} from{" "}
                {trend.prior.toFixed(2)} to {trend.mean.toFixed(2)}, your
                largest change.
              </p>
            )}
            {weak ? (
              <p>
                {weak.mean < 4
                  ? weak.name +
                    " had your lowest average. What one change would make it easier to handle tomorrow?"
                  : "All measures rated at least three times averaged 4 or higher. What helped you stay consistent?"}
              </p>
            ) : (
              <p>
                Rate a measure on three different days for a reflection prompt.
              </p>
            )}
          </Panel>
          <Panel title="Commitments">
            {!commitments.length && <p>No linked commitments yet.</p>}
            {commitments.map((x) => (
              <article key={x.c.id}>
                <div className="row">
                  <h3>{x.c.name}</h3>
                  <small>
                    {x.total} {x.c.unit} recorded
                  </small>
                </div>
                <div
                  className="split"
                  role="img"
                  aria-label={`${x.met} met, ${x.partial} partial, ${x.missed} missed, ${x.unlogged} unlogged`}
                >
                  {[
                    ["met", x.met],
                    ["partial", x.partial],
                    ["missed", x.missed],
                    ["unlogged", x.unlogged],
                  ].map(
                    ([k, n]) =>
                      n > 0 && (
                        <i key={k} className={k} style={{ flexGrow: n }} />
                      ),
                  )}
                </div>
                <p>
                  {x.met} met · {x.partial} partial · {x.missed} missed ·{" "}
                  {x.unlogged} unlogged
                </p>
              </article>
            ))}
            {commitments.length > 0 && (
              <div className="legend">
                <i className="met" />
                <small>Met</small>
                <i className="partial" />
                <small>Partial</small>
                <i className="missed" />
                <small>Missed</small>
                <i className="unlogged" />
                <small>Unlogged</small>
              </div>
            )}
          </Panel>
          <SignalAnalysis {...{ dates, db, rows }} />
          <Panel title="Shared patterns">
            <p>
              Compare a measure on days you met a linked commitment with days
              you logged less. This requires three ratings in each group. A
              difference alone cannot show cause.
            </p>
            {db.commitments.filter(matches).flatMap((c) =>
              rows
                .filter((r) => r.tags.some((id) => c.tags.includes(id)))
                .map((r) => {
                  const result = compare(db, c, r, dates);
                  return (
                    result && (
                      <article key={c.id + r.id}>
                        <h3>
                          {c.name} and {r.name}
                        </h3>
                        <div className="versus">
                          <div>
                            <small>Met target</small>
                            <b>{result.met.toFixed(2)}</b>
                            <span>{result.n} days</span>
                          </div>
                          <div>
                            <small>Logged less</small>
                            <b>{result.below.toFixed(2)}</b>
                            <span>{result.m} days</span>
                          </div>
                        </div>
                        <p>
                          {r.name} averaged {result.met.toFixed(2)} when you met
                          your target ({result.n} days) and{" "}
                          {result.below.toFixed(2)} when you logged less (
                          {result.m} days).
                        </p>
                      </article>
                    )
                  );
                }),
            )}
          </Panel>
          <Panel title="Reflections">
            {dates
              .slice()
              .reverse()
              .filter((d) => db.days[d]?.note)
              .map((d) => (
                <article key={d}>
                  <button onClick={() => go(d)}>{d}</button>
                  <p>{db.days[d].note}</p>
                </article>
              ))}
            {!dates.some((d) => db.days[d]?.note) && (
              <p>No notes for this period.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
function Settings({ status, db, update, replace, hue }) {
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
      const next = JSON.parse(await file.text());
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
      <TrackingSettings status={status} />
      <Panel title="Appearance">
        <p>
          Random picks a new blue gradient every time ALIGN opens. Tap the logo
          to shuffle. Current: {hue}.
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
        <button
          className="chip"
          aria-pressed={db.motion}
          onClick={() => update("motion", !db.motion)}
        >
          Motion {db.motion ? "on" : "off"}
        </button>
      </Panel>
      <Panel title="Your data">
        <p>
          Saved only on this device. Export a private backup before
          uninstalling, clearing storage or switching devices.
        </p>
        <button className="primary" onClick={backup}>
          Export backup
        </button>
        <label>
          Restore JSON backup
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
                "Erase all tenets, measures, commitments, stacks, links and history on this device? Export a backup first if you might want them back.",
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
    if (validate(db)) return db;
  } catch {}
  return null;
}
function App() {
  const [db, set] = useState(load),
    status = useTracking(set),
    [page, nav] = useState("Today"),
    [type, setType] = useState("tenets"),
    [selected, select] = useState(""),
    [today, clock] = useState(dateKey),
    [dialog, modal] = useState(null),
    [err, warn] = useState(false),
    [randomHue, setRandomHue] = useState(() => pickIndex());
  useEffect(() => {
    const id = setInterval(() => clock(dateKey()), 15000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!db) return;
    try {
      localStorage.setItem(key, JSON.stringify(db));
      warn(false);
    } catch {
      warn(true);
    }
  }, [db]);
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
  const update = (k, v) => set((prev) => ({ ...prev, [k]: v }));
  const patch = (v) => set((prev) => manual(prev, day, v));
  const pending = (db.rules || []).filter(
    (r) => !r.auto && evaluate(db, today, r, status).state === "Ready",
  ).length;
  const go = (p) => {
    nav(p);
    window.scrollTo(0, 0);
  };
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
      db.tenets.filter(active).length +
      " tenets // " +
      live.length +
      " measures",
    Stacks: db.stacks.length + " stacks",
    Automations: pending + " pending",
    Analysis: "Analysis // local only",
    Settings: "Saved on this device",
  }[page];
  return (
    <div className={db.motion ? "app" : "app still"} style={cssVars(hue)}>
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
          <nav>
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
          <span>{err ? "Save failed" : strip}</span>
          <span>Hue: {hue[0]}</span>
        </div>
      </div>
      <main className="wrap">
        {err && (
          <p role="alert">
            Storage full. Export a backup now. Changes may be lost.
          </p>
        )}
        <div className="hero">
          <Field colors={hue[1]} motion={db.motion} />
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
                  {page === "Analysis" ? "Through " : ""}
                  {display(day)}
                  <input
                    aria-label="Choose date"
                    type="date"
                    value={day}
                    max={today}
                    min="1900-01-01"
                    onChange={(e) => {
                      if (e.target.value && e.target.validity.valid)
                        select(e.target.value === today ? "" : e.target.value);
                    }}
                  />
                </label>
                {selected && <button onClick={() => select("")}>Today</button>}
              </div>
            )}
            <h1>
              {
                {
                  Today: live.length ? "Check-in" : "Blank slate.",
                  Library: "My library",
                  Stacks: "Habit stacker",
                  Analysis: "Analysis",
                  Automations: "Automations",
                  Settings: "Settings",
                }[page]
              }
            </h1>
          </div>
        </div>
        {["Library", "Automations"].includes(page) && (
          <Shelf {...{ page, type, setType, go }} />
        )}
        {page === "Automations" && (
          <Automations {...{ db, set, status, day: today, go, modal }} />
        )}
        {page === "Today" && day === today && pending > 0 && (
          <section className="row">
            <h3>{pending} awaiting approval</h3>
            <button onClick={() => go("Automations")}>
              Review suggestions
            </button>
          </section>
        )}
        {page === "Today" && (
          <Today
            {...{
              status,
              db,
              day,
              record,
              patch,
              manage,
              edit,
              modal,
              nav: go,
            }}
          />
        )}
        {page === "Library" && (
          <Library {...{ db, update, edit, type, setType }} />
        )}
        {page === "Stacks" && (
          <Stacks {...{ db, edit, update, record, patch, modal }} />
        )}
        {page === "Analysis" && (
          <Analysis
            db={db}
            day={day}
            go={(d) => {
              select(d === today ? "" : d);
              go("Today");
            }}
          />
        )}
        {page === "Settings" && (
          <Settings
            status={status}
            db={db}
            update={update}
            replace={set}
            hue={hue[0]}
          />
        )}
      </main>
      {dialog && <Modal close={() => modal(null)}>{dialog}</Modal>}
    </div>
  );
}
document.querySelector('link[rel="icon"]').href = logo;
createRoot(document.getElementById("root")).render(<App />);
