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
import { colorOf, UNLINKED } from "./colors";
import { Affirm, Welcome } from "./Affirm";
import { Meter, Pulse, focus } from "./Signals";
import { breakdown, segments } from "./breakdown";
import { widgetState, applyWidget } from "./widget";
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
  due,
  isDone,
  weekCount,
  weekStart,
  weighted,
  reorder,
  compare,
  logDone,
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
const often = (c) =>
  c.perWeek
    ? c.perWeek + "× a week"
    : c.week.length === 7
      ? "Daily"
      : days.filter((_, i) => c.week.includes(i)).join(" ");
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
            target: 1,
            unit: "times",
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
              {often(x)} · From {x.start}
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
}) {
  const kinds = ["tenets", "points", "commitments", "stacks"],
    started = kinds.filter((k) => db[k].some(active)).length;
  if (!started) return <Setup db={db} edit={edit} nav={nav} />;
  const measures = db.points.filter(
      (x) => active(x) || record.ratings?.[x.id] != null,
    ),
    ratings = record.ratings || {},
    rated = measures.filter((x) => score(ratings[x.id])).length;
  const commitments = db.commitments.filter(
    (c) => due(c, day) || record.actual?.[c.id] != null,
  );
  function put(field, id, v) {
    const next = { ...record[field] };
    if (v === undefined) delete next[id];
    else next[id] = v;
    patch({ [field]: next });
  }
  return (
    <>
      {db.tenets.some(active) && (
        <button
          className="affirm-cta"
          aria-label="Read your tenets"
          onClick={affirm}
        >
          <small>Affirmations · {db.tenets.filter(active).length} tenets</small>
          <b>Read your tenets</b>
          <span>One at a time, to start the day in the right mood.</span>
          <i aria-hidden="true">→</i>
        </button>
      )}
      {started < 4 && <Setup db={db} edit={edit} nav={nav} />}
      <div className="grid">
        <div>
          <Panel
            title="Commitments"
            action={
              <button onClick={() => manage("commitments")}>Manage</button>
            }
          >
            {[
              ["Today", commitments.filter((c) => !c.perWeek)],
              ["This week", commitments.filter((c) => c.perWeek)],
            ].map(
              ([group, list]) =>
                list.length > 0 && (
                  <div className="cgroup" key={group}>
                    <h4>{group}</h4>
                    {list.map((c) => {
                      const done = isDone(c, record.actual?.[c.id]),
                        count = c.perWeek ? weekCount(db, c, day) : 0;
                      return (
                        <article className="commit" key={c.id}>
                          <div>
                            <h3>{c.name}</h3>
                            <small>
                              {c.perWeek
                                ? count + " of " + c.perWeek + " this week"
                                : often(c)}
                            </small>
                            {c.perWeek && (
                              <span className="quota" aria-hidden="true">
                                {Array.from({ length: c.perWeek }, (_, i) => (
                                  <i key={i} data-on={i < count || undefined} />
                                ))}
                              </span>
                            )}
                          </div>
                          <button
                            className={done ? "chip" : "chip go"}
                            aria-pressed={done}
                            aria-label={(done ? "Undo " : "Done: ") + c.name}
                            onClick={() => {
                              const actual = { ...record.actual };
                              if (done) delete actual[c.id];
                              else actual[c.id] = c.target;
                              mark("commitment", c, !done, { actual });
                            }}
                          >
                            {done
                              ? "✓ Done"
                              : c.perWeek && count >= c.perWeek
                                ? "Met · again?"
                                : "Done"}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                ),
            )}
            {!commitments.length && <p>Nothing due today.</p>}
          </Panel>
          {db.stacks.length > 0 && (
            <Panel
              title="Stacks"
              action={<button onClick={() => nav("Stacks")}>Edit</button>}
            >
              {db.stacks.map((st) => {
                const done = !!record.done?.[st.id];
                return (
                  <article className="commit" key={st.id}>
                    <div>
                      <h3>{st.name}</h3>
                      <small>
                        {st.steps.map((x) => x.name).join(" · ") || st.detail}
                      </small>
                    </div>
                    <button
                      className={done ? "chip" : "chip go"}
                      aria-pressed={done}
                      aria-label={(done ? "Undo " : "Done: ") + st.name}
                      onClick={() =>
                        mark("stack", st, !done, {
                          done: { ...record.done, [st.id]: !done },
                        })
                      }
                    >
                      {done ? "✓ Done" : "Done"}
                    </button>
                  </article>
                );
              })}
            </Panel>
          )}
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
            action={
              <span className="row">
                <button onClick={affirm}>Affirm</button>
                <button onClick={() => manage("tenets")}>Manage</button>
              </span>
            }
          >
            {db.tenets.filter(active).map((t, i) => (
              <article className="tenet" key={t.id}>
                <small style={{ WebkitTextStrokeColor: colorOf(db, t.id) }}>
                  {num(i)}
                </small>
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
const fmtShort = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
function Analysis({ db, day }) {
  const [period, set] = useState(90);
  const start =
      period === "YTD" ? day.slice(0, 4) + "-01-01" : shift(day, 1 - period),
    len =
      Math.round(
        (new Date(day + "T12:00:00") - new Date(start + "T12:00:00")) / 864e5,
      ) + 1,
    dates = Array.from({ length: len }, (_, i) => shift(start, i)),
    prior = Array.from({ length: len }, (_, i) => shift(start, i - len));
  const ratingsOf = (points, days) =>
    days.flatMap((d) =>
      points.map((p) => db.days[d]?.ratings?.[p.id]).filter(score),
    );
  // Weeks (Monday start) that overlap the period.
  const weeks = [];
  for (let w = weekStart(start); w <= day; w = shift(w, 7))
    weeks.push(
      Array.from({ length: 7 }, (_, i) => shift(w, i)).filter(
        (d) => d >= start && d <= day,
      ),
    );
  const tenets = db.tenets.filter(active).map((t) => {
    const pts = db.points.filter((p) => p.tags.includes(t.id)),
      now = ratingsOf(pts, dates),
      usual = avg(now) ?? 3;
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
    hint = focus(tenets),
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
    lit = mean == null ? 0 : Math.round((mean / 5) * SEG);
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
      <div className="readout" key={"r" + period}>
        <div className="row readout-head">
          <h2>Weighted average · {label}</h2>
          <small>{all.length} ratings</small>
        </div>
        <div className="hud-big">
          <b>{mean == null ? "—" : mean.toFixed(2)}</b>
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
        {parts.length > 0 && (
          <div className="parts">
            <div className="row parts-head">
              <span>Where it comes from</span>
              <span>share × avg = adds</span>
            </div>
            {parts.map((x) => (
              <div className="part" key={x.id} style={{ "--tc": x.color }}>
                <i />
                <span>{x.name}</span>
                <small>
                  {Math.round(x.share * 100)}% × {x.mean.toFixed(2)}
                </small>
                <b>{x.part.toFixed(2)}</b>
              </div>
            ))}
            <div className="part total">
              <span>Weighted average</span>
              <b>{mean.toFixed(2)}</b>
            </div>
          </div>
        )}
        {!all.length && <p>Rate a measure on Today to start your history.</p>}
      </div>
      {tenets.length > 0 && (
        <div className="signals" key={"s" + period}>
          {hint && (
            <p className="focus">
              <span>&gt; focus</span>{" "}
              <b style={{ color: hint.t.color }}>{hint.t.name}</b> {hint.text}
              <i className="cursor" />
            </p>
          )}
          <div className="row readout-head">
            <h2>Tenets</h2>
            <small>
              {weeks.length > 1
                ? fmtShort(shift(weekStart(start), 7 * shown)) +
                  " – " +
                  fmtShort(weekStart(day)) +
                  " · "
                : ""}
              {weeks.length - shown}{" "}
              {weeks.length - shown === 1 ? "week" : "weeks"}
            </small>
          </div>
          {tenets.map((t, k) => (
            <div className="signal" key={t.id} style={{ "--tc": t.color }}>
              <div className="signal-top">
                <span className="signal-n">{k + 1}</span>
                <span className="signal-name">{t.name}</span>
                <Meter
                  value={t.mean}
                  color={t.color}
                  label={`${t.name} ${t.mean == null ? "no ratings" : t.mean.toFixed(2)}`}
                />
                <b>{t.mean == null ? "—" : t.mean.toFixed(2)}</b>
              </div>
              {weeks.length > 1 && t.n > 0 && (
                <Pulse
                  values={t.values.slice(shown)}
                  lo={lo}
                  hi={hi}
                  color={t.color}
                  label={`${t.name} weekly: ${t.values.map((v) => (v == null ? "none" : v.toFixed(1))).join(", ")}`}
                />
              )}
            </div>
          ))}
          {weeks.length < 2 && (
            <p className="readout-note">Pick 30D or longer to see each week.</p>
          )}
        </div>
      )}
      <SignalAnalysis
        {...{
          dates,
          db,
          rows: db.points.filter(active).map((x) => stats(db, x, day, len)),
        }}
      />
    </>
  );
}
// Every Done and Undo on commitments and stacks, newest first.
function DoneLog({ db }) {
  const [all, setAll] = useState(false);
  const log = (db.log || []).slice().reverse(),
    shown = all ? log : log.slice(0, 12),
    when = (at) =>
      new Date(at).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
  return (
    <Panel title="Done log" action={<small>{log.length} entries</small>}>
      {log.length ? (
        <ol className="donelog">
          {shown.map((e, i) => (
            <li key={log.length - i} data-undo={!e.done || undefined}>
              <time dateTime={e.at}>{when(e.at)}</time>
              <b>{e.done ? "✓" : "↺"}</b>
              <span>{e.name}</span>
              <small>
                {e.kind}
                {e.via === "widget" ? " · widget" : ""}
                {e.day !== dateKey(new Date(e.at)) ? " · for " + e.day : ""}
              </small>
            </li>
          ))}
        </ol>
      ) : (
        <p>Tap Done on a commitment or stack and it shows up here.</p>
      )}
      {log.length > 12 && (
        <button className="chip" onClick={() => setAll(!all)}>
          {all ? "Show recent" : "Show all " + log.length}
        </button>
      )}
    </Panel>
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
      </Panel>
      <TrackingSettings status={status} />
      <Panel title="Appearance">
        <p>
          Random picks a new colour gradient every time ALIGN opens. Tap the
          logo to shuffle. Current: {hue}.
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
      <DoneLog db={db} />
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
    [randomHue, setRandomHue] = useState(() => pickIndex()),
    [affirming, setAffirming] = useState(false);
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
  // Keep the home-screen widget current, and apply taps made on it.
  useEffect(() => {
    if (db && window.AlignNative?.widget)
      window.AlignNative.widget(JSON.stringify(widgetState(db, today)));
  }, [db, today]);
  useEffect(() => {
    window.alignWidgetSync = () => {
      let queue = [];
      try {
        queue = JSON.parse(window.AlignNative?.takeWidgetQueue?.() || "[]");
      } catch {}
      if (Array.isArray(queue) && queue.length)
        set((prev) => prev && queue.reduce(applyWidget, prev));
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
  const update = (k, v) => set((prev) => ({ ...prev, [k]: v }));
  const patch = (v) => set((prev) => manual(prev, day, v));
  // A Done / Undo tap: apply it and keep it in the log.
  const mark = (kind, item, done, v) =>
    set((prev) =>
      logDone(manual(prev, day, v), {
        kind,
        id: item.id,
        name: item.name,
        day,
        done,
      }),
    );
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
              mark,
              manage,
              edit,
              modal,
              nav: go,
              affirm: () => setAffirming(true),
            }}
          />
        )}
        {page === "Library" && (
          <Library {...{ db, update, edit, type, setType }} />
        )}
        {page === "Stacks" && (
          <Stacks {...{ db, edit, update, record, patch, modal }} />
        )}
        {page === "Analysis" && <Analysis db={db} day={day} />}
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
      {affirming && (
        <Affirm
          db={db}
          colors={hue[1]}
          close={() => setAffirming(false)}
          checkIn={() => {
            setAffirming(false);
            select("");
            go("Today");
          }}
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
