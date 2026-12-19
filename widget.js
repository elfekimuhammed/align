// The Android home-screen widget can't read the app's storage, so the app
// hands it a small list for today, and the widget queues taps for the app to
// apply the next time it opens.
import { due, isDone, logDone, weekCount } from "./model.js";
import { manual } from "./rules.js";

const MAX = 6;

export function widgetState(db, day) {
  const row = db.days[day] || {};
  const items = [];
  for (const c of db.commitments) {
    if (!due(c, day)) continue;
    const done = isDone(c, row.actual?.[c.id]),
      count = c.perWeek ? weekCount(db, c, day) : 0;
    if (c.perWeek && count >= c.perWeek && !done) continue;
    items.push({
      k: "c",
      id: c.id,
      name: c.name,
      done,
      ...(c.perWeek ? { count, per: c.perWeek } : {}),
    });
  }
  for (const s of db.stacks)
    items.push({
      k: "s",
      id: s.id,
      name: s.name,
      done: !!row.done?.[s.id],
      steps: s.steps.map((x) => x.name).join(" · "),
    });
  items.sort((a, b) => a.done - b.done);
  return { day, name: db.name || "", items: items.slice(0, MAX) };
}

// One queued tap: { k: "c" | "s", id, day, done, t } (t = tap time, ms).
export function applyWidget(db, e) {
  if (!e || typeof e.id !== "string" || !/^\d{4}-\d\d-\d\d$/.test(e.day))
    return db;
  const row = db.days[e.day] || {},
    at = Number.isFinite(e.t) ? new Date(e.t) : new Date(),
    entry = (kind, x) => ({
      kind,
      id: x.id,
      name: x.name,
      day: e.day,
      done: !!e.done,
      via: "widget",
    });
  if (e.k === "c") {
    const c = db.commitments.find((x) => x.id === e.id);
    if (!c) return db;
    const actual = { ...row.actual };
    if (e.done) actual[c.id] = c.target;
    else delete actual[c.id];
    return logDone(manual(db, e.day, { actual }), entry("commitment", c), at);
  }
  const s = db.stacks.find((x) => x.id === e.id);
  if (e.k === "s" && s)
    return logDone(
      manual(db, e.day, { done: { ...row.done, [e.id]: !!e.done } }),
      entry("stack", s),
      at,
    );
  return db;
}
