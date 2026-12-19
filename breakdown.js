// Split the period's average into what each tenet adds. Every rating counts
// once: a measure linked to two tenets gives each half of it, and measures
// with no active tenet go to "Other". The parts add up to the average exactly.
export function breakdown(db, dates, tenets, other) {
  const ids = new Set(tenets.map((t) => t.id)),
    w = {},
    sum = {};
  let n = 0;
  for (const d of dates) {
    const ratings = db.days[d]?.ratings;
    if (!ratings) continue;
    for (const p of db.points) {
      const v = ratings[p.id];
      if (!(Number.isInteger(v) && v >= 1 && v <= 5)) continue;
      n++;
      const to = p.tags.filter((t) => ids.has(t));
      const keys = to.length ? to : ["other"];
      for (const k of keys) {
        w[k] = (w[k] || 0) + 1 / keys.length;
        sum[k] = (sum[k] || 0) + v / keys.length;
      }
    }
  }
  if (!n) return [];
  return [...tenets, { id: "other", name: "Other", color: other }]
    .filter((t) => w[t.id])
    .map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      share: w[t.id] / n,
      mean: sum[t.id] / w[t.id],
      part: sum[t.id] / n,
    }));
}

// Hand out `lit` meter segments in proportion to each part (largest remainder).
export function segments(parts, lit) {
  const total = parts.reduce((s, p) => s + p.part, 0) || 1,
    raw = parts.map((p) => (p.part / total) * lit),
    out = raw.map(Math.floor);
  let left = lit - out.reduce((s, x) => s + x, 0);
  raw
    .map((x, i) => [x - Math.floor(x), i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => left-- > 0 && out[i]++);
  return parts.flatMap((p, i) => Array(out[i]).fill(p.color));
}

// How well commitments and stacks were kept, week by week, over the period.
// `weeks` is the period's Monday-start weeks (each a list of its days inside
// the period). Today only counts once it's done, so an open day isn't a miss.
export function keeping(db, weeks, day, helpers) {
  const { scheduled, live, isDone, weekStart, shift, colorOf } = helpers;
  const start = weeks[0]?.[0];
  if (!start) return [];
  const rows = [];
  for (const c of db.commitments) {
    if (c.start > day || (c.archived && c.archived <= start)) continue;
    const doneOn = (d) => isDone(c, db.days[d]?.actual?.[c.id]);
    let got = 0,
      want = 0,
      met = 0,
      closed = 0;
    const cells = weeks.map((w) => {
      if (c.perWeek) {
        const full = Array.from({ length: 7 }, (_, i) =>
            shift(weekStart(w[0]), i),
          ),
          open = full.filter((d) => live(c, d) && d <= day);
        if (!open.length) return null;
        const count = full.filter((d) => d <= day && doneOn(d)).length,
          now = full.includes(day) && count < c.perWeek,
          // A week the commitment started part-way through only counts if met.
          partial = c.start > full[0] && count < c.perWeek;
        if (!now && !partial) {
          got += Math.min(count, c.perWeek);
          want += c.perWeek;
          closed++;
          if (count >= c.perWeek) met++;
        }
        return { v: Math.min(1, count / c.perWeek), now };
      }
      const due = w.filter(
        (d) => scheduled(c, d) && (d < day || (d === day && doneOn(d))),
      );
      const done = due.filter(doneOn).length;
      got += done;
      want += due.length;
      const now = w.includes(day);
      return due.length || now
        ? { v: due.length ? done / due.length : 0, now }
        : null;
    });
    const tenet = db.tenets.find((t) => !t.archived && c.tags.includes(t.id));
    rows.push({
      id: c.id,
      name: c.name,
      kind: c.perWeek ? c.perWeek + "× a week" : "commitment",
      color: tenet ? colorOf(db, tenet.id) : null,
      cells,
      // Weekly quotas are judged by whole weeks met, so the % matches the text.
      rate: c.perWeek
        ? closed
          ? met / closed
          : null
        : want
          ? got / want
          : null,
      text: want
        ? c.perWeek
          ? `met ${met} of ${closed} ${closed === 1 ? "week" : "weeks"}`
          : `${got} of ${want} days`
        : "starts this week",
    });
  }
  for (const s of db.stacks) {
    const first = Object.keys(db.days)
      .filter((d) => db.days[d].done?.[s.id])
      .sort()[0];
    let got = 0,
      want = 0;
    const cells = weeks.map((w) => {
      const days = w.filter(
        (d) => first && d >= first && (d < day || db.days[d]?.done?.[s.id]),
      );
      const done = days.filter((d) => db.days[d]?.done?.[s.id]).length;
      got += done;
      want += days.length;
      const now = w.includes(day);
      return days.length || (now && first)
        ? { v: days.length ? done / days.length : 0, now }
        : null;
    });
    rows.push({
      id: s.id,
      name: s.name,
      kind: "stack",
      color: null,
      cells,
      rate: want ? got / want : null,
      text: want ? `${got} of ${want} days` : "not done yet",
    });
  }
  return rows;
}
