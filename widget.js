// The Android home-screen widget can't read the app's storage, so the app
// hands it a small list for today, and the widget queues taps for the app to
// apply the next time it opens.
import {
  due,
  isDone,
  logDone,
  stackDone,
  stackMinutes,
  stepOf,
  tap,
  weekCount,
} from "./model.js";
import { manual } from "./rules.js";

const MAX = 6;

export function widgetState(db, day) {
  const row = db.days[day] || {};
  const items = [];
  for (const c of db.commitments) {
    if (!due(c, day)) continue;
    const done = isDone(c, row.actual?.[c.id]),
      count = c.perWeek ? weekCount(db, c, day) : 0;
    items.push({
      k: "c",
      id: c.id,
      name: c.name,
      done,
      settled: done || (c.perWeek > 0 && count >= c.perWeek),
      ...(c.minutes ? { mins: c.minutes } : {}),
      ...(c.perWeek ? { count, per: c.perWeek } : {}),
    });
  }
  for (const s of db.stacks)
    items.push({
      k: "s",
      id: s.id,
      name: s.name,
      done: stackDone(db, row, s),
      settled: stackDone(db, row, s),
      ...(stackMinutes(s, db) ? { mins: stackMinutes(s, db) } : {}),
      steps: s.steps.map((x) => stepOf(db, x).name).join(" · "),
    });
  // Open items first; done ones and met weekly quotas sink to the bottom.
  items.sort((a, b) => a.settled - b.settled);
  return {
    day,
    name: db.name || "",
    items: items.slice(0, MAX).map(({ settled, ...x }) => x),
  };
}

// One queued tap: { k: "c" | "s", id, day, done, t } (t = tap time, ms).
export function applyWidget(db, e) {
  if (!e || typeof e.id !== "string" || !/^\d{4}-\d\d-\d\d$/.test(e.day))
    return db;
  const kind = { c: "commitment", s: "stack" }[e.k],
    list = kind === "commitment" ? db.commitments : db.stacks;
  if (!kind || !list.some((x) => x.id === e.id)) return db;
  const at = Number.isFinite(e.t) ? new Date(e.t) : new Date(),
    { actual, done, events } = tap(
      db,
      db.days[e.day] || {},
      kind,
      e.id,
      !!e.done,
    );
  return events.reduce(
    (next, x) => logDone(next, { ...x, day: e.day, via: "widget" }, at),
    manual(db, e.day, { actual, done }),
  );
}
