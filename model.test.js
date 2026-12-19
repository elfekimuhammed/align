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
} from "./model.js";
test("skips and blanks do not count and stress is never inverted", () => {
  const db = initial(),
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
  const db = initial(),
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
