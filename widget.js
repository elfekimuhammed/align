// The Android home-screen widget can't read the app's storage, so the app
// hands it a small list for today, and the widget queues taps for the app to
// apply the next time it opens.
import {
  due,
  isDone,
  logDone,
  stackDone,
  stackDue,
  stackMinutes,
  stepDone,
  stepOf,
  tap,
  weekCount,
  weekStart,
  shift,
  score,
  avg,
} from "./model.js";
import { manual, evaluate, confirm, timed } from "./rules.js";
import { colorOf } from "./colors.js";

const MAX = 6;

// Ratings of the given measures over the given days.
const ratingsIn = (db, days, ids) =>
  days.flatMap((d) => {
    const r = db.days[d]?.ratings || {};
    return ids.map((id) => r[id]).filter(score);
  });

// The extra widgets: week score, rate a measure, the stack in progress and a
// tenet to read. `plan` is { left, startBy } from the app's day plan.
// Ask-first links, as yes/no questions for the widgets. A link the app
// already found ready is marked ready; for "phone unlocked" and "work Wi-Fi"
// links the widget checks the phone itself, so the question can show up
// without opening ALIGN.
function asks(db, day, phone) {
  return (db.rules || [])
    .filter((r) => !r.auto && !r.paused)
    .map((r) => ({ r, e: evaluate(db, day, r, phone) }))
    .filter(
      ({ r, e }) =>
        e.state === "Ready" ||
        (timed(r.source) &&
          ["Waiting", "Connect in Settings"].includes(e.state)),
    )
    .slice(0, 4)
    .map(({ r, e }) => ({
      id: r.id,
      name: e.name.split(" / ").pop(),
      source: timed(r.source) ? r.source : "",
      ...(r.window ? { from: r.window.from, to: r.window.to } : {}),
      ready: e.state === "Ready",
      reason: e.reason,
    }));
}

export function widgetExtras(db, day, plan = {}, phone = null) {
  const live = (x) => !x.archived,
    from = weekStart(day),
    days = [],
    prev = [];
  for (let d = from; d <= day; d = shift(d, 1)) days.push(d);
  for (let i = 0; i < 7; i++) prev.push(shift(from, i - 7));
  const pts = db.points.filter(live),
    week = avg(
      ratingsIn(
        db,
        days,
        pts.map((p) => p.id),
      ),
    ),
    before = avg(
      ratingsIn(
        db,
        prev,
        pts.map((p) => p.id),
      ),
    ),
    tenets = db.tenets.filter(live).map((t) => ({
      name: t.name,
      color: colorOf(db, t.id),
      mean: avg(
        ratingsIn(
          db,
          days,
          pts.filter((p) => p.tags.includes(t.id)).map((p) => p.id),
        ),
      ),
    })),
    rated = tenets.filter((t) => t.mean != null),
    low =
      rated.length > 1 ? [...rated].sort((a, b) => a.mean - b.mean)[0] : null,
    row = db.days[day] || {},
    open =
      db.stacks.find(
        (s) =>
          s.steps.length &&
          stackDue(s, day) &&
          !s.steps.every((x) => stepDone(db, row, x)),
      ) || db.stacks.find((s) => s.steps.length && stackDue(s, day)),
    told = db.tenets.filter((t) => live(t) && t.detail?.trim()),
    n = Math.floor(new Date(day + "T12:00:00") / 864e5);
  const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);
  return {
    score: {
      week: r2(week),
      delta: week != null && before != null ? r2(week - before) : null,
      focus: low ? { name: low.name, color: low.color } : null,
      tenets: tenets.map((t) => ({ ...t, mean: r2(t.mean) })),
    },
    plan: { left: plan.left || 0, startBy: plan.startBy || "" },
    asks: asks(db, day, phone),
    rates: pts.map((p) => ({
      id: p.id,
      name: p.name,
      ...(p.detail?.trim() ? { q: p.detail.trim() } : {}),
      v: score(row.ratings?.[p.id]) ? row.ratings[p.id] : 0,
    })),
    stack: open
      ? {
          id: open.id,
          name: open.name,
          steps: open.steps.slice(0, 6).map((x) => {
            const y = stepOf(db, x);
            return {
              id: x.id,
              name: y.name,
              mins: y.minutes || 0,
              done: stepDone(db, row, x),
              ...(y.linked ? { linked: true } : {}),
            };
          }),
        }
      : null,
    // The affirmations widget: how many tenets, and their colours for its
    // light.
    affirm: {
      n: db.tenets.filter(live).length,
      colors: db.tenets.filter(live).map((t) => colorOf(db, t.id)),
    },
    tenet: told.length
      ? {
          name: told[n % told.length].name,
          text: told[n % told.length].detail.trim(),
          color: colorOf(db, told[n % told.length].id),
        }
      : null,
  };
}

export function widgetState(db, day, plan, phone) {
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
  for (const s of db.stacks.filter(
    (s) => stackDue(s, day) || stackDone(db, row, s),
  ))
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
    ...widgetExtras(db, day, plan, phone),
  };
}

// One queued tap: { k: "c" | "s", id, day, done, t } (t = tap time, ms),
// a rating { k: "r", id, day, v }, a habit tick { k: "t", id, stack, day, done }
// or an answer to a link's question { k: "a", id, day, yes, reason }.
export function applyWidget(db, e) {
  if (!e || typeof e.id !== "string" || !/^\d{4}-\d\d-\d\d$/.test(e.day))
    return db;
  if (e.k === "r") {
    if (!score(e.v) || !db.points.some((p) => p.id === e.id)) return db;
    const row = db.days[e.day] || {};
    return manual(db, e.day, { ratings: { ...row.ratings, [e.id]: e.v } });
  }
  if (e.k === "a") return confirm(db, e.day, e.id, !e.yes, e.reason);
  if (e.k === "t") {
    const s = db.stacks.find((x) => x.id === e.stack);
    if (!s || !s.steps.some((x) => x.id === e.id)) return db;
    const at = Number.isFinite(e.t) ? new Date(e.t) : new Date(),
      { actual, done, events } = tap(
        db,
        db.days[e.day] || {},
        "step",
        e.id,
        !!e.done,
        s.id,
      );
    return events.reduce(
      (next, x) => logDone(next, { ...x, day: e.day, via: "widget" }, at),
      manual(db, e.day, { actual, done }),
    );
  }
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
