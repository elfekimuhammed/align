export const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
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
export function initial() {
  const tenets = [
    ["Optimism", "I see possibilities rather than limitations."],
    ["Ambition", "I pursue my potential."],
    ["Health", "I protect my physical and mental well-being."],
    ["Curiosity", "I remain eager to learn and understand."],
  ].map(([name, detail]) => ({ name, detail, id: uid() }));
  const points = [
    ["Stress", "How well did I handle pressure?", 2],
    ["Mood", "Did I respond to my feelings with care?", 0, 2],
    ["Drive", "Did I pursue what matters to me?", 1],
    ["Discipline", "Did I follow through on my intentions?", 1],
    ["Health", "Did I care for my body and mind?", 2],
    ["Learning", "Did I make room for new ideas?", 3],
  ].map(([name, detail, ...tags]) => ({
    id: uid(),
    name,
    detail,
    tags: tags.map((i) => tenets[i].id),
  }));
  return {
    version: 1,
    tenets,
    points,
    commitments: [],
    days: {},
    stacks: [
      {
        name: "Morning routine",
        id: uid(),
        detail: "After waking up",
        steps: ["Wake up", "Wash up", "Yoga", "Prep", "Work"].map(
          (name, i) => ({ name, id: uid(), minutes: [5, 5, 10, 30, 0][i] }),
        ),
      },
    ],
    accent: "#5ef6ff",
    motion: true,
  };
}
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
    list(db.tenets, item) &&
    list(db.points, tagged) &&
    list(
      db.commitments,
      (x) =>
        tagged(x) &&
        Number.isFinite(x.target) &&
        x.target > 0 &&
        typeof x.unit === "string" &&
        list(x.week, (n) => Number.isInteger(n) && n >= 0 && n < 7) &&
        typeof x.start === "string",
    ) &&
    list(
      db.stacks,
      (s) =>
        item(s) && list(s.steps, (x) => item(x) && Number.isFinite(x.minutes)),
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
        r.min > 0,
    ) &&
    (db.rules == null || Array.isArray(db.rules)) &&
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
        typeof (v.note ?? "") === "string" &&
        record(v.ratings ?? {}) &&
        Object.values(v.ratings ?? {}).every((x) => score(x) || x === 0) &&
        record(v.actual ?? {}) &&
        Object.values(v.actual ?? {}).every(
          (x) => Number.isFinite(x) && x >= 0,
        ) &&
        record(v.done ?? {}) &&
        Object.values(v.done ?? {}).every((x) => typeof x === "boolean"),
    )
  );
}
export const scheduled = (c, d) =>
  d >= c.start &&
  (!c.archived || d < c.archived) &&
  c.week.includes(new Date(d + "T12:00:00").getDay());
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
