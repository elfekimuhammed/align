import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  validate,
  stats,
  shift,
  scheduled,
  reorder,
  compare,
  due,
  weekStart,
  weekCount,
  weighted,
  logDone,
} from "./model.js";
import { breakdown, segments } from "./breakdown.js";
import { sample } from "./fixture.js";
import { widgetState, applyWidget } from "./widget.js";
const commitment = (extra) => ({
  id: "c1",
  name: "Exercise",
  tags: [],
  target: 1,
  unit: "times",
  start: "2026-01-01",
  week: [0, 1, 2, 3, 4, 5, 6],
  ...extra,
});
test("skips and blanks do not count and stress is never inverted", () => {
  const db = sample(),
    point = db.points[0],
    end = "2026-01-03";
  for (const [i, value] of [5, 0, 4, 3, null, null, null, 1, 2, 3].entries())
    if (value != null)
      db.days[shift(end, -i)] = { ratings: { [point.id]: value } };
  const row = stats(db, point, end, 7);
  assert.equal(row.mean, 4);
  assert.equal(row.count, 3);
  assert.equal(row.delta, 2);
  assert.equal(shift(end, -3), "2025-12-31");
  assert.ok(validate(JSON.parse(JSON.stringify(db))));
  db.days[end].ratings[point.id] = 6;
  assert.equal(validate(db), false);
});
test("start and archive boundaries use local weekdays", () => {
  const c = { start: "2026-01-01", week: [4], archived: "2026-01-08" };
  assert.ok(scheduled(c, "2026-01-01"));
  assert.ok(!scheduled(c, "2026-01-02"));
  assert.ok(!scheduled(c, "2026-01-08"));
});
test("commitment comparisons require three paired entries per group", () => {
  const db = sample(),
    dates = Array.from({ length: 7 }, (_, i) => shift("2026-01-01", i));
  const run = () =>
    compare(db, { id: "exercise", target: 30 }, { id: "focus" }, dates);
  dates.forEach(
    (d, i) =>
      (db.days[d] = {
        ratings: { focus: i < 3 ? 5 : 2 },
        actual: i < 5 ? { exercise: i < 3 ? 30 : 0 } : {},
      }),
  );
  assert.equal(run(), null);
  db.days[dates[5]].actual.exercise = 20;
  assert.deepEqual(run(), { met: 5, below: 2, n: 3, m: 3 });
});
test("habit order remains stable after moving a step", () => {
  assert.deepEqual(reorder(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
});

import { decide, manual, runRules, undo, evaluate } from "./rules.js";
test("approval is explicit, undo is idempotent and manual progress wins", () => {
  const day = "2026-12-19",
    db = sample(),
    phone = { running: true };
  const c = {
    id: "goal",
    name: "Exercise",
    target: 30,
    unit: "min",
    tags: [],
    week: [6],
    start: day,
  };
  db.commitments = [c];
  const rule = {
    id: "link",
    source: "work",
    min: 30,
    auto: false,
    paused: false,
    target: c.id,
  };
  db.rules = [rule];
  db.days[day] = { signals: { work: 30 } };
  assert.equal(runRules(db, day, phone), db);
  const approved = decide(db, day, rule.id, phone);
  assert.ok(validate(approved));
  assert.equal(approved.days[day].actual.goal, 30);
  const edited = manual(approved, day, { actual: { goal: 22 } });
  assert.equal(undo(edited, day, rule.id), edited);
  const reverted = undo(approved, day, rule.id);
  assert.equal(reverted.days[day].actual.goal, undefined);
  assert.equal(decide(reverted, day, rule.id, phone), reverted);
  assert.equal(evaluate(db, day, rule, null).state, "Connect in Settings");
  assert.equal(
    evaluate(db, day, { ...rule, paused: true }, phone).state,
    "Paused",
  );
  assert.equal(evaluate(db, day, { ...rule, min: 31 }, phone).state, "Waiting");
  const partial = manual(db, day, { actual: { goal: 15 } });
  assert.equal(decide(partial, day, rule.id, phone), partial);
});
test("automatic stack links never cascade or override skips", () => {
  const db = sample(),
    day = "2026-12-19";
  const [a, b, c] = db.stacks[0].steps;
  db.rules = [a, b].map((s, i) => ({
    id: "r" + i,
    source: s.id,
    target: [b, c][i].id,
    auto: true,
    min: 1,
    paused: false,
  }));
  db.days[day] = { done: { [a.id]: true } };
  const skipped = decide(db, day, "r0", null, true);
  assert.equal(runRules(skipped, day, null), skipped);
  const next = runRules(db, day, null);
  assert.equal(next.days[day].done[b.id], true);
  assert.equal(next.days[day].done[c.id], undefined);
  assert.equal(runRules(next, day, null), next);
});
test("a fresh install has no preloaded library", () => {
  const db = initial();
  for (const k of ["tenets", "points", "commitments", "stacks"])
    assert.deepEqual(db[k], []);
  assert.ok(validate(db));
  assert.equal(validate({ ...db, palette: 3 }), false);
  assert.equal(db.name, null);
  assert.ok(validate({ ...db, name: "Alex" }));
  assert.equal(validate({ ...db, name: 5 }), false);
});

test("weekly quotas count done days from Monday", () => {
  const db = sample();
  const c = commitment({ perWeek: 3 });
  db.commitments = [c];
  assert.equal(weekStart("2026-12-19"), "2026-12-14");
  assert.equal(weekStart("2026-12-14"), "2026-12-14");
  db.days["2026-12-13"] = { actual: { [c.id]: 1 } };
  db.days["2026-12-15"] = { actual: { [c.id]: 1 } };
  db.days["2026-12-18"] = { actual: { [c.id]: 1 } };
  assert.equal(weekCount(db, c, "2026-12-19"), 2);
  assert.ok(due(c, "2026-12-19"));
  assert.ok(validate(db));
  assert.equal(validate({ ...db, commitments: [{ ...c, perWeek: 9 }] }), false);
});

test("a thin week is pulled toward the usual level", () => {
  const thin = weighted([5, 5], 3),
    full = weighted([4, 5, 4, 5, 4, 5], 3);
  assert.ok(full > thin);
  assert.equal(weighted([], 3), null);
});

test("widget taps apply to the right day", () => {
  const db = sample();
  const c = commitment();
  db.commitments = [c];
  const s = db.stacks[0];
  const state = widgetState(db, "2026-12-19");
  assert.ok(state.items.some((x) => x.id === s.id && x.k === "s"));
  let next = applyWidget(db, {
    k: "c",
    id: c.id,
    day: "2026-12-19",
    done: true,
  });
  assert.equal(next.days["2026-12-19"].actual[c.id], c.target);
  next = applyWidget(next, { k: "s", id: s.id, day: "2026-12-19", done: true });
  assert.equal(next.days["2026-12-19"].done[s.id], true);
  next = applyWidget(next, {
    k: "c",
    id: c.id,
    day: "2026-12-19",
    done: false,
  });
  assert.equal(next.days["2026-12-19"].actual[c.id], undefined);
  assert.deepEqual(
    next.log.map((e) => [e.kind, e.done, e.via]),
    [
      ["commitment", true, "widget"],
      ["stack", true, "widget"],
      ["commitment", false, "widget"],
    ],
  );
  assert.equal(
    applyWidget(next, { k: "c", id: "nope", day: "2026-12-19", done: true }),
    next,
  );
  assert.ok(validate(next));
});

test("done taps are logged, capped and validated", () => {
  let db = { ...initial(), commitments: [commitment()] };
  const at = new Date("2026-12-19T08:15:00Z");
  db = logDone(
    db,
    {
      kind: "commitment",
      id: "c1",
      name: "Exercise",
      day: "2026-12-19",
      done: true,
    },
    at,
  );
  assert.deepEqual(db.log, [
    {
      at: at.toISOString(),
      day: "2026-12-19",
      kind: "commitment",
      id: "c1",
      name: "Exercise",
      done: true,
      via: "app",
    },
  ]);
  assert.ok(validate(db));
  assert.equal(
    validate({ ...db, log: [{ ...db.log[0], kind: "nap" }] }),
    false,
  );
  for (let i = 0; i < 2100; i++)
    db = logDone(
      db,
      {
        kind: "stack",
        id: "s",
        name: "S",
        day: "2026-12-19",
        done: i % 2 === 0,
      },
      at,
    );
  assert.equal(db.log.length, 2000);
});

test("the tenet breakdown adds up to the average", () => {
  const db = {
    ...initial(),
    tenets: [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
    ],
    points: [
      { id: "p", name: "P", tags: ["a"] },
      { id: "q", name: "Q", tags: ["a", "b"] },
      { id: "r", name: "R", tags: [] },
    ],
    days: {
      "2026-12-18": { ratings: { p: 5, q: 2, r: 3 } },
      "2026-12-19": { ratings: { p: 4, q: 0 } },
    },
  };
  const parts = breakdown(
    db,
    ["2026-12-18", "2026-12-19"],
    db.tenets.map((t) => ({ ...t, color: "#fff" })),
    "#999",
  );
  const sum = parts.reduce((s, x) => s + x.part, 0);
  assert.ok(Math.abs(sum - (5 + 2 + 3 + 4) / 4) < 1e-9);
  assert.deepEqual(
    parts.map((x) => x.id),
    ["a", "b", "other"],
  );
  assert.ok(Math.abs(parts[0].share - 2.5 / 4) < 1e-9);
  assert.equal(segments(parts, 10).length, 10);
});
