// The Android home-screen widget can't read the app's storage, so the app
// hands it a small list for today, and the widget queues taps for the app to
// apply the next time it opens.
import {
  due,
  isDone,
  logDone,
  stackMark,
  stackMinutes,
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
      done: !!row.done?.[s.id],
      settled: !!row.done?.[s.id],
      ...(stackMinutes(s) ? { mins: stackMinutes(s) } : {}),
      steps: s.steps.map((x) => x.name).join(" · "),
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
      manual(db, e.day, { done: stackMark(row, s, !!e.done) }),
      entry("stack", s),
      at,
    );
  return db;
}
