export const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
// The day you are living: until 4 am it is still yesterday, so a rating or
// tick after midnight lands on the day it belongs to.
export const ROLLOVER = 4;
export const dayOf = (date = new Date()) =>
  dateKey(new Date(date.getTime() - ROLLOVER * 3600e3));
export const dateKey = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
export function shift(day, n) {
  const d = new Date(day + "T12:00:00");
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
export const score = (x) => Number.isInteger(x) && x >= 1 && x <= 5;
export const avg = (a) =>
  a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
export function stats(db, point, end, days) {
  const series = Array.from(
    { length: days * 2 },
    (_, i) => db.days[shift(end, i - 2 * days + 1)]?.ratings?.[point.id],
  );
  const current = series.slice(days).filter(score),
    previous = series.slice(0, days).filter(score);
  return {
    ...point,
    series: series.slice(days),
    count: current.length,
    mean: avg(current),
    prior: avg(previous),
    before: previous.length,
    delta:
      current.length >= 3 && previous.length >= 3
        ? avg(current) - avg(previous)
        : null,
  };
}
// A fresh install starts empty: you write your own tenets, measures, commitments and stacks.
export function initial() {
  return {
    version: 1,
    tenets: [],
    points: [],
    commitments: [],
    days: {},
    stacks: [],
    accent: "#8fd3ff",
    name: null,
    palette: "Random",
    motion: true,
  };
}
// Whether there is anything a backup would save.
export const worthKeeping = (db) =>
  !!db &&
  (["tenets", "points", "commitments", "stacks"].some((k) => db[k].length) ||
    Object.keys(db.days).length > 0);
export function validate(db) {
  const ids = new Set();
  function item(x) {
    if (
      !x ||
      typeof x.name !== "string" ||
      !x.name.trim() ||
      typeof x.id !== "string" ||
      !/^[-\w]{1,80}$/.test(x.id) ||
      ids.has(x.id) ||
      typeof (x.detail ?? "") !== "string" ||
      (x.archived != null && typeof x.archived !== "string")
    )
      return false;
    ids.add(x.id);
    return true;
  }
  const tagged = (x) => item(x) && list(x.tags, (t) => typeof t === "string");
  const record = (x) => x && typeof x === "object" && !Array.isArray(x);
  const list = (a, f) => Array.isArray(a) && a.every(f);
  return (
    db?.version === 1 &&
    /^#[\da-f]{6}$/i.test(db.accent) &&
    typeof db.motion === "boolean" &&
    (db.palette == null || typeof db.palette === "string") &&
    (db.name == null ||
      (typeof db.name === "string" && db.name.length <= 60)) &&
    (db.persona == null ||
      (typeof db.persona === "string" && db.persona.length <= 120)) &&
    list(
      db.tenets,
      (t) =>
        item(t) &&
        (t.hue == null ||
          (Number.isInteger(t.hue) && t.hue >= 0 && t.hue < 1000)),
    ) &&
    (db.setupHidden == null || typeof db.setupHidden === "boolean") &&
    (db.dayEnds == null ||
      (typeof db.dayEnds === "string" &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(db.dayEnds))) &&
    list(db.points, tagged) &&
    list(
      db.commitments,
      (x) =>
        tagged(x) &&
        Number.isFinite(x.target) &&
        x.target > 0 &&
        typeof x.unit === "string" &&
        (x.perWeek == null ||
          (Number.isInteger(x.perWeek) && x.perWeek >= 1 && x.perWeek <= 7)) &&
        (x.minutes == null ||
          (Number.isInteger(x.minutes) &&
            x.minutes >= 0 &&
            x.minutes <= 1440)) &&
        list(x.week, (n) => Number.isInteger(n) && n >= 0 && n < 7) &&
        (x.feeds == null || list(x.feeds, (m) => typeof m === "string")) &&
        typeof x.start === "string",
    ) &&
    list(
      db.stacks,
      (s) =>
        item(s) &&
        (s.at == null || /^([01]\d|2[0-3]):[0-5]\d$/.test(s.at)) &&
        (s.week == null ||
          (list(s.week, (n) => Number.isInteger(n) && n >= 0 && n < 7) &&
            s.week.length > 0)) &&
        list(
          s.steps,
          (x) =>
            item(x) &&
            Number.isFinite(x.minutes) &&
            (x.ref == null || typeof x.ref === "string"),
        ),
    ) &&
    list(
      db.rules ?? [],
      (r) =>
        record(r) &&
        typeof r.id === "string" &&
        /^[-a-z0-9]+$/i.test(r.id) &&
        typeof r.source === "string" &&
        typeof r.target === "string" &&
        typeof r.auto === "boolean" &&
        typeof r.paused === "boolean" &&
        Number.isInteger(r.min) &&
        r.min > 0 &&
        (r.window == null ||
          (record(r.window) &&
            /^([01]\d|2[0-3]):[0-5]\d$/.test(r.window.from) &&
            /^([01]\d|2[0-3]):[0-5]\d$/.test(r.window.to))),
    ) &&
    (db.rules == null || Array.isArray(db.rules)) &&
    (db.log == null || list(db.log, logEntry)) &&
    record(db.days) &&
    Object.entries(db.days).every(
      ([d, v]) =>
        /^\d{4}-\d\d-\d\d$/.test(d) &&
        shift(d, 0) === d &&
        record(v) &&
        record(v.actions ?? {}) &&
        Object.values(v.actions ?? {}).every(
          (a) =>
            record(a) &&
            ["done", "actual"].includes(a.field) &&
            ["Completed", "Edited", "Skipped", "Undone"].includes(a.state) &&
            typeof a.target === "string" &&
            typeof a.name === "string" &&
            typeof a.reason === "string",
        ) &&
        [v.signals, v.corrections].every(
          (o) =>
            o == null ||
            (record(o) &&
              Object.values(o).every((n) => Number.isSafeInteger(n) && n >= 0)),
        ) &&
        (v.read == null || (Number.isSafeInteger(v.read) && v.read >= 0)) &&
        typeof (v.note ?? "") === "string" &&
        (v.notes == null ||
          (Array.isArray(v.notes) &&
            v.notes.every(
              (n) =>
                record(n) &&
                typeof n.id === "string" &&
                typeof n.at === "string" &&
                typeof n.text === "string" &&
                (n.tone == null || ["good", "bad"].includes(n.tone)),
            ))) &&
        record(v.ratings ?? {}) &&
        Object.values(v.ratings ?? {}).every((x) => score(x) || x === 0) &&
        record(v.actual ?? {}) &&
        Object.values(v.actual ?? {}).every(
          (x) => Number.isFinite(x) && x >= 0,
        ) &&
        record(v.done ?? {}) &&
        Object.values(v.done ?? {}).every((x) => typeof x === "boolean") &&
        record(v.plan ?? {}) &&
        Object.values(v.plan ?? {}).every((x) => typeof x === "boolean"),
    )
  );
}
// Every Done / Undo on a commitment or stack, newest last, capped.
export const LOG_MAX = 2000;
export function logDone(db, e, at = new Date()) {
  const entry = {
    at: at.toISOString(),
    day: e.day,
    kind: e.kind,
    id: e.id,
    name: e.name,
    done: e.done,
    via: e.via || "app",
  };
  return { ...db, log: [...(db.log || []), entry].slice(-LOG_MAX) };
}
const logEntry = (x) =>
  x &&
  typeof x === "object" &&
  typeof x.at === "string" &&
  !Number.isNaN(Date.parse(x.at)) &&
  /^\d{4}-\d\d-\d\d$/.test(x.day) &&
  ["commitment", "stack"].includes(x.kind) &&
  typeof x.id === "string" &&
  typeof x.name === "string" &&
  typeof x.done === "boolean" &&
  ["app", "widget"].includes(x.via);
// Planned time, written the way you'd say it: "30 min", "1 h", "1 h 30 min".
export function fmtMin(m) {
  if (!m) return "";
  const h = Math.floor(m / 60),
    r = m % 60;
  return [h ? h + " h" : "", r ? r + " min" : ""].filter(Boolean).join(" ");
}
// A habit in a stack can be one of your commitments (x.ref): it then takes
// that commitment's name and time, and shares its Done.
export function stepOf(db, x) {
  const c = x.ref && db.commitments.find((y) => y.id === x.ref);
  return c ? { ...x, name: c.name, minutes: c.minutes || 0, linked: c } : x;
}
// Pass db to count linked commitments' time; leave it out to count only the
// stack's own habits (what the day's plan adds on top of commitments).
export const stackMinutes = (s, db) =>
  s.steps.reduce((sum, x) => sum + ((db ? stepOf(db, x) : x).minutes || 0), 0);
// A commitment done several times a day ("times", target > 1) counts sessions.
export const several = (c) => !!c && c.unit === "times" && c.target > 1;
// A linked habit is done when its commitment is; for a commitment done
// several times a day, each habit is one session and keeps its own tick.
export function stepDone(db, row, x) {
  const c = x.ref && db.commitments.find((y) => y.id === x.ref);
  if (!c || several(c)) return !!row.done?.[x.id];
  return isDone(c, row.actual?.[c.id]);
}
// A stack with habits is done when all of them are.
export const stackDone = (db, row, s) =>
  s.steps.length
    ? s.steps.every((x) => stepDone(db, row, x))
    : !!row.done?.[s.id];
// One Done / Undo tap on a commitment, a stack or one habit in a stack.
// Commitments, the habits linked to them and their stacks move together.
// Returns the day's new { actual, done } and a log entry per item that flipped.
export function tap(db, row, kind, id, done, stackId) {
  const actual = { ...row.actual },
    marks = { ...row.done },
    touched = new Set();
  const linked = (cid) =>
    db.stacks.flatMap((s) =>
      s.steps.filter((x) => x.ref === cid).map((x) => [s, x]),
    );
  // fromStep: the tap was on one linked habit, which is already marked.
  const commit = (cid, fromStep) => {
    const c = db.commitments.find((y) => y.id === cid);
    if (!c) return;
    if (!several(c)) {
      if (done) actual[cid] = c.target;
      else delete actual[cid];
      for (const [s, x] of linked(cid)) {
        marks[x.id] = done;
        touched.add(s);
      }
      return;
    }
    // One session more or less.
    const n = Math.max(0, (actual[cid] || 0) + (done ? 1 : -1));
    if (n) actual[cid] = n;
    else delete actual[cid];
    if (fromStep) return;
    // From Today or the widget: close the next open habit for it, or reopen
    // the last one closed, so each session closes one stack.
    const list = linked(cid),
      pick = done
        ? list.find(([, x]) => !marks[x.id])
        : list.reverse().find(([, x]) => marks[x.id]);
    if (pick) {
      marks[pick[1].id] = done;
      touched.add(pick[0]);
    }
  };
  if (kind === "commitment") commit(id);
  else {
    const s = db.stacks.find((y) => y.id === (kind === "stack" ? id : stackId));
    if (!s) return { actual, done: marks, events: [] };
    const steps =
      kind === "stack" ? s.steps : s.steps.filter((x) => x.id === id);
    if (kind === "stack") marks[s.id] = done;
    touched.add(s);
    for (const x of steps) {
      const c = x.ref && db.commitments.find((y) => y.id === x.ref);
      if (several(c)) {
        // Count a session only when this habit's tick actually changes.
        if (!!marks[x.id] !== done) {
          marks[x.id] = done;
          commit(x.ref, true);
        }
      } else {
        marks[x.id] = done;
        if (c) commit(x.ref);
      }
    }
  }
  for (const s of touched)
    if (s.steps.length)
      marks[s.id] = s.steps.every((x) =>
        stepDone(db, { actual, done: marks }, x),
      );
  const events = [];
  for (const c of db.commitments) {
    const was = row.actual?.[c.id] || 0,
      now = actual[c.id] || 0;
    // Each session of a several-a-day commitment is logged.
    if (several(c) ? was !== now : isDone(c, was) !== isDone(c, now))
      events.push({
        kind: "commitment",
        id: c.id,
        name: c.name,
        done: several(c) ? now > was : isDone(c, now),
      });
  }
  for (const s of db.stacks)
    if (stackDone(db, row, s) !== stackDone(db, { actual, done: marks }, s))
      events.push({
        kind: "stack",
        id: s.id,
        name: s.name,
        done: stackDone(db, { actual, done: marks }, s),
      });
  // The item tapped is logged first.
  events.sort((a, b) => (b.id === id) - (a.id === id));
  return { actual, done: marks, events };
}
// A stack and its habits share one "done" state: finishing the stack ticks
// every habit, and ticking the last habit finishes the stack.
export function stackMark(row, stack, done) {
  const next = { ...row.done, [stack.id]: done };
  for (const x of stack.steps) next[x.id] = done;
  return next;
}
export function stepMark(row, stack, stepId) {
  const next = { ...row.done, [stepId]: !row.done?.[stepId] };
  if (stack.steps.length) next[stack.id] = stack.steps.every((x) => next[x.id]);
  return next;
}
// Each tenet keeps the colour slot it was given, whatever its position.
export function nextHue(tenets) {
  const used = new Set(tenets.map((t) => t.hue));
  let h = 0;
  while (used.has(h)) h++;
  return h;
}
// A commitment's tenets follow the measures it feeds, so the link is set in
// one place. A commitment that feeds nothing keeps tenets picked by hand.
// Returns db itself when nothing changes.
export function syncTenets(db) {
  if (!db) return db;
  let changed = false;
  const commitments = db.commitments.map((c) => {
    const fed = db.points.filter(
      (p) => !p.archived && (c.feeds || []).includes(p.id),
    );
    if (!fed.length) return c;
    const tags = [...new Set(fed.flatMap((p) => p.tags))];
    if (tags.length === c.tags.length && tags.every((t) => c.tags.includes(t)))
      return c;
    changed = true;
    return { ...c, tags };
  });
  return changed ? { ...db, commitments } : db;
}
export function migrate(db) {
  db = syncTenets(db);
  if (!db || db.tenets.every((t) => Number.isInteger(t.hue))) return db;
  const tenets = [];
  db.tenets.forEach((t, i) => {
    if (Number.isInteger(t.hue)) return tenets.push(t);
    const taken = [...db.tenets, ...tenets].some((y) => y !== t && y.hue === i);
    tenets.push({ ...t, hue: taken ? nextHue([...db.tenets, ...tenets]) : i });
  });
  return { ...db, tenets };
}
// Stacks run every day unless given weekdays.
export const stackDue = (s, d) =>
  !s.week || s.week.includes(new Date(d + "T12:00:00").getDay());
// A commitment that is a habit in a stack due that day is ticked inside the
// stack, so Today lists it there and not again among commitments.
export const inStack = (db, c, d) =>
  db.stacks.some(
    (s) => !s.archived && stackDue(s, d) && s.steps.some((x) => x.ref === c.id),
  );
export const scheduled = (c, d) =>
  d >= c.start &&
  (!c.archived || d < c.archived) &&
  c.week.includes(new Date(d + "T12:00:00").getDay());
// Weekly quotas ("3 times a week") are due every day until the week's count is met.
export const live = (c, d) => d >= c.start && (!c.archived || d < c.archived);
export const due = (c, d) => (c.perWeek ? live(c, d) : scheduled(c, d));
// A day's notes, oldest first. The single reflection from earlier versions
// comes first, without a time.
export const notesOf = (row) => [
  ...(row?.note?.trim() ? [{ id: "note", at: "", text: row.note }] : []),
  ...(row?.notes || []),
];
export const isDone = (c, v) => Number.isFinite(v) && v >= c.target;
// Weeks run Sunday to Saturday.
export function weekStart(day) {
  const n = new Date(day + "T12:00:00").getDay();
  return shift(day, -n);
}
export function weekCount(db, c, day) {
  const start = weekStart(day);
  let n = 0;
  for (let i = 0; i < 7; i++)
    if (isDone(c, db.days[shift(start, i)]?.actual?.[c.id])) n++;
  return n;
}
// What the last seven days say for a tenet, as a short line for its poster:
// how often it was kept, or how it was rated. Only good news; otherwise "".
export function proof(db, tenet, day) {
  const days = Array.from({ length: 14 }, (_, i) => db.days[shift(day, -i)]),
    mine = (x) => !x.archived && x.tags.includes(tenet.id),
    kept = db.commitments
      .filter(mine)
      .map((c) => [
        c.name,
        days.slice(0, 7).filter((d) => isDone(c, d?.actual?.[c.id])).length,
      ])
      .filter(([, n]) => n),
    times = kept.reduce((t, [, n]) => t + n, 0);
  if (times > 1)
    return (
      (kept.length > 1 ? "Kept " : kept[0][0] + " ") + times + "× in 7 days"
    );
  const points = db.points.filter(mine),
    mean = (span) =>
      span.flatMap((d) => points.map((p) => d?.ratings?.[p.id])).filter(score),
    now = mean(days.slice(0, 7)),
    then = mean(days.slice(7));
  if (now.length < 3) return "";
  if (avg(now) >= 4) return avg(now).toFixed(1) + " of 5 in 7 days";
  const up = then.length < 3 ? 0 : avg(now) - avg(then);
  return up >= 0.2 ? "Up " + up.toFixed(1) + " on the week before" : "";
}
// Whether it is time to look back on the day: from four hours before it ends
// (bedtime, in Settings; ten at night if none is set) until the next starts.
export function isEvening(db, now = new Date()) {
  const mins = now.getHours() * 60 + now.getMinutes(),
    // Minutes since the day turned over.
    since = (m) => (m - ROLLOVER * 60 + 1440) % 1440,
    [h, m] = (db.dayEnds || "22:00").split(":").map(Number),
    end = since(h * 60 + m);
  // A bedtime just past the rollover closes the day before it.
  return since(mins) >= (end < 240 ? 1440 : end) - 240;
}
// A day in a line, once it has been rated: its average, against yesterday's,
// what stood out and how much was kept.
export function dayLine(db, day) {
  const live = db.points.filter((p) => !p.archived),
    of = (d) => (p) => db.days[d]?.ratings?.[p.id],
    now = of(day),
    rated = live.filter((p) => score(now(p))),
    row = db.days[day] || {},
    kept = db.commitments.filter(
      (c) => !c.archived && isDone(c, row.actual?.[c.id]),
    ).length,
    said = [];
  if (rated.length) {
    const mean = avg(rated.map(now)),
      // Like with like: only the vitals rated on both days.
      then = of(shift(day, -1)),
      both = rated.filter((p) => score(then(p))),
      by = both.length ? avg(both.map(now)) - avg(both.map(then)) : 0,
      best = Math.max(...rated.map(now)),
      top = rated.filter((p) => now(p) === best).map((p) => p.name);
    said.push(
      `A ${mean.toFixed(1)} day` +
        (Math.abs(by) < 0.05
          ? ""
          : `, ${Math.abs(by).toFixed(1)} ${by > 0 ? "up" : "down"} on ` +
            (day === dayOf() ? "yesterday" : "the day before")) +
        ".",
    );
    if (mean < 2.5) said.push("Tomorrow is new.");
    else if (top.length <= 2 && top.length < rated.length)
      said.push(top.join(" and ") + " stood out.");
  }
  if (kept)
    said.push(kept + (kept === 1 ? " commitment" : " commitments") + " kept.");
  return said.join(" ") || "Nothing to add. Tomorrow is new.";
}
// Where a weekly quota stands on a day: done this week (today included),
// still to do, the days left in the week counting today, and whether today
// can't be skipped (as many left to do as days left, so today must be one).
export function weekly(db, c, day) {
  const count = weekCount(db, c, day),
    need = Math.max(0, c.perWeek - count),
    days = 7 - new Date(day + "T12:00:00").getDay(),
    doneToday = isDone(c, db.days[day]?.actual?.[c.id]);
  return { count, need, days, must: !doneToday && need > 0 && need >= days };
}
// Is a weekly quota planned for today? You say so (row.plan), or it is
// needed today to meet the week. Planned days count in Today's planned time.
export function plannedOn(db, c, day, row = db.days[day] || {}) {
  if (!c.perWeek) return due(c, day);
  if (isDone(c, row.actual?.[c.id])) return true;
  const w = weekly(db, c, day);
  if (!w.need) return false;
  return row.plan?.[c.id] ?? w.must;
}
// A week's score is pulled toward the usual level by K ratings' worth, so a
// week with two ratings can't outrank a week with six.
export const K = 5;
export const weighted = (ratings, usual) =>
  ratings.length
    ? (ratings.reduce((a, b) => a + b, 0) + K * usual) / (ratings.length + K)
    : null;
export const reorder = (items, i, j) => {
  const next = [...items];
  next.splice(j, 0, ...next.splice(i, 1));
  return next;
};
// Compare only explicit logs and ratings on the same date.
export function compare(db, c, measure, dates) {
  const met = [],
    below = [];
  for (const day of dates) {
    const entry = db.days[day],
      actual = entry?.actual?.[c.id],
      rating = entry?.ratings?.[measure.id];
    if (Number.isFinite(actual) && score(rating))
      (actual >= c.target ? met : below).push(rating);
  }
  if (Math.min(met.length, below.length) < 3) return null;
  return { met: avg(met), below: avg(below), n: met.length, m: below.length };
}
