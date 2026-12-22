import { due, tap, logDone, stepOf, stepDone, stackDue } from "./model.js";

export const sensors = {
  first: "Work Wi-Fi detected",
  wake: "Phone unlocked",
  work: "Work Wi-Fi minutes",
  screen: "Screen minutes",
  unlocks: "Unlocks",
};
// Things done in ALIGN itself, known without the phone's signals.
export const inside = { read: "Affirmations read" };
// Triggers that happen at a moment, which a link can limit to a time of day
// ("Phone unlocked between 6:00 and 8:00").
export const timed = (source) => source === "first" || source === "wake";
export const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const minsOf = (hhmm) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3);
export const inWindow = (m, w) => {
  if (!w) return true;
  const a = minsOf(w.from),
    b = minsOf(w.to);
  // A window may run past midnight (22:00 to 02:00).
  return a <= b ? m >= a && m <= b : m >= a || m <= b;
};
export const clock = (m) =>
  new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
export const windowText = (w) =>
  w ? " between " + clock(minsOf(w.from)) + " and " + clock(minsOf(w.to)) : "";
const minuteOf = (t) => {
  const d = new Date(t);
  return d.getHours() * 60 + d.getMinutes();
};
// When a timed trigger happened today, in minutes after midnight, or null.
// Unlocks come from the phone as a list of minutes, so the first one inside
// the window counts even if the phone was unlocked earlier in the night.
function moment(row, rule, phone, day) {
  if (rule.source === "first") {
    const t = row.signals?.first;
    return t ? minuteOf(t) : null;
  }
  const times = phone?.unlockTimes?.[day] || [];
  return times.find((m) => inWindow(m, rule.window)) ?? null;
}
export function activities(db) {
  return [
    ...db.commitments
      .filter((c) => !c.archived)
      .map((c) => ({
        ...c,
        field: "actual",
        label: c.name,
      })),
    ...db.stacks.flatMap((s) =>
      s.steps.map((h) => ({
        ...h,
        stack: s,
        field: "done",
        label: s.name + " / " + stepOf(db, h).name,
      })),
    ),
  ];
}
export function evaluate(db, day, rule, phone) {
  const row = db.days[day] || {},
    list = activities(db);
  const choice = list.find((x) => x.id === rule.target),
    target = choice?.ref
      ? list.find((x) => x.id === choice.ref && x.field === "actual")
      : choice,
    step = list.find((x) => x.id === rule.source && x.field === "done");
  const { source, min } = rule,
    own = Object.hasOwn(inside, source);
  const at = timed(source) ? moment(row, rule, phone, day) : null;
  const title = step
    ? "Finish " + step.label
    : own
      ? inside[source]
      : timed(source)
        ? sensors[source] + windowText(rule.window)
        : (sensors[source] || "Missing habit") + " ≥ " + min;
  const name = choice?.label || "Missing activity";
  const amount = step
    ? stepDone(db, row, step)
    : own
      ? row[source]
      : timed(source)
        ? at
        : (row.corrections?.[source] ?? row.signals?.[source]);
  const reason =
    step || own
      ? title
      : timed(source)
        ? at == null
          ? title
          : sensors[source] + " at " + clock(at)
        : title + " · observed " + (amount ?? "—");
  const receipt = row.actions?.[rule.id];
  let state;
  if (!target || (!step && !own && !Object.hasOwn(sensors, source)))
    state = "Edit this link";
  else if (rule.paused) state = "Paused";
  else if (receipt) state = receipt.state;
  else if (
    target.field === "actual"
      ? !due(target, day)
      : target.stack && !stackDue(target.stack, day)
  )
    state = "Not scheduled today";
  else if (row[target.field]?.[target.id] != null) state = "Already logged";
  else if (
    step &&
    Object.values(row.actions || {}).some(
      (a) =>
        (a.target === source || a.target === step.ref) &&
        a.state === "Completed",
    )
  )
    state = "Waiting for a manual check-off";
  else if (
    !step &&
    !own &&
    !(source === "work" || source === "first"
      ? phone?.running
      : phone?.screen && phone?.access)
  )
    state = "Connect in Settings";
  else if (timed(source) && at != null && !inWindow(at, rule.window))
    state = "Outside the time today";
  else if (
    step || own
      ? !amount
      : timed(source)
        ? at == null
        : amount == null || amount < min
  )
    state = "Waiting";
  else state = "Ready";
  return { state, name, title, reason, target };
}
function write(db, d, row) {
  return { ...db, days: { ...db.days, [d]: row } };
}
// Use the same linked-step propagation and history as a manual tap.
function applyCompletion(db, d, row, receipt, done) {
  const { target, field } = receipt;
  const stack =
    field === "done" &&
    db.stacks.find((s) => s.steps.some((x) => x.id === target));
  const r = tap(
    db,
    row,
    field === "actual" ? "commitment" : "step",
    target,
    done,
    stack?.id,
  );
  if (!done) delete r[field][target];
  return r.events.reduce(
    (next, e) => logDone(next, { ...e, day: d }),
    write(db, d, { ...row, done: r.done, actual: r.actual }),
  );
}
export function decide(db, d, id, phone, skip = false) {
  const rule = db.rules?.find((r) => r.id === id);
  if (!rule) return db;
  const { state, name, reason, target } = evaluate(db, d, rule, phone);
  if (state !== "Ready") return db;
  const row = { ...db.days[d] },
    field = target.field;
  const receipt = {
    name,
    reason,
    target: target.id,
    field,
    state: skip ? "Skipped" : "Completed",
  };
  row.actions = { ...row.actions, [id]: receipt };
  return skip ? write(db, d, row) : applyCompletion(db, d, row, receipt, true);
}
// A yes or skip from the widget's question. The phone already showed the
// trigger, so this trusts the answer instead of re-reading phone signals,
// and only acts if nothing was decided or logged for that link today.
export function confirm(db, d, id, skip, reason) {
  const rule = db.rules?.find((r) => r.id === id);
  if (!rule || rule.paused || rule.auto) return db;
  const row = { ...db.days[d] },
    { name, title, target } = evaluate(db, d, rule, {
      running: true,
      screen: true,
      access: true,
    });
  if (!target || row.actions?.[id]) return db;
  if (row[target.field]?.[target.id] != null) return db;
  if (
    target.field === "actual"
      ? !due(target, d)
      : target.stack && !stackDue(target.stack, d)
  )
    return db;
  const receipt = {
    name,
    reason:
      (typeof reason === "string" && reason ? reason.slice(0, 80) : title) +
      " · on widget",
    target: target.id,
    field: target.field,
    state: skip ? "Skipped" : "Completed",
  };
  row.actions = { ...row.actions, [id]: receipt };
  return skip ? write(db, d, row) : applyCompletion(db, d, row, receipt, true);
}
export function runRules(db, d, phone) {
  if (!db) return db;
  return (db.rules || []).reduce(
    (next, r) => (r.auto ? decide(next, d, r.id, phone) : next),
    db,
  );
}
export function undo(db, d, id) {
  const row = db.days[d],
    a = row?.actions?.[id];
  if (a?.state !== "Completed") return db;
  const out = {
    ...row,
    actions: { ...row.actions, [id]: { ...a, state: "Undone" } },
  };
  // Old receipts for linked steps never owned the commitment's actual log.
  if (
    a.field === "done" &&
    db.stacks.some((s) => s.steps.some((x) => x.id === a.target && x.ref))
  ) {
    out.done = { ...row.done };
    delete out.done[a.target];
    return write(db, d, out);
  }
  return applyCompletion(db, d, out, a, false);
}
export function manual(db, d, patch) {
  const row = db.days[d] || {},
    actions = { ...row.actions };
  for (const [id, a] of Object.entries(actions)) {
    if (
      a.state === "Completed" &&
      patch[a.field] &&
      patch[a.field][a.target] !== row[a.field]?.[a.target]
    )
      actions[id] = { ...a, state: "Edited" };
  }
  return write(db, d, { ...row, ...patch, actions });
}
