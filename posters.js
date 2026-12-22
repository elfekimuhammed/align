// What each affirmation poster looks like: where its words sit, the shape of
// its light, its typeface, how its letters arrive, and its colours.
import { rgb, rng } from "./Light";

// ---------- text ----------

// Letters, as a reader sees them (an accent or emoji stays whole). Plain
// Latin needs no looking up, and the segmenter is slow to make, so it is made
// once, if at all.
let cutter = null;
export const graphemes = (s) => {
  if (/^[ -~\u00a0-\u024f]*$/.test(s) || typeof Intl.Segmenter !== "function")
    return [...s];
  cutter ||= new Intl.Segmenter(undefined, { granularity: "grapheme" });
  return Array.from(cutter.segment(s), (g) => g.segment);
};
// Scripts whose letters stand apart; joined scripts such as Arabic arrive
// word by word instead, so their letters stay joined.
export const APART =
  /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{P}\p{S}\s]*$/u;

// ---------- type ----------

// Faces for the line under a name. z: size in px; lh: line height.
const LINES = {
  serif: { f: "Instrument Serif", s: "italic", w: 400, z: 22, lh: 1.28 },
  soft: { f: "Fraunces Variable", s: "italic", w: 300, z: 19, lh: 1.4 },
  sans: { f: "Space Grotesk Variable", s: "normal", w: 400, z: 17, lh: 1.45 },
  mono: { f: "IBM Plex Mono", s: "normal", w: 500, z: 14, lh: 1.6 },
  airy: { f: "Cormorant Variable", s: "italic", w: 400, z: 24, lh: 1.22 },
  vogue: { f: "Bodoni Moda Variable", s: "normal", w: 400, z: 17, lh: 1.45 },
};
// Type sets: a face for the name (family, weight, letter spacing in em, line
// height, capitals or as written) and one for its line. max scales how big it
// may go. Joined faces are never split into letters (whole); no: placements
// that do not suit a face.
const LETTERED = ["tower", "stairs", "spread", "echo", "marquee"];
export const TYPES = {
  grotesk: {
    f: "Space Grotesk Variable",
    w: 700,
    ls: -0.03,
    lh: 0.94,
    caps: true,
    line: "serif",
  },
  light: {
    f: "Space Grotesk Variable",
    w: 300,
    ls: 0.05,
    lh: 1.02,
    caps: true,
    line: "serif",
  },
  gallery: { f: "Syne Variable", w: 700, ls: -0.02, lh: 1, line: "serif" },
  future: {
    f: "Unbounded Variable",
    w: 300,
    ls: 0.01,
    lh: 1.08,
    caps: true,
    line: "soft",
  },
  bold: {
    f: "Bricolage Grotesque Variable",
    w: 700,
    ls: -0.035,
    lh: 0.94,
    line: "serif",
  },
  editorial: {
    f: "Instrument Serif",
    w: 400,
    ls: -0.015,
    lh: 0.94,
    line: "serif",
  },
  soft: { f: "Fraunces Variable", w: 300, ls: -0.015, lh: 1, line: "sans" },
  poster: { f: "Anton", w: 400, ls: 0, lh: 1.02, caps: true, line: "sans" },
  tall: {
    f: "Six Caps",
    w: 400,
    ls: 0.02,
    lh: 1,
    max: 2.1,
    line: "mono",
    no: ["ring", "orbit", "spread", "arch", "tower", "stairs", "echo"],
  },
  dots: {
    f: "Doto Variable",
    w: 900,
    ls: -0.04,
    lh: 1,
    caps: true,
    line: "mono",
    no: ["echo"],
  },
  vogue: {
    f: "Bodoni Moda Variable",
    w: 500,
    ls: -0.02,
    lh: 1.04,
    line: "vogue",
  },
  runway: {
    f: "Bodoni Moda Variable",
    w: 400,
    ls: 0.1,
    lh: 1.08,
    caps: true,
    line: "vogue",
  },
  gothic: {
    f: "Grenze Gotisch Variable",
    w: 400,
    ls: 0,
    lh: 0.92,
    max: 1.15,
    line: "airy",
    no: ["spread", "tower"],
  },
  script: {
    f: "Ms Madi",
    w: 400,
    ls: 0,
    lh: 1.1,
    max: 1.25,
    whole: true,
    line: "airy",
    no: [...LETTERED, "side", "arch", "ring"],
  },
  deco: { f: "Italiana", w: 400, ls: 0.06, lh: 1.02, caps: true, line: "airy" },
  block: { f: "Dela Gothic One", w: 400, ls: -0.02, lh: 1.04, line: "sans" },
  neon: {
    f: "Monoton",
    w: 400,
    ls: 0.01,
    lh: 1.12,
    caps: true,
    line: "sans",
    no: ["echo", "ring", "orbit"],
  },
  swash: {
    f: "Shrikhand",
    w: 400,
    ls: 0,
    lh: 1.06,
    line: "serif",
    no: ["tower", "spread"],
  },
  machine: {
    f: "Major Mono Display",
    w: 400,
    ls: -0.06,
    lh: 1.12,
    line: "mono",
    no: ["echo"],
  },
  whisper: {
    f: "Cormorant Variable",
    s: "italic",
    w: 300,
    ls: -0.02,
    lh: 0.94,
    max: 1.15,
    line: "airy",
    no: ["tower", "spread"],
  },
};

// The poster faces wait in the page (index.html), and count only once they are
// first wanted, not at launch.
export function addFaces() {
  const faces = document.getElementById("faces");
  if (!faces) return;
  document.head.append(faces.content);
  faces.remove();
}
const font = (t, px = 100) =>
  `${t.s || "normal"} ${t.w} ${px}px "${t.f}", sans-serif`;
export const lineOf = (look) => LINES[TYPES[look.type].line];
// Has a poster's two faces unpacked before it comes up, so the tap that
// brings it does not wait on them.
export const prime = (look) => {
  addFaces();
  return Promise.all(
    [TYPES[look.type], lineOf(look)].map(async (t) => {
      const face = font(t);
      if (here.has(face)) return;
      await document.fonts?.load(face);
      here.add(face);
      // A pen that has drawn with the stand-in may hold on to it.
      pen = null;
    }),
  ).catch(() => {});
};
// The faces known to be unpacked. The browser itself also calls a face ready
// when it has not heard of it yet.
const here = new Set();

// How much larger than asked the phone sets text (its font size setting), in
// the page and in drawings. A poster's name fills its place whatever that is,
// so it is asked for smaller by as much; its line grows, and is given room.
let zoomed = null;
export function textZoom() {
  if (zoomed) return zoomed;
  const box = document.createElement("div"),
    face = "100px monospace",
    ns = "http://www.w3.org/2000/svg",
    svg = document.createElementNS(ns, "svg"),
    drawn = document.createElementNS(ns, "text"),
    set = document.createElement("span");
  box.style.cssText =
    "position:fixed;left:0;top:0;width:3000px;visibility:hidden;white-space:pre;letter-spacing:0";
  set.style.font = drawn.style.font = face;
  set.textContent = drawn.textContent = "0000000000";
  svg.append(drawn);
  box.append(set, svg);
  document.body.append(box);
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = face;
  const asked = ctx.measureText("0000000000").width,
    near = (w) => (Math.abs(w / asked - 1) < 0.01 ? 1 : w / asked || 1),
    zoom = {
      page: near(set.getBoundingClientRect().width),
      drawn: near(drawn.getComputedTextLength()),
    };
  box.remove();
  return (zoomed = zoom);
}

// ---------- fitting ----------

// Names are measured in their own face and set as large as their place
// allows, so a short one fills the screen and a long one still fits.
let pen = null;
const widths = new Map();
// The width of some text in em, as it is set: letter by letter when split.
function measure(text, t, split) {
  const key = [t.f, t.w, t.s, t.ls, split, text].join("|");
  if (widths.has(key)) return widths.get(key);
  pen ||= document.createElement("canvas").getContext("2d");
  pen.font = font(t);
  const letters = graphemes(text),
    w =
      (split
        ? letters.reduce((s, c) => s + pen.measureText(c).width, 0)
        : pen.measureText(text).width) /
        100 +
      letters.length * (t.ls || 0);
  // Not until the face is there: the fallback's widths would be wrong.
  if (here.has(font(t))) widths.set(key, w);
  return w;
}
// The largest size (px) at which the text fits a box of w by h, wrapped at
// spaces (or on one line), and how many lines that takes.
export function fitText(text, t, { w, h, max, min = 16, one, split }) {
  const words = text.split(/\s+/).filter(Boolean),
    ems = words.map((x) => measure(x, t, split)),
    gap = 0.27 + (t.ls || 0),
    lh = t.lh;
  if (one) {
    const all = ems.reduce((s, x) => s + x + gap, -gap);
    return Math.max(min, Math.min(max, h / lh, w / all));
  }
  let size = Math.min(max, w / Math.max(...ems));
  for (; size > min; size *= 0.96) {
    let lines = 1,
      x = 0;
    for (const e of ems) {
      if (x && (x + gap + e) * size > w) ((lines += 1), (x = 0));
      x += (x ? gap : 0) + e;
    }
    if (lines * lh * size <= h) break;
  }
  return Math.max(min, size);
}
// How a line is set in a placement: its size, how wide it may run and about
// how tall that makes it (px).
export function fitLine(line, face, width, zoom = 1) {
  if (!line) return { px: face.z, wide: 0, tall: 0 };
  const n = line.length,
    // Past a point a larger line would crowd out the name.
    grow = Math.min(zoom, n > 60 ? 1.15 : 1.3),
    px = face.z * (n > 150 ? 0.8 : n > 95 ? 0.9 : 1) * grow,
    wide = Math.min(width, px * (n > 95 ? 17 : 12.2)),
    rows = Math.ceil((measure(line, face) * px) / (wide * 0.9));
  return { px, wide, tall: 18 + rows * face.lh * px };
}
export const setCase = (s, t) => (t.caps ? s.toLocaleUpperCase() : s);

// ---------- placements ----------

// Where the words sit. The name's box: w and h as shares of the screen, max
// its largest size as a share of the screen's width. from, to: the stretch of
// the screen's height the name and its line share. one: a single line (rows:
// how many times it is set); letters: the longest single word it takes, for
// letters that stand apart; short: the longest name; line: the longest line
// under it (needs: it must have one); long: it takes a very long line.
export const LAYOUTS = {
  low: { w: 1, h: 0.34, max: 0.42, from: 0.5, long: true },
  high: { w: 1, h: 0.3, max: 0.36, from: 0.11, to: 0.46, long: true },
  corner: { w: 1, h: 0.3, max: 0.36, from: 0.5, long: true },
  center: { w: 1, h: 0.24, max: 0.36, from: 0.52 },
  split: { w: 1, h: 0.17, max: 0.34, long: true },
  side: { w: 0.62, h: 0.34, max: 0.34, one: true, up: true, long: true },
  ring: { w: 0.62, h: 0.15, max: 0.2, line: 60 },
  orbit: { w: 0.44, h: 0.12, max: 0.17, line: 88, needs: true },
  tilt: { w: 0.94, h: 0.22, max: 0.36, from: 0.52, to: 0.79 },
  tower: { w: 0.3, h: 0.66, max: 0.27, letters: 9, down: true },
  stairs: { w: 0.98, h: 0.3, max: 0.3, letters: 11, one: true, line: 70 },
  spread: { w: 0.9, h: 0.2, max: 0.2, letters: 10, one: true },
  echo: {
    w: 1,
    h: 0.085,
    max: 0.3,
    one: true,
    short: 13,
    from: 0.45,
    rows: 4.6,
  },
  marquee: { w: 9, h: 0.2, max: 0.44, one: true, short: 16, from: 0.57 },
  arch: { w: 0.86, h: 0.12, max: 0.24, one: true, short: 15 },
  quote: { w: 1, h: 0.4, max: 0.125, line: 160, needs: true, from: 0.5 },
};
// Templates: a placement, the shape of the light, and the box the light must
// stay in (x0, y0, x1, y1 in 0..1 of the screen) or the point it sits about
// (at), so words and light never meet. Over the words the light also dims a
// little (hush: x, y, radius).
const ALL = [0, 0, 1, 1],
  LOW = [[0.35, 0.8, 0.6]],
  HIGH = [[0.35, 0.2, 0.6]],
  SIDE = [
    [0.12, 0.7, 0.36],
    [0.3, 0.11, 0.4],
  ],
  TOP = [-0.05, -0.08, 1.05, 0.52],
  FOOT = [-0.05, 0.5, 1.05, 1.06];
export const TEMPLATES = {
  "low-flow": {
    layout: "low",
    kind: "flow",
    box: [-0.05, -0.08, 1.05, 0.56],
    hush: LOW,
  },
  "low-arc": {
    layout: "low",
    kind: "arc",
    box: [-0.1, -0.12, 1.1, 0.58],
    hush: LOW,
  },
  "low-spiral": {
    layout: "low",
    kind: "spiral",
    at: [0.5, 0.27],
    box: ALL,
    hush: LOW,
  },
  "high-wave": {
    layout: "high",
    kind: "wave",
    box: [-0.05, 0.38, 1.05, 1.02],
    hush: HIGH,
  },
  "high-flow": {
    layout: "high",
    kind: "flow",
    box: [-0.05, 0.4, 1.05, 1.1],
    hush: HIGH,
  },
  "high-limb": {
    layout: "high",
    kind: "limb",
    at: [0.5, 0.62],
    box: ALL,
    hush: HIGH,
  },
  "corner-flow": {
    layout: "corner",
    kind: "flow",
    box: [-0.12, -0.08, 0.9, 0.56],
    hush: [[0.65, 0.8, 0.6]],
  },
  "corner-knot": {
    layout: "corner",
    kind: "knot",
    at: [0.5, 0.29],
    box: ALL,
    hush: [[0.65, 0.8, 0.6]],
  },
  "center-crescent": {
    layout: "center",
    kind: "crescent",
    at: [0.5, 0.25],
    box: ALL,
    hush: [[0.5, 0.66, 0.6]],
  },
  "center-spiral": {
    layout: "center",
    kind: "spiral",
    at: [0.5, 0.25],
    box: ALL,
    hush: [[0.5, 0.66, 0.6]],
  },
  "split-wave": {
    layout: "split",
    kind: "wave",
    box: [-0.05, 0.2, 1.05, 0.72],
    hush: [
      [0.35, 0.14, 0.45],
      [0.65, 0.8, 0.45],
    ],
  },
  "split-knot": {
    layout: "split",
    kind: "knot",
    at: [0.5, 0.49],
    box: ALL,
    hush: [
      [0.35, 0.12, 0.4],
      [0.65, 0.82, 0.4],
    ],
  },
  "side-arc": {
    layout: "side",
    kind: "arc",
    box: [0.36, 0.16, 1.25, 1.08],
    hush: SIDE,
  },
  "side-flow": {
    layout: "side",
    kind: "flow",
    box: [0.38, 0.14, 1.05, 1.08],
    hush: SIDE,
  },
  "side-beam": {
    layout: "side",
    kind: "beam",
    box: [0.4, 0.17, 1.05, 1.02],
    hush: SIDE,
  },
  ring: {
    layout: "ring",
    kind: "ring",
    at: [0.5, 0.32],
    box: ALL,
    hush: [[0.5, 0.32, 0.26]],
  },
  "orbit-ring": {
    layout: "orbit",
    kind: "ring",
    at: [0.5, 0.4],
    box: ALL,
    hush: [[0.5, 0.4, 0.28]],
  },
  "tilt-arc": {
    layout: "tilt",
    kind: "arc",
    box: [-0.1, -0.12, 1.1, 0.5],
    hush: [[0.45, 0.74, 0.6]],
  },
  "tilt-flow": {
    layout: "tilt",
    kind: "flow",
    box: [0, -0.1, 1.1, 0.48],
    hush: [[0.45, 0.74, 0.6]],
  },
  "tower-beam": {
    layout: "tower",
    kind: "beam",
    box: [0.3, -0.06, 0.98, 0.76],
    hush: [
      [0.14, 0.3, 0.36],
      [0.14, 0.62, 0.36],
    ],
  },
  "tower-flow": {
    layout: "tower",
    kind: "flow",
    box: [0.42, -0.06, 1.08, 0.74],
    hush: [
      [0.14, 0.3, 0.36],
      [0.14, 0.62, 0.36],
      [0.7, 0.86, 0.3],
    ],
  },
  "stairs-wave": {
    layout: "stairs",
    kind: "wave",
    box: [-0.05, 0.42, 1.05, 1],
    hush: [[0.4, 0.24, 0.6]],
  },
  "stairs-flow": {
    layout: "stairs",
    kind: "flow",
    box: FOOT,
    hush: [[0.5, 0.24, 0.6]],
  },
  "spread-limb": {
    layout: "spread",
    kind: "limb",
    at: [0.5, 0.56],
    box: ALL,
    hush: [[0.5, 0.3, 0.5]],
  },
  "spread-knot": {
    layout: "spread",
    kind: "knot",
    at: [0.5, 0.68],
    box: ALL,
    hush: [[0.5, 0.3, 0.5]],
  },
  "echo-flow": {
    layout: "echo",
    kind: "flow",
    box: [-0.05, -0.1, 1.05, 0.42],
    hush: [[0.45, 0.68, 0.6]],
  },
  "echo-crescent": {
    layout: "echo",
    kind: "crescent",
    at: [0.5, 0.23],
    box: ALL,
    hush: [[0.45, 0.68, 0.6]],
  },
  "marquee-flow": {
    layout: "marquee",
    kind: "flow",
    box: TOP,
    hush: [
      [0.2, 0.7, 0.5],
      [0.8, 0.7, 0.5],
    ],
  },
  "marquee-arc": {
    layout: "marquee",
    kind: "arc",
    box: [-0.1, -0.12, 1.1, 0.54],
    hush: [
      [0.2, 0.7, 0.5],
      [0.8, 0.7, 0.5],
    ],
  },
  "arch-limb": {
    layout: "arch",
    kind: "limb",
    at: [0.5, 0.36],
    box: ALL,
    hush: [[0.5, 0.7, 0.5]],
  },
  "quote-flow": {
    layout: "quote",
    kind: "flow",
    box: [-0.05, -0.1, 1.05, 0.48],
    hush: [[0.4, 0.7, 0.66]],
  },
  "quote-crescent": {
    layout: "quote",
    kind: "crescent",
    at: [0.62, 0.22],
    box: ALL,
    hush: [[0.4, 0.7, 0.66]],
  },
};
// How a name's letters arrive (style: .e-*).
export const ENTERS = [
  "focus",
  "rise",
  "drop",
  "track",
  "flip",
  "scatter",
  "grow",
];

const PICKS = Object.keys(TEMPLATES),
  FACES = Object.keys(TYPES),
  // Extra colours the light may borrow, and deep grounds to set it on.
  EXTRA = ["#7b4dff", "#ff4fd8", "#3de0ff", "#3d5bff", "#ff8a5b"].map(rgb),
  GROUNDS = ["#040a24", "#0b0626", "#031a22", "#12061c", "#020b1f"].map(rgb);

// Whether a placement can carry these words.
export function suits(layout, name, line) {
  const l = LAYOUTS[layout],
    n = graphemes(name).length,
    apart = APART.test(name);
  if (line.length > (l.line || (l.long ? 1e3 : 110))) return false;
  if (l.letters) return apart && !/\s/.test(name) && n <= l.letters && n > 2;
  if (l.short) return apart && n <= l.short;
  if (layout === "side") return n <= 18;
  if (l.needs && (!line || !APART.test(line))) return false;
  return true;
}

// The evening check-in keeps the foot of the screen (px) for its scale, so
// there the words and the light both have to end above it. The second list is
// for placements that need a screen tall enough.
const EVENING = [
  "high-wave high-flow high-limb stairs-wave ring orbit-ring spread-knot spread-limb arch-limb",
  "split-wave split-knot low-flow low-arc low-spiral corner-flow corner-knot center-crescent center-spiral",
].map((x) => x.split(" "));
export const evening = (H, foot) => {
  const names = EVENING.slice(0, H * 0.48 - foot > 150 ? 2 : 1).flat();
  return (p) => names.includes(p);
};

// One look per poster. Each draws a template, a face and an arrival that have
// not come up lately, and random colours around its own tone, so no two look
// alike. words: the [name, line] of each card, and tones: its colour, or null
// for one of the palette's. The run is `count` posters long, card(i) being
// the card on the i-th; only: which templates may be used.
export function looksFor(
  words,
  tones,
  colors,
  seed,
  { count = words.length, card = (i) => i, only = () => true } = {},
) {
  const r = rng(seed),
    pick = (xs) => xs[Math.floor(r() * xs.length)],
    pal = colors.map(rgb),
    out = [],
    // Picks from a list, keeping away from the last few picked.
    fresh = (keep) => {
      let past = [];
      return (xs, as = (x) => x) => {
        const free = xs.filter((x) => !past.includes(as(x))),
          x = pick(free.length ? free : xs);
        past = [as(x), ...past].slice(0, keep);
        return x;
      };
    },
    place = fresh(7),
    face = fresh(9),
    enter = fresh(3),
    // What each card can be set in is the same every round.
    fits = words.map(([name, line]) =>
      PICKS.filter((p) => only(p) && suits(TEMPLATES[p].layout, name, line)),
    );
  for (let i = 0; i < count; i++) {
    const k = card(i),
      tone = tones[k] || pick(pal),
      others = [...pal, ...EXTRA].filter((c) => c.join() !== tone.join()),
      template = TEMPLATES[place(fits[k], (p) => TEMPLATES[p].layout)],
      type = face(FACES.filter((f) => !TYPES[f].no?.includes(template.layout)));
    out.push({
      ...template,
      type,
      enter: enter(ENTERS),
      tone,
      stops: [pick(others), tone, pick(others)],
      ground: pick(GROUNDS),
      // The colours flow along the light at a random speed and direction.
      flow: (r() < 0.5 ? -1 : 1) * (0.03 + r() * 0.05),
      seed: Math.floor(r() * 1e6) + 1,
    });
  }
  return out;
}
