// Categorical colours for tenets, in a fixed, colour-blind-checked order.
export const SERIES = [
  "#338ced",
  "#e76624",
  "#00a888",
  "#d28e05",
  "#e24d8b",
  "#0aac23",
  "#9887ef",
  "#eb6263",
];
export const UNLINKED = "#93a1b6";
export const colorOf = (db, id) => {
  const i = db.tenets.findIndex((t) => t.id === id);
  if (i < 0) return UNLINKED;
  const h = db.tenets[i].hue;
  return SERIES[(Number.isInteger(h) ? h : i) % SERIES.length];
};
