// Colour gradients. Each stop keeps at least 4.5:1 contrast with the dark ink used on top of it.
export const PALETTES = [
  ["Synthwave", ["#5ef6ff", "#a78bff", "#ff8ad8"]],
  ["Sunset", ["#ffb86b", "#ff7fa8", "#b48cff"]],
  ["Aurora", ["#6dffb0", "#4fd1ff", "#a98bff"]],
  ["Ember", ["#ffd166", "#ff8f5a", "#ff6f91"]],
  ["Acid", ["#c8ff3a", "#5ef6ff", "#8fb0ff"]],
  ["Tropic", ["#7cffcb", "#ffe46b", "#ff8fb1"]],
  ["Citrus", ["#f5ff6b", "#9dff8a", "#5ef0d0"]],
  ["Lavender", ["#e0b3ff", "#9f8cff", "#7ac7ff"]],
  ["Rose gold", ["#ffc8a8", "#ff9fb8", "#e3a6ff"]],
  ["Mint", ["#b8ffe0", "#6fe8c8", "#7fd0ff"]],
  ["Neon tide", ["#3de0ff", "#4d7cff", "#a08bff"]],
  ["Glacier", ["#8fd3ff", "#4aa8ff", "#7b8cff"]],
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
