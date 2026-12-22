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
  weekly,
  plannedOn,
  weighted,
  logDone,
  stackMark,
  stepMark,
  tap,
  stepOf,
  stackMinutes,
  nextHue,
  migrate,
  scheduled as sched,
  live,
  isDone,
  fmtMin,
  dayOf,
  syncTenets,
  isEvening,
  dayLine,
  worthKeeping,
  proof,
  stackDue,
  inStack,
} from "./model.js";
import { colorOf } from "./colors.js";
import {
  breakdown,
  segments,
  keeping,
  helps,
  trends,
  punch,
} from "./breakdown.js";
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

import { decide, manual, runRules, undo, evaluate, inWindow } from "./rules.js";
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

test("weekly quotas count done days from Sunday", () => {
  const db = sample();
  const c = commitment({ perWeek: 3 });
  db.commitments = [c];
  // Saturday 19 Dec ends the week that began on Sunday 13 Dec.
  assert.equal(weekStart("2026-12-19"), "2026-12-13");
  assert.equal(weekStart("2026-12-13"), "2026-12-13");
  assert.equal(weekStart("2026-12-20"), "2026-12-20");
  db.days["2026-12-12"] = { actual: { [c.id]: 1 } };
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

test("a stack and its habits share one done state", () => {
  const st = { id: "s", name: "Morning", steps: [{ id: "a" }, { id: "b" }] };
  assert.deepEqual(stackMark({}, st, true), { s: true, a: true, b: true });
  assert.deepEqual(
    stackMark({ done: { s: true, a: true, b: true } }, st, false),
    {
      s: false,
      a: false,
      b: false,
    },
  );
  let done = stepMark({}, st, "a");
  assert.equal(done.s, false);
  done = stepMark({ done }, st, "b");
  assert.equal(done.s, true);
  assert.equal(stepMark({ done }, st, "a").s, false);
});

test("tenet colours follow the tenet, not its position", () => {
  const old = {
    ...initial(),
    tenets: [
      { id: "x", name: "X" },
      { id: "y", name: "Y" },
    ],
  };
  const db = migrate(old);
  assert.deepEqual(
    db.tenets.map((t) => t.hue),
    [0, 1],
  );
  assert.ok(validate(db));
  const before = colorOf(db, "y");
  const swapped = { ...db, tenets: [db.tenets[1], db.tenets[0]] };
  assert.equal(colorOf(swapped, "y"), before);
  assert.equal(nextHue(db.tenets), 2);
  assert.equal(nextHue([{ hue: 0 }, { hue: 2 }]), 1);
  assert.equal(migrate(db), db);
});

test("kept rates skip open days and judge weekly quotas by whole weeks", () => {
  const day = "2026-12-19"; // a Saturday
  const db = {
    ...initial(),
    commitments: [
      commitment({ id: "d", start: "2026-12-07" }),
      commitment({ id: "w", name: "Gym", start: "2026-12-07", perWeek: 2 }),
    ],
    stacks: [{ id: "s", name: "Morning", steps: [] }],
    days: {},
  };
  const on = (d, patch) => (db.days[d] = { ...db.days[d], ...patch });
  // week of Dec 7: daily done 5 of 7, gym twice (met)
  for (const d of ["07", "08", "09", "10", "11"])
    on("2026-12-" + d, { actual: { d: 1 } });
  on("2026-12-08", { actual: { d: 1, w: 1 } });
  on("2026-12-10", { actual: { d: 1, w: 1 }, done: { s: true } });
  // this week: daily done Mon-Fri, today still open; gym once so far
  for (const d of ["14", "15", "16", "17", "18"])
    on("2026-12-" + d, { actual: { d: 1 } });
  on("2026-12-15", { actual: { d: 1, w: 1 } });
  const weeks = [
    [
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ],
    [
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
    ],
  ];
  const rows = keeping(db, weeks, day, {
    scheduled: sched,
    live,
    isDone,
    weekStart,
    shift,
    colorOf,
  });
  const daily = rows.find((r) => r.id === "d"),
    gym = rows.find((r) => r.id === "w"),
    stack = rows.find((r) => r.id === "s");
  assert.equal(daily.text, "10 of 12 days");
  assert.equal(gym.text, "met 1 of 1 week");
  assert.equal(gym.rate, 1);
  assert.equal(gym.cells[1].now, true);
  assert.equal(stack.text, "1 of 9 days");
});

test("planned time is stored, validated and shown plainly", () => {
  assert.equal(fmtMin(30), "30 min");
  assert.equal(fmtMin(60), "1 h");
  assert.equal(fmtMin(90), "1 h 30 min");
  assert.equal(fmtMin(0), "");
  const db = {
    ...initial(),
    dayEnds: "22:00",
    commitments: [commitment({ minutes: 30 })],
  };
  assert.ok(validate(db));
  assert.equal(validate({ ...db, dayEnds: "25:00" }), false);
  assert.equal(
    validate({ ...db, commitments: [commitment({ minutes: 2.5 })] }),
    false,
  );
  const state = widgetState(
    {
      ...db,
      stacks: [
        {
          id: "s",
          name: "Morning",
          steps: [
            { id: "a", name: "Wash", minutes: 10 },
            { id: "b", name: "Walk", minutes: 20 },
          ],
        },
      ],
    },
    "2026-12-19",
  );
  assert.deepEqual(
    state.items.map((x) => x.mins),
    [30, 30],
  );
});

test("a commitment in a stack shares one Done with it", () => {
  const db = {
    commitments: [{ id: "fr", name: "French", target: 1, minutes: 30 }],
    stacks: [
      {
        id: "am",
        name: "Morning",
        steps: [
          { id: "w", name: "Water", minutes: 5 },
          { id: "l", name: "old name", minutes: 0, ref: "fr" },
        ],
      },
    ],
  };
  assert.equal(stepOf(db, db.stacks[0].steps[1]).name, "French");
  assert.equal(stackMinutes(db.stacks[0], db), 35);
  assert.equal(stackMinutes(db.stacks[0]), 5); // time plan counts French once
  // Ticking French in Today ticks its habit, but not the whole stack.
  let r = tap(db, {}, "commitment", "fr", true);
  assert.equal(r.actual.fr, 1);
  assert.equal(r.done.l, true);
  assert.equal(r.done.am, false);
  assert.deepEqual(
    r.events.map((e) => e.id),
    ["fr"],
  );
  // Ticking the other habit finishes the stack; both are logged.
  r = tap(db, r, "step", "w", true, "am");
  assert.equal(r.done.am, true);
  assert.deepEqual(
    r.events.map((e) => e.kind + ":" + e.id),
    ["stack:am"],
  );
  // Undoing the stack undoes French too, and logs both.
  r = tap(db, r, "stack", "am", false);
  assert.equal(r.actual.fr, undefined);
  assert.deepEqual(r.events.map((e) => e.id).sort(), ["am", "fr"]);
});

test("links are validated", () => {
  const db = initial();
  db.points = [{ id: "m", name: "Learning", detail: "", tags: [] }];
  db.commitments = [
    {
      id: "c",
      name: "French",
      detail: "",
      tags: [],
      target: 1,
      unit: "times",
      week: [0, 1, 2, 3, 4, 5, 6],
      start: "2026-01-01",
      feeds: ["m"],
    },
  ];
  db.stacks = [
    {
      id: "s",
      name: "AM",
      detail: "",
      steps: [{ id: "x", name: "French", minutes: 0, ref: "c" }],
    },
  ];
  assert.ok(validate(db));
  db.commitments[0].feeds = "m";
  assert.ok(!validate(db));
  db.commitments[0].feeds = ["m"];
  db.stacks[0].steps[0].ref = 4;
  assert.ok(!validate(db));
});

test("a linked weekly habit uses the commitment log and never chains", () => {
  const db = sample(),
    day = "2026-12-19",
    phone = { running: true };
  const c = commitment({ week: [], perWeek: 3 });
  db.commitments = [c];
  const stack = db.stacks[0],
    step = stack.steps[0];
  db.stacks = [
    { ...stack, steps: [{ ...step, ref: c.id }] },
    {
      id: "later",
      name: "Later",
      steps: [
        { id: "alias", name: "Linked", ref: c.id, minutes: 0 },
        stack.steps[1],
      ],
    },
  ];
  db.days[day] = { signals: { work: 30 } };
  const rule = {
    id: "r",
    source: "work",
    min: 30,
    auto: true,
    paused: false,
    target: step.id,
  };
  db.rules = [
    rule,
    { ...rule, id: "chain", source: "alias", target: stack.steps[1].id },
  ];
  const next = runRules(db, day, phone);
  assert.equal(next.days[day].actual.c1, 1);
  assert.equal(next.days[day].done[stack.id], true);
  assert.equal(next.days[day].done.alias, true);
  assert.equal(next.days[day].done[stack.steps[1].id], undefined);
  assert.equal(next.log.length, 2);
  assert.ok(validate(next));
  const reverted = undo(next, day, rule.id);
  assert.equal(reverted.days[day].actual.c1, undefined);
  assert.equal(reverted.days[day].done[stack.id], false);
  assert.equal(reverted.days[day].done.alias, false);
});

test("a commitment done twice a day closes one stack per session", () => {
  const db = {
    commitments: [
      { id: "med", name: "Meditate", target: 2, unit: "times", minutes: 5 },
    ],
    stacks: [
      {
        id: "am",
        name: "Morning",
        steps: [{ id: "a", name: "Meditate", minutes: 0, ref: "med" }],
      },
      {
        id: "pm",
        name: "Evening",
        steps: [{ id: "p", name: "Meditate", minutes: 0, ref: "med" }],
      },
    ],
  };
  // Tick it in the evening stack: only that stack closes, one session counted.
  let r = tap(db, {}, "step", "p", true, "pm");
  assert.equal(r.actual.med, 1);
  assert.equal(r.done.pm, true);
  assert.ok(!r.done.am);
  assert.deepEqual(r.events.map((e) => e.kind + ":" + e.id).sort(), [
    "commitment:med",
    "stack:pm",
  ]);
  // Done on Today closes the next open stack (Morning), and completes it.
  r = tap(db, r, "commitment", "med", true);
  assert.equal(r.actual.med, 2);
  assert.equal(r.done.am, true);
  // Undo from Today reopens the last one closed, one session at a time.
  r = tap(db, r, "commitment", "med", false);
  assert.equal(r.actual.med, 1);
  assert.equal(r.done.pm, false);
  assert.equal(r.done.am, true);
  // Done all on a stack whose habit is already ticked doesn't count it twice.
  r = tap(db, r, "stack", "am", true);
  assert.equal(r.actual.med, 1);
});

test("old minute-based commitments are not counted as sessions", () => {
  const db = {
    commitments: [{ id: "x", name: "Run", target: 30, unit: "min" }],
    stacks: [],
  };
  assert.equal(tap(db, {}, "commitment", "x", true).actual.x, 30);
});

test("what helps compares a fed measure on done and not-done days", async () => {
  const { moods } = await import("./breakdown.js");
  const c = {
    id: "med",
    name: "Meditate",
    target: 1,
    unit: "times",
    feeds: ["f"],
    week: [0, 1, 2, 3, 4, 5, 6],
    start: "2026-01-01",
  };
  const db = {
    commitments: [c],
    points: [{ id: "f", name: "Focus", tags: [] }],
    days: {},
  };
  const dates = [];
  for (let i = 1; i <= 8; i++) {
    const d = "2026-02-0" + i;
    dates.push(d);
    const did = i % 2 === 0;
    db.days[d] = { ratings: { f: did ? 4 : 2 }, actual: did ? { med: 1 } : {} };
  }
  const opts = { due: () => true, isDone: (c, v) => v >= c.target };
  const r = helps(db, dates, opts);
  assert.equal(r.ready.length, 1);
  assert.equal(r.ready[0].with, 4);
  assert.equal(r.ready[0].without, 2);
  assert.equal(r.ready[0].diff, 2);
  // Too few days: it waits and says how many it still needs.
  const w = helps(db, dates.slice(0, 3), opts);
  assert.equal(w.ready.length, 0);
  assert.equal(w.waiting[0].need, 3);
  // Notes by tone.
  db.days["2026-02-01"].notes = [{ id: "a", at: "", text: "x", tone: "good" }];
  db.days["2026-02-02"].notes = [{ id: "b", at: "", text: "y", tone: "bad" }];
  const m = moods(db, dates, (row) => row?.notes || []);
  assert.deepEqual(
    [m.good, m.bad, m.cells[0], m.cells[1], m.cells[2]],
    [1, 1, "good", "bad", null],
  );
});

test("widgets can rate a measure and tick one habit", () => {
  const db = sample();
  const p = db.points[0],
    s = db.stacks[0],
    x = s.steps[0];
  const state = widgetState(db, "2026-12-19", { left: 20, startBy: "9:40 PM" });
  assert.equal(state.plan.startBy, "9:40 PM");
  assert.ok(state.rates.some((r) => r.id === p.id));
  assert.ok(Array.isArray(state.score.tenets));
  let next = applyWidget(db, { k: "r", id: p.id, day: "2026-12-19", v: 4 });
  assert.equal(next.days["2026-12-19"].ratings[p.id], 4);
  // Out-of-range ratings are ignored.
  assert.equal(
    applyWidget(next, { k: "r", id: p.id, day: "2026-12-19", v: 9 }),
    next,
  );
  next = applyWidget(next, {
    k: "t",
    id: x.id,
    stack: s.id,
    day: "2026-12-19",
    done: true,
  });
  assert.equal(next.days["2026-12-19"].done[x.id], true);
  const after = widgetState(next, "2026-12-19");
  assert.equal(after.rates.find((r) => r.id === p.id).v, 4);
  if (s.steps.length > 1) assert.equal(after.stack.steps[0].done, true);
});

test("widget layouts only use views a home-screen widget allows", async () => {
  const fs = await import("node:fs");
  // RemoteViews refuses anything else, and the launcher then says it
  // couldn't add the widget.
  const allowed = new Set(
    "FrameLayout LinearLayout RelativeLayout GridLayout Button ImageButton ImageView ProgressBar TextView TextClock ViewFlipper ListView GridView StackView AdapterViewFlipper AnalogClock Chronometer ViewStub".split(
      " ",
    ),
  );
  const dir = "android/res/layout/",
    ids = new Set();
  for (const f of fs.readdirSync(dir)) {
    const xml = fs.readFileSync(dir + f, "utf8");
    for (const [, tag] of xml.matchAll(/<([A-Za-z.]+)[\s/>]/g))
      assert.ok(allowed.has(tag), `${f} uses <${tag}>`);
    for (const [, id] of xml.matchAll(/@\+id\/(\w+)/g)) ids.add(id);
  }
  // Every view the widget code looks up by name exists in a layout.
  for (const f of ["android/Widgets.java", "android/AlignWidget.java"]) {
    const java = fs.readFileSync(f, "utf8");
    for (const [, name, dynamic] of java.matchAll(/id\(c, "(\w+)"( \+)?/g))
      assert.ok(
        dynamic
          ? [...ids].some((x) => new RegExp("^" + name + "\\d+$").test(x))
          : ids.has(name),
        `${f} looks up ${name}${dynamic ? "<n>" : ""}`,
      );
  }
});
test("time windows, unlock triggers and widget answers", () => {
  const w = { from: "06:00", to: "08:00" },
    late = { from: "22:00", to: "02:00" };
  assert.ok(inWindow(6 * 60, w) && inWindow(8 * 60, w));
  assert.ok(!inWindow(5 * 60 + 59, w) && !inWindow(9 * 60, w));
  assert.ok(inWindow(23 * 60, late) && inWindow(60, late));
  assert.ok(!inWindow(12 * 60, late));
  assert.ok(inWindow(12 * 60, undefined));

  const day = "2026-12-19",
    db = sample();
  db.commitments = [
    {
      id: "wake",
      name: "Wake up",
      target: 1,
      unit: "x",
      tags: [],
      week: [6],
      start: day,
    },
  ];
  const rule = {
    id: "morning",
    source: "wake",
    min: 1,
    auto: false,
    paused: false,
    target: "wake",
    window: w,
  };
  db.rules = [rule];
  assert.ok(validate(db));
  assert.ok(
    !validate({ ...db, rules: [{ ...rule, window: { from: "6", to: "8" } }] }),
  );
  const phone = (times) => ({
    running: true,
    screen: true,
    access: true,
    unlockTimes: { [day]: times },
  });
  // An unlock at 5:10 doesn't count; the first one inside the window does.
  assert.equal(evaluate(db, day, rule, phone([310])).state, "Waiting");
  const ready = evaluate(db, day, rule, phone([310, 402]));
  assert.equal(ready.state, "Ready");
  assert.match(ready.reason, /Phone unlocked at/);
  assert.equal(
    evaluate(db, day, rule, { running: true }).state,
    "Connect in Settings",
  );

  // The widget asks; Yes logs it with a receipt, Skip records only the answer.
  const state = widgetState(db, day, {}, phone([402]));
  assert.equal(state.asks.length, 1);
  assert.equal(state.asks[0].ready, true);
  assert.equal(state.asks[0].from, "06:00");
  const yes = applyWidget(db, {
    k: "a",
    id: rule.id,
    day,
    yes: true,
    reason: "Phone unlocked at 6:42",
  });
  assert.ok(validate(yes));
  assert.equal(yes.days[day].actions.morning.state, "Completed");
  assert.match(yes.days[day].actions.morning.reason, /on widget$/);
  assert.ok(yes.days[day].actual.wake != null);
  assert.equal(widgetState(yes, day, {}, phone([402])).asks.length, 0);
  // A second answer for the same day changes nothing.
  assert.equal(applyWidget(yes, { k: "a", id: rule.id, day, yes: false }), yes);
  const skip = applyWidget(db, { k: "a", id: rule.id, day, yes: false });
  assert.equal(skip.days[day].actions.morning.state, "Skipped");
  assert.equal(skip.days[day].actual?.wake, undefined);
  // Automatic links never take widget answers.
  const auto = { ...db, rules: [{ ...rule, auto: true }] };
  assert.equal(
    applyWidget(auto, { k: "a", id: rule.id, day, yes: true }),
    auto,
  );
});

test("day rollover, stack days, tenets from measures", () => {
  // Until 4 am it is still the day before.
  assert.equal(dayOf(new Date(2026, 11, 20, 1, 30)), "2026-12-19");
  assert.equal(dayOf(new Date(2026, 11, 20, 4, 0)), "2026-12-20");

  const db = sample(),
    sat = "2026-12-19",
    sun = "2026-12-20";
  const [m1, m2] = db.points,
    [t1, t2, t3] = db.tenets;
  db.points = db.points.map((p) =>
    p === m1
      ? { ...p, tags: [t1.id] }
      : p === m2
        ? { ...p, tags: [t2.id, t1.id] }
        : p,
  );
  const c = {
    id: "c1",
    name: "Walk",
    tags: [t3.id],
    target: 1,
    unit: "times",
    week: [0, 1, 2, 3, 4, 5, 6],
    start: "2026-01-01",
    feeds: [m1.id, m2.id],
  };
  db.commitments = [c];
  // Tenets follow the measures fed; hand-picked ones give way.
  const synced = syncTenets(db);
  assert.deepEqual(
    [...synced.commitments[0].tags].sort(),
    [t1.id, t2.id].sort(),
  );
  assert.equal(syncTenets(synced), synced);
  // Feeding nothing keeps the tenets picked by hand.
  const loose = { ...db, commitments: [{ ...c, feeds: [] }] };
  assert.equal(syncTenets(loose), loose);

  // A stack on weekdays only; a commitment inside it is ticked there.
  const s = { ...db.stacks[0], week: [1, 2, 3, 4, 5] };
  s.steps = [...s.steps, { id: "h1", name: "Walk", minutes: 0, ref: "c1" }];
  db.stacks = [s];
  assert.ok(validate(db));
  assert.ok(!validate({ ...db, stacks: [{ ...s, week: [] }] }));
  assert.ok(!stackDue(s, sat) && !stackDue(s, sun));
  assert.ok(stackDue(s, "2026-12-21"));
  assert.ok(!inStack(db, c, sat));
  assert.ok(inStack(db, c, "2026-12-21"));
});
test("weekly quotas: rest days after the quota are not skips", () => {
  const db = sample(),
    m = db.points[0],
    c = {
      id: "ex",
      name: "Exercise",
      tags: [],
      target: 1,
      unit: "times",
      week: [0, 1, 2, 3, 4, 5, 6],
      perWeek: 2,
      start: "2026-01-01",
      feeds: [m.id],
    };
  db.commitments = [c];
  db.days = {};
  // Mon, Tue done (quota met), Wed-Sun rest; ratings every day.
  const week = [
    "2026-12-13",
    "2026-12-14",
    "2026-12-15",
    "2026-12-16",
    "2026-12-17",
    "2026-12-18",
    "2026-12-19",
  ];
  week.forEach((d, i) => {
    db.days[d] = {
      ratings: { [m.id]: 4 },
      ...(i < 2 ? { actual: { ex: 1 } } : {}),
    };
  });
  const opts = { due, isDone, weekStart, shift, min: 2 };
  const r = helps(db, week, opts);
  // No skipped days at all: the rest days don't count against it.
  assert.equal(r.ready.length, 0);
  assert.equal(r.waiting[0].off, 0);
  assert.equal(r.waiting[0].on, 2);
});
test("trend lines and the punch card", () => {
  const db = sample(),
    [a, b] = db.points,
    dates = Array.from({ length: 30 }, (_, i) => shift("2026-11-21", i));
  db.days = {};
  // Nothing before day 5; a rises, b falls.
  dates.slice(5).forEach((d, i) => {
    db.days[d] = {
      ratings: {
        [a.id]: Math.min(5, 1 + Math.floor(i / 6)),
        [b.id]: Math.max(1, 5 - Math.floor(i / 6)),
      },
    };
  });
  const t = trends(db, dates, [a, b]);
  assert.equal(t.days[0], dates[5]);
  const [la, lb] = t.lines;
  assert.ok(la.points.at(-1)[1] > la.points[0][1]);
  assert.ok(lb.points.at(-1)[1] < lb.points[0][1]);
  // Short spans keep only the rated days, unsmoothed.
  const short = trends(db, dates.slice(5, 8), [a]);
  assert.deepEqual(
    short.lines[0].points.map((p) => p[1]),
    [1, 1, 1],
  );
  assert.deepEqual(trends(db, dates.slice(0, 5), [a]).lines, []);

  const day = dates.at(-1),
    c = {
      id: "c",
      name: "Run",
      tags: [],
      target: 1,
      unit: "times",
      week: [1, 3, 5],
      start: dates[0],
    };
  db.commitments = [c];
  db.days[dates[2]] = { ...db.days[dates[2]], actual: { c: 1 } };
  const card = punch(db, dates, day, {
    due,
    isDone,
    stackDue: () => true,
    stackDone: () => false,
  });
  const row = card.rows.find((r) => r.id === "c");
  assert.equal(card.days.length, 30);
  assert.equal(row.cells[2], "done");
  // Days off are rest, due days missed are misses.
  dates.forEach((d, i) => {
    if (i === 2 || d === day) return;
    const wd = new Date(d + "T12:00:00").getDay();
    assert.equal(row.cells[i], [1, 3, 5].includes(wd) ? "miss" : "rest");
  });
});

test("a weekly quota is planned for today by choice or by need", () => {
  const db = sample();
  const c = commitment({ perWeek: 3, minutes: 30 });
  db.commitments = [c];
  // Monday 14 Dec: one done on Sunday, two to go, six days left.
  db.days["2026-12-13"] = { actual: { c1: 1 } };
  let w = weekly(db, c, "2026-12-14");
  assert.deepEqual(w, { count: 1, need: 2, days: 6, must: false });
  assert.equal(plannedOn(db, c, "2026-12-14"), false);
  // Say "today": it is planned.
  db.days["2026-12-14"] = { plan: { c1: true } };
  assert.equal(plannedOn(db, c, "2026-12-14"), true);
  assert.ok(validate(db));
  // Friday 18 Dec with still two to go: Friday and Saturday are both needed.
  w = weekly(db, c, "2026-12-18");
  assert.deepEqual(w, { count: 1, need: 2, days: 2, must: true });
  assert.equal(plannedOn(db, c, "2026-12-18"), true);
  // You can still take it off.
  db.days["2026-12-18"] = { plan: { c1: false } };
  assert.equal(plannedOn(db, c, "2026-12-18"), false);
  // Done today counts as planned, whatever the plan said.
  db.days["2026-12-18"] = { plan: { c1: false }, actual: { c1: 1 } };
  assert.equal(plannedOn(db, c, "2026-12-18"), true);
  assert.equal(weekly(db, c, "2026-12-18").must, false);
  // Met for the week: nothing more is planned.
  db.days["2026-12-15"] = { actual: { c1: 1 } };
  db.days["2026-12-19"] = { plan: { c1: true } };
  assert.equal(weekly(db, c, "2026-12-19").need, 0);
  assert.equal(plannedOn(db, c, "2026-12-19"), false);
  // A new week starts on Sunday with the full quota again.
  assert.deepEqual(weekly(db, c, "2026-12-20"), {
    count: 0,
    need: 3,
    days: 7,
    must: false,
  });
  // Daily commitments are planned whenever they are due.
  const d = commitment({ id: "d1", week: [1] });
  assert.equal(plannedOn(db, d, "2026-12-14"), true);
  assert.equal(plannedOn(db, d, "2026-12-15"), false);
  // A plan must be true or false.
  assert.equal(
    validate({ ...db, days: { "2026-12-14": { plan: { c1: "yes" } } } }),
    false,
  );
});

test("a plan for today is gone the next day, which starts at 4 AM", () => {
  const db = sample();
  const c = commitment({ perWeek: 3 });
  db.commitments = [c];
  db.days["2026-12-21"] = { plan: { c1: true } };
  assert.equal(plannedOn(db, c, "2026-12-21"), true);
  assert.equal(plannedOn(db, c, "2026-12-22"), false);
  // 3:30 AM on the 22nd still belongs to the 21st; 4 AM starts the 22nd.
  assert.equal(dayOf(new Date("2026-12-22T03:30:00")), "2026-12-21");
  assert.equal(dayOf(new Date("2026-12-22T04:00:00")), "2026-12-22");
});

import { readings } from "./breakdown.js";
test("reading the affirmations is kept, ticks a linked habit and shows up in Analysis", () => {
  const day = "2026-12-19",
    db = sample();
  db.stacks = [
    {
      id: "am",
      name: "Morning",
      detail: "",
      steps: [{ id: "still", name: "Be still", minutes: 5 }],
    },
  ];
  db.rules = [
    {
      id: "link",
      source: "read",
      min: 1,
      auto: true,
      paused: false,
      target: "still",
    },
  ];
  db.days = { [day]: {} };
  // It needs nothing from the phone.
  assert.equal(evaluate(db, day, db.rules[0], null).state, "Waiting");
  assert.equal(runRules(db, day, null), db);
  const read = runRules(manual(db, day, { read: 1 }), day, null);
  assert.ok(validate(read));
  assert.equal(read.days[day].done.still, true);
  assert.equal(read.days[day].actions.link.reason, "Affirmations read");
  assert.equal(runRules(read, day, null), read);
  assert.ok(!validate(manual(db, day, { read: -1 })));

  const dates = Array.from({ length: 10 }, (_, i) => shift(day, i - 9)),
    some = {
      ...db,
      days: Object.fromEntries(
        dates.map((d, i) => [
          d,
          // From the third day: read, not read, read, ...
          {
            ratings: { [db.points[0].id]: i % 2 ? 2 : 4 },
            ...(i > 1 && i % 2 === 0 ? { read: 1 } : {}),
          },
        ]),
      ),
    },
    r = readings(some, dates, day);
  assert.equal(readings(db, dates, day), null);
  assert.deepEqual(r.lift, { on: 4, off: 2 });
  assert.equal(r.cells.filter((c) => c === "done").length, 4);
  // Eight days since the first; today, not read yet, is left out.
  assert.equal(r.rate, 4 / 7);
});
test("a tenet's poster only brings good news from the last seven days", () => {
  const day = "2026-12-19",
    db = sample(),
    t = db.tenets[0],
    c = {
      id: "run",
      name: "Run",
      target: 1,
      unit: "times",
      tags: [t.id],
      week: [0, 1, 2, 3, 4, 5, 6],
      start: "2026-01-01",
    },
    p = { id: "calm", name: "Calm", tags: [t.id] };
  db.commitments = [c];
  db.points = [p];
  const on = (n, row, from = 0) =>
    Object.fromEntries(
      Array.from({ length: n }, (_, i) => [shift(day, -i - from), row]),
    );
  assert.equal(proof({ ...db, days: {} }, t, day), "");
  db.days = on(9, { actual: { run: 1 } });
  assert.equal(proof(db, t, day), "Run 7× in 7 days");
  db.days = on(1, { actual: { run: 1 } });
  assert.equal(proof(db, t, day), "");
  db.days = on(4, { ratings: { calm: 5 } });
  assert.equal(proof(db, t, day), "5.0 of 5 in 7 days");
  db.days = {
    ...on(4, { ratings: { calm: 3 } }),
    ...on(4, { ratings: { calm: 2 } }, 7),
  };
  assert.equal(proof(db, t, day), "Up 1.0 on the week before");
  db.days = {
    ...on(4, { ratings: { calm: 2 } }),
    ...on(4, { ratings: { calm: 3 } }, 7),
  };
  assert.equal(proof(db, t, day), "");
  assert.equal(proof({ ...db, tenets: [] }, { id: "none" }, day), "");
});

test("the evening starts four hours before bedtime", () => {
  const at = (h, m = 0) => new Date(2026, 5, 10, h, m);
  assert.equal(isEvening({}, at(17, 59)), false);
  assert.equal(isEvening({}, at(18)), true);
  // Past midnight is still the same evening, until the day turns over.
  assert.equal(isEvening({}, at(3, 59)), true);
  assert.equal(isEvening({}, at(4)), false);
  assert.equal(isEvening({ dayEnds: "23:30" }, at(19, 29)), false);
  assert.equal(isEvening({ dayEnds: "23:30" }, at(19, 30)), true);
  assert.equal(isEvening({ dayEnds: "01:00" }, at(20, 59)), false);
  assert.equal(isEvening({ dayEnds: "01:00" }, at(21)), true);
  // A bedtime after the rollover belongs to the evening before.
  assert.equal(isEvening({ dayEnds: "05:00" }, at(12)), false);
  assert.equal(isEvening({ dayEnds: "05:00" }, at(0)), true);
});
test("a day said in a line", () => {
  const db = initial(),
    day = dayOf(),
    point = (id) => ({ id, name: id, tags: [] });
  db.points = ["Calm", "Focus", "Health"].map(point);
  db.commitments = [{ ...point("run"), target: 1 }];
  const say = (ratings, then, actual) =>
    dayLine(
      {
        ...db,
        days: {
          [day]: { ratings, actual },
          [shift(day, -1)]: { ratings: then },
        },
      },
      day,
    );
  assert.equal(
    dayLine({ ...db, days: {} }, day),
    "Nothing to add. Tomorrow is new.",
  );
  assert.equal(
    say({ Calm: 5, Focus: 3, Health: 4 }, undefined, { run: 1 }),
    "A 4.0 day. Calm stood out. 1 commitment kept.",
  );
  // Only the vitals rated on both days are compared; a skip is no rating.
  assert.equal(
    say({ Calm: 4, Focus: 4, Health: 0 }, { Calm: 3, Health: 5 }),
    "A 4.0 day, 1.0 up on yesterday.",
  );
  assert.equal(
    say({ Calm: 1, Focus: 2 }, { Calm: 3, Focus: 2 }),
    "A 1.5 day, 1.0 down on yesterday. Tomorrow is new.",
  );
});

test("a backup is only worth making once there is something in it", () => {
  assert.equal(worthKeeping(null), false);
  assert.equal(worthKeeping(initial()), false);
  assert.equal(worthKeeping({ ...initial(), name: "Alex" }), false);
  assert.equal(
    worthKeeping({ ...initial(), days: { "2026-01-01": { note: "x" } } }),
    true,
  );
  assert.equal(worthKeeping({ ...initial(), tenets: [{ id: "a" }] }), true);
});
