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
  return i < 0 ? UNLINKED : SERIES[i % SERIES.length];
};
