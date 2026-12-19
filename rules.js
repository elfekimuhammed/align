import { scheduled } from "./model.js";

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
        label: s.name + " / " + h.name,
      })),
    ),
  ];
}
export function evaluate(db, day, rule, phone) {
  const row = db.days[day] || {},
    list = activities(db);
  const target = list.find((x) => x.id === rule.target),
    step = list.find((x) => x.id === rule.source && x.field === "done");
  const { source, min } = rule;
  const title = step
    ? "Finish " + step.label
    : source === "first"
      ? sensors.first
      : (sensors[source] || "Missing habit") + " ≥ " + min;
  const name = target?.label || "Missing activity";
  const amount = step
    ? row.done?.[source]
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
  else if (target.field === "actual" && !scheduled(target, day))
    state = "Not scheduled today";
  else if (row[target.field]?.[rule.target] != null) state = "Already logged";
  else if (
    step &&
    Object.values(row.actions || {}).some(
      (a) => a.target === source && a.state === "Completed",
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
// When a link ticks or unticks a habit, keep its stack's own Done in step.
function syncStack(db, row, id) {
  const s = db.stacks.find((x) => x.steps.some((h) => h.id === id));
  if (!s) return row;
  return {
    ...row,
    done: { ...row.done, [s.id]: s.steps.every((h) => row.done?.[h.id]) },
  };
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
  if (!skip)
    row[field] = {
      ...row[field],
      [target.id]: field === "done" ? true : target.target,
    };
  row.actions = { ...row.actions, [id]: receipt };
  return write(db, d, field === "done" ? syncStack(db, row, target.id) : row);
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
  const next = { ...row[a.field] };
  delete next[a.target];
  const out = {
    ...row,
    [a.field]: next,
    actions: { ...row.actions, [id]: { ...a, state: "Undone" } },
  };
  return write(db, d, a.field === "done" ? syncStack(db, out, a.target) : out);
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
