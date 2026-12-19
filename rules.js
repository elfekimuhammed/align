import { due, tap, logDone, stepOf, stepDone } from "./model.js";

export const sensors = {
  first: "Work Wi-Fi detected",
  work: "Work Wi-Fi minutes",
  screen: "Screen minutes",
  unlocks: "Unlocks",
};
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
  const { source, min } = rule;
  const title = step
    ? "Finish " + step.label
    : source === "first"
      ? sensors.first
      : (sensors[source] || "Missing habit") + " ≥ " + min;
  const name = choice?.label || "Missing activity";
  const amount = step
    ? stepDone(db, row, step)
    : (row.corrections?.[source] ?? row.signals?.[source]);
  const reason =
    step || source === "first"
      ? title
      : title + " · observed " + (amount ?? "—");
  const receipt = row.actions?.[rule.id];
  let state;
  if (!target || (!step && !Object.hasOwn(sensors, source)))
    state = "Edit this link";
  else if (rule.paused) state = "Paused";
  else if (receipt) state = receipt.state;
  else if (target.field === "actual" && !due(target, day))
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
    !(source === "work" || source === "first"
      ? phone?.running
      : phone?.screen && phone?.access)
  )
    state = "Connect in Settings";
  else if (step ? !amount : amount == null || amount < min) state = "Waiting";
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
