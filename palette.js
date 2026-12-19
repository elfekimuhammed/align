// Blue gradients. Each stop keeps at least 4.5:1 contrast with the dark ink used on top of it.
export const PALETTES = [
  ["Glacier", ["#8fd3ff", "#4aa8ff", "#7b8cff"]],
  ["Neon tide", ["#3de0ff", "#4d7cff", "#a08bff"]],
  ["Ice signal", ["#b9f0ff", "#5cc8ff", "#6f86ff"]],
  ["Deep current", ["#59a6ff", "#8a7dff", "#47d1ff"]],
  ["Arctic", ["#a6f4ff", "#61b8ff", "#6f8bff"]],
  ["Lagoon", ["#5ff0e0", "#3fb6ff", "#6b8bff"]],
  ["Ultramarine", ["#7aa2ff", "#5a78ff", "#9f8cff"]],
  ["Polar night", ["#c3d6ff", "#7f9cff", "#58c3ff"]],
  ["Cobalt haze", ["#6fc8ff", "#7d6bff", "#b6a6ff"]],
  ["Sky wire", ["#9be7ff", "#3d9bff", "#4fe3ff"]],
];
export const RANDOM = "Random";
export const pickIndex = (avoid = -1) => {
  let i = Math.floor(Math.random() * PALETTES.length);
  if (i === avoid) i = (i + 1) % PALETTES.length;
  return i;
};
export function resolve(choice, randomIndex) {
  const i = PALETTES.findIndex(([name]) => name === choice);
  return PALETTES[i < 0 ? randomIndex : i];
}
export const cssVars = ([, [c1, c2, c3]]) => ({
  "--c1": c1,
  "--c2": c2,
  "--c3": c3,
  "--accent": c1,
});
