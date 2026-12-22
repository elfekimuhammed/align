// The light of the affirmation posters, drawn with WebGL.
//
// Each poster's light is a path (a ribbon, arc, wave, ring, spiral, ...). A
// frame takes the path as a few dozen points and works out, for every pixel,
// the light of that path blurred: a gaussian summed exactly along each piece
// (a line integral, by erf), so the pieces join without beads or seams, at
// three widths: a wide haze, a body and a bright core that slides from edge
// to edge as the ribbon turns.
//
// That is the costly part, so it is done once per poster, small, into a
// texture. Everything after it only reads textures: a second pass scales the
// light up with a smooth B-spline filter and adds vignette, grain and dither,
// and a move between posters bends and blends two such textures. The poster
// being left is not worked out again while it leaves, so a move costs hardly
// more than a poster at rest. Only the pour (the path itself flowing into the
// next one) and the bloom (the light swelling) redraw it.
//
// Each move is its own small program (MOVES), built in the background after
// the first poster is up, and joins the draw once it is ready.
//
// Nothing here touches the page, so it runs in a worker (Stage.js).

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const inOut = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const fract = (x) => x - Math.floor(x);

// A small seeded random, so one opening keeps the same shapes throughout.
export const rng = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
export const rgb = (hex) => {
  const h = hex.replace("#", ""),
    v = parseInt(h.length === 3 ? [...h].map((c) => c + c).join("") : h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
// sRGB 0..255 to linear light 0..1: light adds up in linear terms.
const lin = (c) => c.map((v) => Math.pow(v / 255, 2.2));

// The light's path over time: given a seeded random, returns a function of
// time (s) and the screen's shape (height / width) that writes points in 0..1
// of the light's box into out (x, y pairs) and returns how many. Each part of
// the path sways on its own slow rhythm, so the light never repeats.
const DENSE = 97;
function shapeOf(kind, r, at) {
  const sway = () => ({
    a: 0.02 + r() * 0.04,
    w: 0.15 + r() * 0.25,
    p: r() * 6,
  });
  const wob = (s, t) => s.a * Math.sin(t * s.w + s.p);
  // Round shapes sit about a point of the screen (at) and are smaller on a
  // wide one, so they stay round and whole anywhere.
  const [ax, ay] = at || [0.5, 0.32],
    fit = (aspect) => Math.min(1, aspect / 1.6);
  if (kind === "ring") {
    const cy = ay,
      rad = 0.37 + r() * 0.05,
      s1 = sway();
    return (t, aspect, out) => {
      // Round on any screen, and smaller on a wide one.
      const rr = (rad + wob(s1, t) * 0.25) * fit(aspect);
      for (let i = 0; i < DENSE; i++) {
        const a = (i / (DENSE - 1)) * TAU - Math.PI / 2;
        out[i * 2] = 0.5 + Math.cos(a) * rr;
        out[i * 2 + 1] = cy + (Math.sin(a) * rr) / aspect;
      }
      return DENSE;
    };
  }
  if (kind === "arc") {
    const left = r() < 0.5,
      cx = left ? -0.1 - r() * 0.2 : 1.1 + r() * 0.2,
      cy = 0.45 + r() * 0.2,
      rad = 0.85 + r() * 0.3,
      s1 = sway(),
      s2 = sway(),
      s3 = sway(),
      a0 = left ? -1.3 : Math.PI - 1.1,
      a1 = left ? 1.1 : Math.PI + 1.3;
    return (t, aspect, out) => {
      const x0 = cx + wob(s1, t) * 2,
        y0 = cy + wob(s2, t),
        rr = rad + wob(s3, t) * 2;
      for (let i = 0; i <= 80; i++) {
        const a = a0 + ((a1 - a0) * i) / 80;
        out[i * 2] = x0 + Math.cos(a) * rr;
        out[i * 2 + 1] = y0 + (Math.sin(a) * rr * 390) / 844;
      }
      return 81;
    };
  }
  if (kind === "wave") {
    const y = 0.42 + r() * 0.25,
      amp = 0.07 + r() * 0.06,
      f = 0.9 + r() * 1.1,
      ph = r() * 6,
      dir = r() < 0.5 ? -1 : 1,
      s1 = sway();
    return (t, aspect, out) => {
      const y0 = y + wob(s1, t),
        a = amp + wob(s1, t * 0.7) * 0.6;
      for (let i = 0; i <= 80; i++) {
        const x = -0.15 + (1.3 * i) / 80;
        out[i * 2] = x;
        out[i * 2 + 1] = y0 + Math.sin(x * f * TAU + ph + dir * t * 0.35) * a;
      }
      return 81;
    };
  }
  // Most of a circle, slowly turning, its ends fading out.
  if (kind === "crescent") {
    const rad = 0.29 + r() * 0.05,
      open = 3.6 + r() * 0.9,
      a0 = r() * TAU,
      dir = r() < 0.5 ? -0.07 : 0.07,
      s1 = sway();
    return (t, aspect, out) => {
      const rr = (rad + wob(s1, t) * 0.4) * fit(aspect);
      for (let i = 0; i <= 80; i++) {
        const a = a0 + dir * t + (open * i) / 80;
        out[i * 2] = ax + Math.cos(a) * rr;
        out[i * 2 + 1] = ay + (Math.sin(a) * rr) / aspect;
      }
      return 81;
    };
  }
  // A spiral winding out from its middle.
  if (kind === "spiral") {
    const turns = 1.9 + r() * 0.5,
      a0 = r() * TAU,
      dir = r() < 0.5 ? -1 : 1,
      s1 = sway();
    return (t, aspect, out) => {
      const big = (0.44 + wob(s1, t) * 0.5) * fit(aspect);
      for (let i = 0; i < DENSE; i++) {
        const u = i / (DENSE - 1),
          a = a0 + dir * (u * turns * TAU + t * 0.09),
          rr = big * (0.09 + 0.91 * Math.pow(u, 0.85));
        out[i * 2] = ax + Math.cos(a) * rr;
        out[i * 2 + 1] = ay + (Math.sin(a) * rr) / aspect;
      }
      return DENSE;
    };
  }
  // A loop crossing itself, an endless eight, leaning one way and the other.
  if (kind === "knot") {
    const wide = 0.36 + r() * 0.05,
      tall = 0.12 + r() * 0.05,
      tilt = (r() - 0.5) * 0.5,
      s1 = sway(),
      s2 = sway();
    return (t, aspect, out) => {
      const k = fit(aspect),
        th = tilt + wob(s1, t) * 4,
        cs = Math.cos(th),
        sn = Math.sin(th),
        h = (tall + wob(s2, t)) * k;
      for (let i = 0; i < DENSE; i++) {
        const a = (i / (DENSE - 1)) * TAU,
          x = Math.cos(a) * wide * k,
          y = Math.sin(a * 2) * h;
        out[i * 2] = ax + x * cs - y * sn;
        out[i * 2 + 1] = ay + (x * sn + y * cs) / aspect;
      }
      return DENSE;
    };
  }
  // The rim of a world: the top of a great circle rising across the screen.
  if (kind === "limb") {
    const rad = 1.05 + r() * 0.12,
      s1 = sway();
    return (t, aspect, out) => {
      const top = ay + wob(s1, t) * 0.2;
      for (let i = 0; i <= 80; i++) {
        const a = -Math.PI / 2 + ((i / 80) * 2 - 1) * 0.72;
        out[i * 2] = ax + Math.cos(a) * rad;
        out[i * 2 + 1] = top + ((Math.sin(a) + 1) * rad) / aspect;
      }
      return 81;
    };
  }
  // A pillar of light, bending a little like a reed.
  if (kind === "beam") {
    const f = 0.35 + r() * 0.35,
      ph = r() * 6,
      amp = 0.09 + r() * 0.09,
      s1 = sway();
    return (t, aspect, out) => {
      for (let i = 0; i <= 80; i++) {
        const u = i / 80;
        out[i * 2] =
          0.52 + wob(s1, t) + Math.sin(u * f * TAU + ph + t * 0.17) * amp;
        out[i * 2 + 1] = -0.04 + 1.08 * u;
      }
      return 81;
    };
  }
  // A flowing ribbon: a smooth (Catmull-Rom) curve through a few swaying
  // points.
  const n = 5,
    flip = r() < 0.5,
    ctrl = [],
    c = new Float32Array(n * 2);
  for (let i = 0; i < n; i++)
    ctrl.push({
      x: i % 2 ? 0.62 + r() * 0.35 : 0.05 + r() * 0.35,
      y: -0.08 + (1.16 * i) / (n - 1) + (r() - 0.5) * 0.06,
      sx: sway(),
      sy: sway(),
    });
  return (t, aspect, out) => {
    ctrl.forEach((k, i) => {
      const x = k.x + wob(k.sx, t) * 2.2;
      // It winds down a tall screen, and across a wide one.
      const wide = aspect < 1 ? 1 : 0;
      c[i * 2 + wide] = flip ? 1 - x : x;
      c[i * 2 + 1 - wide] = k.y + wob(k.sy, t);
    });
    let m = 0;
    for (let i = 0; i < n - 1; i++) {
      const i0 = Math.max(0, i - 1) * 2,
        i1 = i * 2,
        i2 = (i + 1) * 2,
        i3 = Math.min(n - 1, i + 2) * 2;
      for (let k = 0; k < 20; k++, m++) {
        const u = k / 20,
          u2 = u * u,
          u3 = u2 * u;
        for (let j = 0; j < 2; j++)
          out[m * 2 + j] =
            0.5 *
            (2 * c[i1 + j] +
              (-c[i0 + j] + c[i2 + j]) * u +
              (2 * c[i0 + j] - 5 * c[i1 + j] + 4 * c[i2 + j] - c[i3 + j]) * u2 +
              (-c[i0 + j] + 3 * c[i1 + j] - 3 * c[i2 + j] + c[i3 + j]) * u3);
      }
    }
    out[m * 2] = c[(n - 1) * 2];
    out[m * 2 + 1] = c[(n - 1) * 2 + 1];
    return m + 1;
  };
}

// Widths of the haze, body and core (in screen widths), and how strong each
// is.
const RIBBON = { s: [0.19, 0.06, 0.016], w: [0.16, 0.5, 1.05, 1] };
const RING = { s: [0.12, 0.03, 0.0105], w: [0.18, 0.5, 1.15, 1] };
const FINE = { s: [0.14, 0.036, 0.0115], w: [0.16, 0.5, 1.1, 1] };
const WIDTHS = { ring: RING, crescent: FINE, spiral: FINE, knot: FINE };

// Points along a path as the shader takes them, every HAZEth one of which
// carries the haze.
const N = 41,
  HAZE = 5,
  HN = (N - 1) / HAZE + 1;

// The light of one poster at a moment: per point its place, width, the core's
// drift, colour and strength, then the ground's two colours and up to four
// dim zones over the words.
const slotState = () => ({
  p: new Float32Array(N * 4),
  c: new Float32Array(N * 4),
  d: new Float32Array(HN),
  s: new Float32Array(4),
  w: new Float32Array(4),
  ga: new Float32Array(3),
  gb: new Float32Array(3),
  h: new Float32Array(16),
});

// Points spaced evenly along a path: src holds m points in 0..1 of the box;
// out gets N points in screen widths.
const acc = new Float32Array(DENSE);
function resample(src, m, box, aspect, out) {
  const bx = box[2] - box[0],
    by = (box[3] - box[1]) * aspect,
    oy = box[1] * aspect;
  for (let i = 0; i < m; i++) {
    src[i * 2] = box[0] + src[i * 2] * bx;
    src[i * 2 + 1] = oy + src[i * 2 + 1] * by;
  }
  acc[0] = 0;
  for (let i = 1; i < m; i++)
    acc[i] =
      acc[i - 1] +
      Math.hypot(src[i * 2] - src[i * 2 - 2], src[i * 2 + 1] - src[i * 2 - 1]);
  let j = 1;
  for (let k = 0; k < N; k++) {
    const want = (acc[m - 1] * k) / (N - 1);
    while (j < m - 1 && acc[j] < want) j++;
    const u = clamp((want - acc[j - 1]) / (acc[j] - acc[j - 1] || 1));
    out[k * 2] = src[j * 2 - 2] + (src[j * 2] - src[j * 2 - 2]) * u;
    out[k * 2 + 1] = src[j * 2 - 1] + (src[j * 2 + 1] - src[j * 2 - 1]) * u;
  }
}

// Rounds off bends tighter than the light is wide, which would pile it up at
// the corner: each point leans toward its neighbours, a few times over.
function relax(out) {
  for (let n = 0; n < 5; n++) {
    let px = out[0],
      py = out[1];
    for (let k = 1; k < N - 1; k++) {
      const x = out[k * 2],
        y = out[k * 2 + 1];
      out[k * 2] = (px + 2 * x + out[k * 2 + 2]) / 4;
      out[k * 2 + 1] = (py + 2 * y + out[k * 2 + 3]) / 4;
      px = x;
      py = y;
    }
  }
}

// One poster's light as a function of time: fills a slot's state.
const dense = new Float32Array(DENSE * 2),
  xy = new Float32Array(N * 2),
  col = [0, 0, 0];
function lightOf(look) {
  const r = rng(look.seed),
    shape = shapeOf(look.kind, r, look.at),
    ring = look.kind === "ring",
    closed = ring || look.kind === "knot",
    box = look.box,
    pass = WIDTHS[look.kind] || RIBBON,
    cyc = [...look.stops, look.stops[0]].map(lin),
    ga = lin(mix(look.ground, look.stops[1], 0.06)),
    gb = lin(mix(look.ground, look.stops[0], 0.24)),
    // The ribbon turns along its length, slowly rolling; a soft swell runs
    // along it.
    turns = closed ? 2 : 0.4 + r() * 0.35,
    roll = (r() < 0.5 ? -1 : 1) * (0.025 + r() * 0.02),
    ph = r() * TAU,
    ph2 = r() * TAU,
    swells = closed ? 3 : 1 + r() * 0.6,
    hush = look.hush.map(([x, y, rad]) => [x, y, rad, 0.6]);
  return (time, aspect, out) => {
    resample(dense, shape(time, aspect, dense), box, aspect, xy);
    if (look.kind === "flow") relax(xy);
    const breathe = 1 + 0.05 * Math.sin(time * 0.45 + ph);
    for (let k = 0; k < N; k++) {
      const t = k / (N - 1),
        a = k > 0 ? k - 1 : closed ? N - 2 : 0,
        b = k < N - 1 ? k + 1 : closed ? 1 : N - 1,
        tx = xy[b * 2] - xy[a * 2],
        ty = xy[b * 2 + 1] - xy[a * 2 + 1],
        tl = Math.hypot(tx, ty) || 1,
        hump = closed ? 1 : Math.sin(Math.PI * t),
        th = TAU * (turns * t + roll * time) + ph,
        face = Math.abs(Math.cos(th)),
        width =
          (closed ? 1 : 0.38 + 0.62 * Math.pow(hump, 0.7)) * (0.7 + 0.3 * face),
        lift =
          0.008 *
          Math.sin(TAU * swells * t - 0.55 * time + ph2) *
          (closed ? 0 : hump),
        ends = closed ? 1 : smooth(0, 0.14, t) * smooth(1, 0.86, t),
        u = fract((closed ? t : t * 0.8) + time * look.flow),
        q = Math.min(cyc.length - 1.0001, u * (cyc.length - 1)),
        i = Math.floor(q);
      for (let j = 0; j < 3; j++)
        col[j] = cyc[i][j] + (cyc[i + 1][j] - cyc[i][j]) * (q - i);
      out.p[k * 4] = xy[k * 2] - (ty / tl) * lift;
      out.p[k * 4 + 1] = xy[k * 2 + 1] + (tx / tl) * lift;
      out.p[k * 4 + 2] = width;
      // Edge-on, the ribbon is narrower and brighter, its core in the middle.
      out.p[k * 4 + 3] =
        pass.s[1] * width * (ring ? 0.35 : 0.75) * Math.sin(th);
      out.c.set(col, k * 4);
      out.c[k * 4 + 3] =
        ends *
        (closed ? 1 : 0.5 + 0.5 * hump) *
        (1 + 0.3 * (1 - face)) *
        breathe;
    }
    out.s.set(pass.s);
    out.w.set(pass.w);
    out.ga.set(ga);
    out.gb.set(gb);
    out.h.fill(0);
    hush.forEach((z, i) => {
      out.h.set(z, i * 4);
      out.h[i * 4 + 1] *= aspect;
    });
  };
}
// The core runs beside the path, first to one side and then the other. Its
// points are moved whole, square to the path, so it has no seams at a bend.
const core = new Float32Array(N * 2);
function cores(p) {
  const e = (N - 1) * 4,
    loop = Math.hypot(p[0] - p[e], p[1] - p[e + 1]) < 1e-3;
  for (let k = 0; k < N; k++) {
    const a = (k > 0 ? k - 1 : loop ? N - 2 : 0) * 4,
      b = (k < N - 1 ? k + 1 : loop ? 1 : N - 1) * 4,
      tx = p[b] - p[a],
      ty = p[b + 1] - p[a + 1],
      by = p[k * 4 + 3] / (Math.hypot(tx, ty) || 1);
    core[k * 2] = p[k * 4] + ty * by;
    core[k * 2 + 1] = p[k * 4 + 1] - tx * by;
  }
}
// How much of the path each haze point stands for.
function spans(st) {
  for (let i = 0; i < HN; i++) {
    let d = 0;
    for (const j of [i - 1, i + 1])
      if (j >= 0 && j < HN)
        d +=
          0.5 *
          Math.hypot(
            st.p[i * HAZE * 4] - st.p[j * HAZE * 4],
            st.p[i * HAZE * 4 + 1] - st.p[j * HAZE * 4 + 1],
          );
    st.d[i] = d * 0.3989;
  }
}

// ---------- shaders ----------

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;
const HASH = `
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}`;

// One poster's light: the haze as a row of soft points, the body and the core
// as lines.
const LIGHT = (precision) => `
precision ${precision} float;
#define N ${N}
varying vec2 v_uv;
uniform float u_aspect;
uniform float u_seed;
uniform vec4 u_p[N];
uniform vec4 u_c[N];
uniform vec2 u_q[N];
uniform float u_d[${HN}];
uniform vec4 u_s;
uniform vec4 u_w;
uniform vec3 u_ga;
uniform vec3 u_gb;
uniform vec4 u_h[4];
${HASH}
// erf, to within 5e-4 (Abramowitz and Stegun 7.1.27).
float erf(float x) {
  float a = abs(x);
  float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108)));
  t *= t;
  return sign(x) * (1.0 - 1.0 / (t * t));
}
// The light of one straight piece of the path at P: a gaussian of width sig
// summed along it from a to b. Width and colour blend along the piece.
vec3 seg(vec2 P, vec2 a, vec2 b, float wa, float wb, vec4 ca, vec4 cb) {
  vec2 ab = b - a;
  float L = max(length(ab), 1e-5);
  vec2 u = ab / L;
  vec2 ap = P - a;
  float s = dot(ap, u);
  float f = clamp(s / L, 0.0, 1.0);
  float w = mix(wa, wb, f);
  float d = ap.x * u.y - ap.y * u.x;
  if (abs(d) > 4.0 * w || s < -4.0 * w || s > L + 4.0 * w) return vec3(0.0);
  float k = 0.70710678 / w;
  vec4 c = mix(ca, cb, f);
  return c.rgb * (c.a * 0.5 * exp(-0.5 * d * d / (w * w)) * (erf((L - s) * k) + erf(s * k)));
}
// Film: bright light runs to white.
vec3 film(vec3 x) {
  float hot = max(max(x.r, x.g), x.b);
  x += vec3(0.14) * max(hot - 0.55, 0.0);
  x = 1.0 - exp(-x * 1.1);
  return pow(x, vec3(0.4545));
}
void main() {
  vec2 P = vec2(v_uv.x, (1.0 - v_uv.y) * u_aspect);
  vec3 g = vec3(0.0), b = vec3(0.0), c = vec3(0.0);
  for (int i = 0; i < ${HN}; i++) {
    vec4 a = u_p[i * ${HAZE}], q = u_c[i * ${HAZE}];
    vec2 d = P - a.xy;
    float w = u_s.x * a.z;
    g += q.rgb * (q.a * u_d[i] / w * exp(-0.5 * dot(d, d) / (w * w)));
  }
  for (int i = 0; i < N - 1; i += 2)
    b += seg(P, u_p[i].xy, u_p[i + 2].xy, u_s.y * u_p[i].z, u_s.y * u_p[i + 2].z, u_c[i], u_c[i + 2]);
  for (int i = 0; i < N - 1; i++)
    c += seg(P, u_q[i], u_q[i + 1], u_s.z * u_p[i].z, u_s.z * u_p[i + 1].z, u_c[i], u_c[i + 1]);
  vec2 gd = vec2(0.3, u_aspect);
  vec3 col = mix(u_ga, u_gb, clamp(dot(P, gd) / dot(gd, gd), 0.0, 1.0));
  col += (g * u_w.x + b * u_w.y + c * u_w.z) * u_w.w;
  for (int k = 0; k < 4; k++) {
    vec2 q = P - u_h[k].xy;
    float r = max(u_h[k].z, 0.01);
    col *= 1.0 - u_h[k].w * exp(-dot(q, q) / (0.45 * r * r));
  }
  gl_FragColor = vec4(film(col) + (hash(gl_FragCoord.xy + u_seed) - 0.5) / 255.0, 1.0);
}`;

// The screen: scene() gives the light at a point (P, in screen widths, y
// down) from one or two posters' textures; then vignette, grain and dither.
// Also writes a plain copy, to freeze a move that is interrupted (u_final 0).
// The finger bends the light: it leans toward the touch and follows a drag.
const SCREEN = (precision, scene) => `
precision ${precision} float;
varying vec2 v_uv;
uniform sampler2D u_a;
uniform sampler2D u_b;
uniform vec2 u_size;
uniform float u_aspect;
uniform float u_time;
uniform float u_p;
uniform vec2 u_tap;
uniform vec2 u_dir;
uniform float u_reach;
uniform float u_sign;
uniform float u_rnd;
uniform vec3 u_tone;
uniform vec4 u_mid;
uniform vec4 u_touch;
uniform vec2 u_drag;
uniform float u_final;
uniform float u_seed;
uniform float u_gs;
uniform float u_fade;
#define PI 3.14159265
${HASH}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  return 0.65 * noise(p) + 0.35 * noise(p * 2.03 + 7.1);
}
float inOut(float t) {
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(2.0 - 2.0 * t, 3.0) * 0.5;
}
float hump(float t) { return sin(PI * clamp(t, 0.0, 1.0)); }
vec2 turn(vec2 v, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}
vec4 cubic(float v) {
  vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
  vec4 s = n * n * n;
  float x = s.x, y = s.y - 4.0 * s.x, z = s.z - 4.0 * s.y + 6.0 * s.x;
  return vec4(x, y, z, 6.0 - x - y - z) / 6.0;
}
// A cubic B-spline from four bilinear taps: smooth, with no ringing.
vec3 spline(sampler2D t, vec2 uv) {
  vec2 st = uv * u_size - 0.5;
  vec2 f = fract(st);
  st -= f;
  vec4 xc = cubic(f.x), yc = cubic(f.y);
  vec4 c = st.xxyy + vec2(-0.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 o = (c + vec4(xc.yw, yc.yw) / s) / u_size.xxyy;
  float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
  return mix(mix(texture2D(t, o.yw).rgb, texture2D(t, o.xw).rgb, sx),
             mix(texture2D(t, o.yz).rgb, texture2D(t, o.xz).rgb, sx), sy);
}
// Beyond its edges the light mirrors, so a bent picture has no seams.
vec2 at(vec2 P) {
  vec2 uv = vec2(P.x, 1.0 - P.y / u_aspect);
  return 1.0 - abs(mod(uv, 2.0) - 1.0);
}
vec3 A(vec2 P) { return spline(u_a, at(P)); }
vec3 B(vec2 P) { return spline(u_b, at(P)); }
// The same, quicker and a little rougher, for many samples at once.
vec3 A1(vec2 P) { return texture2D(u_a, at(P)).rgb; }
vec3 B1(vec2 P) { return texture2D(u_b, at(P)).rgb; }
// Light mixes in linear terms (near enough).
vec3 blend(vec3 a, vec3 b, float m) { return sqrt(mix(a * a, b * b, m)); }
// The picture vignetted by k: soft on every side, so shrunk it is a glow and
// not a small screen.
float within(vec2 P, float k) {
  vec2 uv = vec2(P.x, P.y / u_aspect);
  vec2 e = smoothstep(0.0, 0.42, uv) * smoothstep(0.0, 0.42, 1.0 - uv);
  return mix(1.0, e.x * e.y, k);
}
vec2 stir(vec2 q, float k) {
  return q + (vec2(noise(q * 2.1 + vec2(0.0, u_time * 0.15)),
                   noise(q * 2.1 + vec2(5.2, 1.3 - u_time * 0.15))) - 0.5) * k;
}
${scene}
void main() {
  vec2 P = vec2(v_uv.x, (1.0 - v_uv.y) * u_aspect);
  float near = 0.0;
  if (u_touch.z > 0.001) {
    vec2 d = P - u_touch.xy;
    near = u_touch.z * exp(-dot(d, d) / 0.045);
    P += d * near * 0.42 - u_drag * near;
  }
  vec3 c = scene(P);
  if (u_final < 0.5) {
    gl_FragColor = vec4(c, 1.0);
    return;
  }
  c += (u_tone * 0.10 + c * 0.22) * near;
  vec2 q = (v_uv - 0.5) * 2.0;
  c *= 1.0 - 0.34 * smoothstep(0.5, 1.5, length(q));
  vec2 cell = floor(gl_FragCoord.xy / u_gs);
  float g = hash(cell + u_seed) + hash(cell + u_seed + 41.7) - 1.0;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c += g * 0.05 * (0.3 + 0.7 * smoothstep(0.0, 0.45, l)) * (1.0 - 0.5 * l);
  c += (hash(gl_FragCoord.xy + u_seed + 7.0) - 0.5) / 255.0;
  gl_FragColor = vec4(c * u_fade, 1.0);
}`;
const REST = `vec3 scene(vec2 P) { return A(P); }`;

// ---------- moves ----------

// How one poster gives way to the next: how long it takes (ms), how likely it
// is, and what the screen shows at P when it is u_p of the way there. At 0 it
// must show exactly A(P) and at 1 exactly B(P). The pour and the bloom are
// the light's own moves: their paths and widths change too (see render).
export const MOVES = {
  // The path itself flows into its new shape.
  pour: { ms: 1500, w: 2.5 },
  // The light swells into a wash and the next one condenses out of it.
  bloom: {
    ms: 1300,
    w: 1.2,
    scene: `
  float m = smoothstep(0.25, 0.75, u_p);
  return blend(A(P), B(P), m) * (1.0 + 0.1 * hump(u_p));`,
  },
  // Ink from the tap: a clean circle, wavering, that bends light at its rim.
  ink: {
    ms: 1250,
    w: 1.2,
    scene: `
  vec2 rel = P - u_tap;
  float r = length(rel);
  float fr = inOut(u_p) * (u_reach + 0.32) - 0.06 - r - (fbm(P * 2.6 + u_time * 0.25) - 0.5) * 0.05;
  float rim = exp(-fr * fr / 0.0014) * sqrt(hump(u_p));
  vec2 n = rel / max(r, 1e-4) * rim * 0.04;
  return blend(A(P + n), B(P - n), smoothstep(-0.05, 0.05, fr)) + u_tone * rim * 0.5;`,
  },
  // Everything is carried off along a current; the next rides in behind.
  current: {
    ms: 1400,
    w: 1.2,
    scene: `
  float h = hump(u_p) * 0.22;
  float along = dot(P - vec2(0.5, u_aspect * 0.5), u_dir) + u_reach * 0.5;
  float fr = -0.52 + inOut(u_p) * (u_reach + 1.04) - along - (fbm(P * 2.6) - 0.5) * 0.12 * hump(u_p);
  return blend(A(stir(P - u_dir * 0.55 * u_p * u_p * u_p, h)),
               B(stir(P + u_dir * 0.55 * pow(1.0 - u_p, 3.0), h)),
               smoothstep(-0.45, 0.45, fr));`,
  },
  // The light is drawn out into long silk curtains, and gathers again.
  curtain: {
    ms: 1450,
    w: 1,
    scene: `
  float t = u_p + (noise(vec2(P.x * 4.0, u_rnd * 90.0)) - 0.5) * 0.3 * hump(u_p);
  float ka = 1.0 - 0.96 * smoothstep(0.0, 0.55, t);
  float kb = 1.0 - 0.96 * (1.0 - smoothstep(0.45, 1.0, t));
  float x = P.x + sin(P.y * 2.2 + u_rnd * 6.0 + u_p * 4.0) * 0.05 * hump(u_p);
  vec3 a = A(vec2(x, u_mid.y + (P.y - u_mid.y) * ka));
  vec3 b = B(vec2(x, u_mid.w + (P.y - u_mid.w) * kb));
  return blend(a, b, smoothstep(0.34, 0.66, t));`,
  },
  // Ribs of fluted glass pass across, each gathering its own slice of light.
  glass: {
    ms: 1500,
    w: 1,
    scene: `
  float w = 0.105;
  float id = floor(P.x / w), f = P.x / w - id - 0.5;
  float mid = (id + 0.5) * w;
  float t = clamp(u_p * 1.55 - abs(mid - u_tap.x) * 0.55, 0.0, 1.0);
  float k = hump(t);
  vec2 q = vec2(mid + f * w * (1.0 + 4.5 * k), P.y + f * f * k * 0.12);
  vec3 c = blend(A(q), B(q), smoothstep(0.3, 0.7, t));
  float e = abs(f) * 2.0;
  return c * (1.0 - 0.42 * k * e * e * e * e) + u_tone * 0.09 * k * exp(-pow((f + 0.27) * 9.0, 2.0));`,
  },
  // The light winds up around the tap and unwinds as the next one.
  vortex: {
    ms: 1450,
    w: 1,
    scene: `
  vec2 rel = P - u_tap;
  float r = length(rel), fall = 5.5 * u_sign * exp(-r * 1.5);
  vec2 qa = u_tap + turn(rel, fall * u_p * u_p) * (1.0 + 0.5 * u_p * u_p);
  float v = 1.0 - u_p;
  vec2 qb = u_tap + turn(rel, -fall * v * v) * (1.0 + 0.5 * v * v);
  float fr = inOut(u_p) * (u_reach + 0.8) - 0.4 - r;
  return blend(A(qa), B(qb), smoothstep(-0.38, 0.38, fr));`,
  },
  // A drop falls in water where you tapped.
  ripple: {
    ms: 1500,
    w: 1,
    scene: `
  vec2 rel = P - u_tap;
  float r = length(rel);
  float fr = (1.0 - pow(1.0 - u_p, 1.7)) * (u_reach + 0.5) - r;
  float amp = (1.0 - u_p) * smoothstep(0.0, 0.06, u_p) * smoothstep(-0.02, 0.05, fr);
  float wave = sin(fr * 30.0) * exp(-max(fr, 0.0) * 2.4) * amp;
  vec2 q = P + rel / max(r, 1e-4) * wave * 0.085;
  return blend(A(q), B(q), smoothstep(0.02, 0.4, fr)) * (1.0 + wave * 0.45);`,
  },
  // Red, green and blue part ways and meet again as the next poster.
  prism: {
    ms: 1350,
    w: 1,
    scene: `
  vec3 c;
  for (int i = 0; i < 3; i++) {
    float t = clamp(u_p * 1.4 - float(i) * 0.2, 0.0, 1.0), v = 1.0 - t;
    vec2 d = turn(u_dir, (float(i) - 1.0) * 1.1 * u_sign) * 0.75;
    vec3 m = blend(A(P - d * t * t), B(P + d * v * v), smoothstep(0.25, 0.75, t));
    if (i == 0) c.r = m.r;
    else if (i == 1) c.g = m.g;
    else c.b = m.b;
  }
  return c;`,
  },
  // The old light burns away from the tap, its edge glowing.
  embers: {
    ms: 1500,
    w: 1,
    scene: `
  float v = noise(P * 3.4 + u_rnd * 40.0) * 0.3 + noise(P * 8.0 + u_rnd * 40.0) * 0.1 + length(P - u_tap) / u_reach * 0.75;
  float fr = u_p * 1.4 - 0.12 - v;
  float edge = pow(hump(u_p), 0.6);
  float rim = exp(-fr * fr / 0.0005) * edge;
  float heat = exp(-max(-fr, 0.0) * 8.0) * edge;
  vec3 a = A(P + vec2(0.0, 0.07) * heat) * (1.0 + 0.7 * heat);
  return blend(a, B(P), smoothstep(-0.02, 0.05, fr)) + (u_tone * 0.6 + 0.2) * rim * 0.6;`,
  },
  // The old light runs down the glass like wet paint.
  melt: {
    ms: 1550,
    w: 1,
    scene: `
  float n = noise(vec2(P.x * 3.2 + u_rnd * 50.0, 1.0)) * 0.62 + noise(vec2(P.x * 7.5, u_rnd * 50.0)) * 0.16;
  float t = clamp((u_p * 1.8 - n) / 0.95, 0.0, 1.0);
  float drop = t * t * (3.0 - 2.0 * t) * (u_aspect + 0.3) - 0.15;
  float d = P.y - drop;
  float rim = exp(-d * d / 0.003) * hump(t);
  vec3 a = A(vec2(P.x, P.y - max(drop, 0.0) * 0.5 * step(0.0001, t)));
  vec3 b = B(vec2(P.x, P.y + (1.0 - t) * (1.0 - t) * 0.3));
  return blend(a, b, smoothstep(0.1, -0.1, d)) + u_tone * rim * 0.2;`,
  },
  // Falling through the light into the next.
  dive: {
    ms: 1250,
    w: 1,
    scene: `
  vec2 rel = P - u_tap;
  float v = 1.0 - u_p, k = hump(u_p) * 0.05, j = hash(gl_FragCoord.xy + u_seed);
  float za = 1.0 - 0.8 * u_p * u_p, zb = 1.0 + 0.9 * v * v;
  if (k < 0.0005) return u_p < 0.5 ? A(P) : B(P);
  vec3 a = vec3(0.0), b = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float s = 1.0 - k * (float(i) + j);
    a += A1(u_tap + rel * za * s);
    b += B1(u_tap + rel * zb * s);
  }
  vec3 blur = blend(a / 6.0, b / 6.0, smoothstep(0.3, 0.7, u_p));
  if (k > 0.012) return blur;
  vec3 clear = u_p < 0.5 ? A(u_tap + rel * za) : B(u_tap + rel * zb);
  return mix(clear, blur, k / 0.012);`,
  },
  // The light folds into a flower of mirrors, turns, and opens again.
  mirror: {
    ms: 1700,
    w: 0.8,
    scene: `
  vec2 mid = vec2(0.5, u_aspect * 0.42), rel = P - mid;
  float k = smoothstep(0.0, 0.46, u_p) * (1.0 - smoothstep(0.54, 1.0, u_p));
  float s = PI / 3.0, a = atan(rel.y, rel.x) + u_sign * u_p * 1.6;
  a = abs(mod(a, s) - s * 0.5) + (u_p - 0.75) * 0.7;
  vec2 da = u_mid.xy - mid, db = u_mid.zw - mid;
  float ra = length(rel) * 1.25;
  float aa = a + (length(da) > 0.08 ? atan(da.y, da.x) : 0.6);
  float ab = a + (length(db) > 0.08 ? atan(db.y, db.x) : 0.6);
  return blend(A(mix(P, mid + ra * vec2(cos(aa), sin(aa)), k)),
               B(mix(P, mid + ra * vec2(cos(ab), sin(ab)), k)),
               smoothstep(0.38, 0.62, u_p));`,
  },
  // A wind takes the light grain by grain.
  sand: {
    ms: 1500,
    w: 1,
    scene: `
  float along = dot(P - vec2(0.5, u_aspect * 0.5), u_dir) + u_reach * 0.5;
  float t = clamp((inOut(u_p) * (u_reach + 1.5) - 0.2 - along - fbm(P * 3.0) * 0.3) / 1.0, 0.0, 1.0);
  vec2 g = floor(P * 230.0);
  float h1 = hash(g + u_rnd * 60.0), h2 = hash(g + 17.0);
  vec2 fly = u_dir * h1 * 0.6 + (vec2(h2, h1) - 0.5) * 0.2;
  vec3 a = A(P - fly * t * t), b = B(P + fly * (1.0 - t) * (1.0 - t));
  return blend(a, b, smoothstep(h2 * 0.6, h2 * 0.6 + 0.4, t));`,
  },
  // Everything is drawn into your fingertip, and let go as the next one.
  spark: {
    ms: 1300,
    w: 1,
    scene: `
  vec2 rel = P - u_tap;
  float r2 = dot(rel, rel);
  float t = clamp(u_p / 0.5, 0.0, 1.0), v = 1.0 - clamp((u_p - 0.42) / 0.58, 0.0, 1.0);
  t *= t * t;
  v *= v * v;
  vec2 qa = u_tap + rel * (1.0 + 6.0 * t), qb = u_tap + rel * (1.0 + 4.0 * v);
  vec3 a = A(qa) * within(qa, min(t * 9.0, 1.0)) * exp(-r2 * 26.0 * t);
  vec3 b = B(qb) * within(qb, min(v * 9.0, 1.0)) * exp(-r2 * 26.0 * v);
  float s = exp(-pow((u_p - 0.46) / 0.085, 2.0));
  return blend(a, b, smoothstep(0.4, 0.55, u_p)) + (u_tone * 0.8 + 0.35) * s * exp(-r2 / (0.004 + 0.05 * s));`,
  },
};
const REVEAL_MS = 1600;

// ---------- the stage ----------

const ATTR = {
  alpha: false,
  antialias: false,
  depth: false,
  stencil: false,
  premultipliedAlpha: false,
  preserveDrawingBuffer: false,
};
// Pixels the light is worked out on (it is soft, so a small picture is
// plenty), and the screen pass's scale against CSS pixels (its grain is one
// CSS pixel wide). A phone that runs late steps down, and stays there.
const LEVELS = [
  [48000, 1],
  [36000, 0.8],
  [26000, 0.66],
];

// Draws the posters' light into a canvas (or an OffscreenCanvas). Returns
// null without WebGL, and calls opts.fail() if its shaders will not build.
//   size(w, h): the canvas's size in CSS pixels.
//   open(looks, {motion}): show these posters, from the first.
//   go(i, {x, y, kind, among}): move to poster i from a tap at x, y (0..1 of
//     the screen), by the named move, or one at random (from among, if given).
//   mood(i, to): how poster i feels, 0..1: a dim ember to a blaze.
//   touch(x, y, on): a finger on the light.
//   run(on): draw, or pause (the page is hidden, or the posters closed).
//   draw(ms): draw one frame by hand, with opts.manual.
//   destroy(): stop and let the GPU go.
export function createLight(canvas, opts = {}) {
  const manual = !!opts.manual,
    gl = canvas.getContext("webgl2", ATTR) || canvas.getContext("webgl", ATTR);
  if (!gl) return null;
  const precision =
      gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision >
      0
        ? "highp"
        : "mediump",
    // Shaders build in the background where the GPU allows it.
    par = manual ? null : gl.getExtension("KHR_parallel_shader_compile"),
    raf = (f) => requestAnimationFrame(f);

  // ----- programs -----
  const build = (fs) => {
    const p = gl.createProgram();
    [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, fs],
    ].forEach(([type, text]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    });
    gl.bindAttribLocation(p, 0, "a_pos");
    gl.linkProgram(p);
    return p;
  };
  const built = (p) =>
    !par || gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR);
  // A linked program with its uniforms' places by name, or null.
  const linked = (p) => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {},
      n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i).name.replace("[0]", "");
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  };
  const screen = (body) =>
    build(SCREEN(precision, `vec3 scene(vec2 P) {${body}\n}`));
  let base = null, // the two programs every poster needs, while they build
    light = null,
    rest = null,
    ready = false,
    dead = false,
    moves = {}, // built moves, by name
    queue = [], // moves still to build, and the one building
    building = null;
  function start() {
    ready = false;
    moves = {};
    building = null;
    base = [build(LIGHT(precision)), build(SCREEN(precision, REST))];
    // The bloom first, so there is always a move to make; then the rest in
    // any order.
    queue = Object.keys(MOVES)
      .filter((k) => MOVES[k].scene)
      .sort(() => Math.random() - 0.5)
      .sort((a, b) => (b === "bloom") - (a === "bloom"));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
  }
  // True once the first two programs are ready.
  function settle() {
    if (ready) return true;
    if (!base.every(built)) return false;
    light = linked(base[0]);
    rest = linked(base[1]);
    if (!light || !rest) {
      dead = true;
      opts.fail?.();
      return false;
    }
    return (ready = true);
  }
  // Draws a program once, tiny, so its first real frame does not wait on the
  // driver.
  const touchUp = ({ p }) => {
    if (!spare) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, spare.fb);
    gl.viewport(0, 0, 1, 1);
    gl.useProgram(p);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  // Builds the moves one after another.
  function more() {
    if (building) {
      if (!built(building.p)) return;
      const done = linked(building.p);
      if (done) {
        moves[building.k] = done;
        touchUp(done);
      }
      building = null;
    } else if (queue.length) {
      const k = queue.shift();
      building = { k, p: screen(MOVES[k].scene) };
    }
  }
  // Before the posters are first opened, everything is built ahead a piece at
  // a time. Building while they are up held the light still for up to half a
  // second, right when the first tap came.
  function ahead() {
    if (on || dead || gl.isContextLost()) return;
    if (ready) more();
    else if (settle()) (touchUp(light), touchUp(rest));
    if (!ready || queue.length || building) setTimeout(ahead, 80);
  }

  // ----- size -----
  let W = 390,
    H = 844,
    aspect = H / W,
    level = clamp(opts.level || 0, 0, LEVELS.length - 1),
    live = null, // the poster showing (or arriving)
    left = null, // the poster being left
    spare = null;
  const target = (w, h) => {
    const tex = gl.createTexture(),
      fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      w,
      h,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex,
      0,
    );
    return { tex, fb, w, h };
  };
  function fit() {
    const [budget, scale] = LEVELS[level],
      q = Math.min(0.5, Math.sqrt(budget / (W * H))),
      lw = Math.max(16, Math.round(W * q)),
      lh = Math.max(16, Math.round(H * q)),
      cw = Math.max(1, Math.round(W * scale)),
      ch = Math.max(1, Math.round(H * scale));
    aspect = H / W;
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    if (live && live.w === lw && live.h === lh) return;
    for (const t of [live, left, spare])
      if (t) (gl.deleteTexture(t.tex), gl.deleteFramebuffer(t.fb));
    [live, left, spare] = [0, 0, 0].map(() => target(lw, lh));
    // A move in flight has lost its pictures: arrive at once.
    if (move) ((cur = move.to), (move = null));
    lit = -1e9;
  }

  // ----- what is showing -----
  const S = slotState(),
    tmpA = slotState(),
    tmpB = slotState();
  let t0 = performance.now(),
    opened = t0,
    looks = null,
    gens = [],
    motion = true,
    cur = 0,
    move = null,
    recent = [],
    lit = -1e9, // when the live poster's light was last worked out
    finger = { x: 0.5, y: 0.5, k: 0, on: false, dx: 0, dy: 0, tx: 0, ty: 0 };
  // How a poster feels, 0 to 1, if it has a mood (looks[i].mood, then mood()):
  // low is a thin, dim ember, high is wide and blazing. It eases to where it
  // is going (to) as frames are drawn.
  let moods = [];
  const feel = (st, m) => {
    const gain = 0.24 * 9 ** m;
    for (let k = 0; k < N; k++) st.c[k * 4 + 3] *= gain;
    for (let c = 0; c < 3; c++) {
      // The glow around the light opens up more than its core.
      st.s[c] *= 0.72 + (0.3 + 0.25 * c) * m;
      st.ga[c] *= 0.5 + m;
      st.gb[c] *= 0.5 + m;
    }
  };
  // Generators are made as posters come up.
  const gen = (i) =>
    (gens[i] ||= ((light) => (time, aspect, out) => {
      light(time, aspect, out);
      if (moods[i]) feel(out, moods[i].k);
    })(lightOf(looks[i])));

  // A move at random, not one of the last few. A closed shape is never
  // poured, for its loop would fold on the way, nor is a frozen frame.
  const closed = (i) => ["ring", "knot", "spiral"].includes(looks[i].kind);
  // among: the moves that would suit, if any of them can be made.
  const choose = (from, to, frozen, among) => {
    const all = Object.keys(MOVES).filter((k) =>
        k === "pour" ? !frozen && !closed(from) && !closed(to) : moves[k],
      ),
      apt = among ? all.filter((k) => among.includes(k)) : all,
      can = apt.length ? apt : all,
      fresh = can.filter((k) => !recent.includes(k)),
      pool = fresh.length ? fresh : can,
      total = pool.reduce((s, k) => s + MOVES[k].w, 0);
    let x = Math.random() * total;
    // With no move built yet, the path flows across whatever its shape.
    const kind = pool.find((k) => (x -= MOVES[k].w) < 0) || pool[0] || "pour";
    recent = [kind, ...recent].slice(0, 5);
    return kind;
  };

  function plan(kind, from, to, at, now) {
    const tap = [at.x ?? 0.5, (at.y ?? 0.6) * aspect],
      a = Math.random() * TAU,
      dir = [Math.cos(a), Math.sin(a)],
      m = {
        kind,
        from,
        to,
        start: now,
        ms: MOVES[kind].ms * (0.94 + Math.random() * 0.12),
        tap,
        dir,
        reach: Math.hypot(
          Math.max(tap[0], 1 - tap[0]),
          Math.max(tap[1], aspect - tap[1]),
        ),
        sign: Math.random() < 0.5 ? -1 : 1,
        rnd: Math.random(),
        // Where each poster's light sits, in screen widths.
        mid: [from, to].flatMap((i) => {
          const { at: c, box: b } = looks[i];
          return c
            ? [c[0], c[1] * aspect]
            : [clamp((b[0] + b[2]) / 2), clamp((b[1] + b[3]) / 2) * aspect];
        }),
      };
    // Across the screen, moves measure from one edge to the other along dir.
    if (kind === "current" || kind === "sand")
      m.reach = Math.abs(dir[0]) + Math.abs(dir[1]) * aspect;
    if (kind === "pour") {
      // Match the ends of the two paths so the light travels least; the part
      // nearest the tap moves first.
      const time = (now - t0) / 1000;
      gen(from)(time, aspect, tmpA);
      gen(to)(time, aspect, tmpB);
      let same = 0,
        flip = 0;
      const d = [];
      for (let k = 0; k < N; k++) {
        const ax = tmpA.p[k * 4],
          ay = tmpA.p[k * 4 + 1],
          r = (N - 1 - k) * 4;
        same += Math.hypot(ax - tmpB.p[k * 4], ay - tmpB.p[k * 4 + 1]);
        flip += Math.hypot(ax - tmpB.p[r], ay - tmpB.p[r + 1]);
        d.push(Math.hypot(ax - tap[0], ay - tap[1]));
      }
      const lo = Math.min(...d),
        hi = Math.max(...d);
      m.flip = flip < same;
      m.delay = d.map((x) => (0.34 * (x - lo)) / (hi - lo || 1));
      m.bend = m.sign * (0.12 + Math.random() * 0.16);
    }
    return m;
  }

  // The pour: each point of the old path flows to its partner on the new one,
  // on a curve, swelling as it goes.
  function pour(out, a, b, m, p) {
    const e0 = inOut(p);
    for (let k = 0; k < N; k++) {
      const kb = m.flip ? N - 1 - k : k,
        e = inOut(clamp((p - m.delay[k]) / 0.66)),
        swell = Math.sin(Math.PI * e),
        bulge = m.bend * swell,
        i = k * 4,
        j = kb * 4,
        dx = b.p[j] - a.p[i],
        dy = b.p[j + 1] - a.p[i + 1];
      out.p[i] = a.p[i] + dx * e - dy * bulge;
      out.p[i + 1] = a.p[i + 1] + dy * e + dx * bulge;
      out.p[i + 2] =
        (a.p[i + 2] + (b.p[j + 2] - a.p[i + 2]) * e) * (1 + 0.9 * swell);
      // Run the other way, the core drifts to the other side.
      const drift = m.flip ? -b.p[j + 3] : b.p[j + 3];
      out.p[i + 3] = a.p[i + 3] + (drift - a.p[i + 3]) * e;
      for (let c = 0; c < 4; c++)
        out.c[i + c] = a.c[i + c] + (b.c[j + c] - a.c[i + c]) * e;
      out.c[i + 3] *= 1 + 0.2 * swell;
    }
    for (let c = 0; c < 4; c++) {
      out.s[c] = a.s[c] + (b.s[c] - a.s[c]) * e0;
      out.w[c] = a.w[c] + (b.w[c] - a.w[c]) * e0;
    }
    for (let c = 0; c < 3; c++) {
      out.ga[c] = a.ga[c] + (b.ga[c] - a.ga[c]) * e0;
      out.gb[c] = a.gb[c] + (b.gb[c] - a.gb[c]) * e0;
    }
    // The old poster's dim zones fade as the new one's come in.
    for (let z = 0; z < 8; z++) {
      out.h[z] = a.h[z];
      out.h[8 + z] = b.h[z];
    }
    out.h[3] *= 1 - e0;
    out.h[7] *= 1 - e0;
    out.h[11] *= e0;
    out.h[15] *= e0;
  }

  // ----- drawing -----
  // Works out one poster's light into a texture.
  function paint(st, into, now) {
    const u = light.u;
    spans(st);
    gl.useProgram(light.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, into.fb);
    gl.viewport(0, 0, into.w, into.h);
    gl.uniform1f(u.u_aspect, aspect);
    gl.uniform1f(u.u_seed, (now / 997) % 97);
    cores(st.p);
    gl.uniform4fv(u.u_p, st.p);
    gl.uniform2fv(u.u_q, core);
    gl.uniform4fv(u.u_c, st.c);
    gl.uniform1fv(u.u_d, st.d);
    gl.uniform4fv(u.u_s, st.s);
    gl.uniform4fv(u.u_w, st.w);
    gl.uniform3fv(u.u_ga, st.ga);
    gl.uniform3fv(u.u_gb, st.gb);
    gl.uniform4fv(u.u_h, st.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // Puts one poster, or a move between two, on the screen (or in a texture).
  function show(now, p, into) {
    const m = move && moves[move.kind] ? move : null,
      { p: prog, u } = m ? moves[m.kind] : rest,
      tone = looks[move ? move.to : cur].tone;
    gl.useProgram(prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, into ? into.fb : null);
    if (into) gl.viewport(0, 0, into.w, into.h);
    else gl.viewport(0, 0, canvas.width, canvas.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, m ? left.tex : live.tex);
    gl.uniform1i(u.u_a, 0);
    if (m) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, live.tex);
      gl.uniform1i(u.u_b, 1);
      gl.uniform1f(u.u_p, p);
      gl.uniform2f(u.u_tap, m.tap[0], m.tap[1]);
      gl.uniform2f(u.u_dir, m.dir[0], m.dir[1]);
      gl.uniform1f(u.u_reach, m.reach);
      gl.uniform1f(u.u_sign, m.sign);
      gl.uniform1f(u.u_rnd, m.rnd);
      gl.uniform4fv(u.u_mid, m.mid);
      gl.uniform1f(u.u_time, (now - t0) / 1000);
    }
    gl.uniform3f(u.u_tone, tone[0] / 255, tone[1] / 255, tone[2] / 255);
    gl.uniform2f(u.u_size, live.w, live.h);
    gl.uniform1f(u.u_aspect, aspect);
    gl.uniform4f(
      u.u_touch,
      finger.x,
      finger.y * aspect,
      into ? 0 : finger.k,
      0,
    );
    gl.uniform2f(u.u_drag, finger.dx, finger.dy * aspect);
    gl.uniform1f(u.u_final, into ? 0 : 1);
    gl.uniform1f(u.u_seed, motion ? Math.floor(now / 42) % 89 : 0);
    gl.uniform1f(u.u_gs, Math.max(1, Math.round(canvas.width / W)));
    gl.uniform1f(u.u_fade, motion ? inOut(clamp((now - opened) / 600)) : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // The light draws itself out from its middle when the posters open.
  const reveal = (st, now) => {
    const r = easeOut(clamp((now - opened) / REVEAL_MS));
    if (r >= 1 || !motion) return;
    for (let k = 0; k < N; k++) {
      const d = Math.abs(k / (N - 1) - 0.5) * 2;
      st.c[k * 4 + 3] *= smooth(0, 0.35, r * 1.35 - d);
    }
  };
  // The light swells to 1 + k times its width, thinning as it spreads.
  const swell = (st, k) => {
    for (let c = 0; c < 3; c++) {
      st.s[c] *= 1 + k * [0.3, 0.6, 1][c];
      st.w[c] /= Math.pow(1 + k, [0.1, 0.3, 0.62][c]);
    }
  };
  const WASH = 7;
  // How far along a move is. It sets off at once and settles slowly, so a tap
  // is answered on the next frame.
  const along = (now) =>
    1 - Math.pow(1 - clamp((now - move.start) / move.ms), 1.7);
  let turnA = false;
  function render(now) {
    if (dead || !ready || !looks || !live) return;
    const time = (now - t0) / 1000;
    let p = 0;
    if (move) {
      p = along(now);
      if (p >= 1) ((cur = move.to), (move = null), (lit = -1e9));
    }
    if (move?.kind === "pour") {
      gen(move.from)(time, aspect, tmpA);
      gen(move.to)(time, aspect, tmpB);
      reveal(tmpA, now);
      pour(S, tmpA, tmpB, move, p);
      paint(S, live, now);
    } else if (now - lit > 26 || manual) {
      // The light only sways, so about 30 a second is plenty, moves or not.
      // In a bloom both posters swell, and they take turns.
      const bloom = move?.kind === "bloom" && !move.frozen;
      turnA = bloom && p < 0.8 && !turnA && lit > move.start;
      if (turnA || (bloom && manual)) {
        gen(move.from)(time, aspect, S);
        reveal(S, now);
        swell(S, WASH * smooth(0, 0.62, p));
        paint(S, left, now);
      }
      if (!turnA || manual) {
        gen(move ? move.to : cur)(time, aspect, S);
        if (!move) reveal(S, now);
        if (move?.kind === "bloom") swell(S, WASH * smooth(1, 0.3, p));
        paint(S, live, now);
      }
      // Bloom's pictures change fast: every frame, one of the two.
      lit = bloom ? now - 13 : now;
    }
    show(now, p);
  }

  // ----- the frame loop -----
  let id = 0,
    on = false,
    last = 0,
    drawn = 0,
    slow = 0,
    frames = 0;
  function loop(now) {
    id = 0;
    if (dead || !on) return;
    if (!ready) {
      if (settle()) ((opened = now), (last = 0));
      else return dead ? undefined : void (id = raf(loop));
    }
    if (last) {
      // Frames arriving late a good while (under ~45 a second): draw less.
      frames++;
      if (now - last > 22) slow++;
      if (frames >= 50) {
        if (slow > 20 && level < LEVELS.length - 1) {
          level++;
          fit();
          opts.onLevel?.(level);
        }
        frames = slow = 0;
      }
    }
    last = now;
    // Every display frame while something is happening; about 30 a second
    // while the light only sways.
    const f = finger;
    f.k += ((f.on ? 1 : 0) - f.k) * (f.on ? 0.14 : 0.07);
    if (f.k < 0.002) f.k = 0;
    if (f.k) {
      const vx = f.tx - f.x,
        vy = f.ty - f.y;
      f.x += vx * 0.22;
      f.y += vy * 0.22;
      f.dx += (vx * 0.5 - f.dx) * 0.2;
      f.dy += (vy * 0.5 - f.dy) * 0.2;
    }
    let moving = false;
    for (const m of moods)
      if (m && m.k !== m.to) {
        moving = true;
        m.k += (m.to - m.k) * 0.13;
        if (Math.abs(m.to - m.k) < 0.004) m.k = m.to;
      }
    const busy = move || f.k || moving || now - opened < REVEAL_MS;
    if (now - drawn > (busy ? 6 : 30)) {
      drawn = now;
      render(now);
      if (!move && now - opened > 300) more();
    }
    if (motion || now - opened < 200) id = raf(loop);
  }
  const kick = () => {
    if (manual || dead || !on) return;
    last = 0;
    if (!id) id = raf(loop);
  };
  const lost = (e) => {
    e.preventDefault();
    ready = false;
    live = left = spare = null;
  };
  const restored = () => {
    if (move) ((cur = move.to), (move = null));
    start();
    fit();
    if (on) kick();
    else ahead();
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);
  start();
  fit();
  if (manual) {
    settle();
    while (queue.length || building) more();
  } else setTimeout(ahead, 80);

  return {
    size(w, h) {
      if (!w || !h || (w === W && h === H)) return;
      W = w;
      H = h;
      if (gl.isContextLost()) return;
      fit();
      if (!motion && ready && on) render(performance.now());
    },
    open(list, o = {}) {
      looks = list;
      gens = [];
      moods = list.map((l) => l.mood != null && { k: l.mood, to: l.mood });
      motion = o.motion !== false;
      cur = o.start || 0;
      move = null;
      lit = -1e9;
      opened = t0 = performance.now();
      finger.k = 0;
      finger.on = false;
      on = true;
      kick();
    },
    go(i, at = {}) {
      const now = manual ? at.now : performance.now();
      if (!motion || !ready || !live) {
        cur = i;
        move = null;
        lit = -1e9;
        if (ready && live && on) render(performance.now());
        return;
      }
      let from = cur,
        frozen = false;
      if (move) {
        // Mid-move: what is on screen becomes the picture being left.
        from = move.to;
        frozen = true;
        if (move.kind !== "pour") {
          show(now, along(now), spare);
          [left, spare] = [spare, left];
        } else [left, live] = [live, left];
        move = null;
        cur = from;
      } else [left, live] = [live, left];
      move = plan(
        at.kind || choose(from, i, frozen, at.among),
        from,
        i,
        at,
        now,
      );
      move.frozen = frozen;
      // The arriving poster has to be there on the first frame.
      if (move.kind !== "pour") {
        gen(i)((now - t0) / 1000, aspect, S);
        if (move.kind === "bloom") swell(S, WASH);
        paint(S, live, now);
      }
      lit = now;
      kick();
    },
    mood(i, to) {
      moods[i] ||= { k: to, to };
      moods[i].to = to;
      if (motion) return;
      moods[i].k = to;
      lit = -1e9;
      if (ready && live && on) render(performance.now());
    },
    touch(x, y, down) {
      if (down && !finger.on && finger.k < 0.05)
        Object.assign(finger, { x, y, dx: 0, dy: 0 });
      if (down) ((finger.tx = x), (finger.ty = y));
      finger.on = down;
    },
    run(v) {
      on = v;
      if (v) kick();
    },
    built: () => Object.keys(moves),
    draw: (ms) => render(ms),
    destroy() {
      dead = true;
      cancelAnimationFrame(id);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
