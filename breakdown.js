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
