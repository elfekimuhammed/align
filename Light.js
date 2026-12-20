// The light of the affirmation posters, drawn with WebGL.
//
// Each poster's light is a ribbon, arc, wave or ring of colour. A frame takes
// its path as a few dozen points and works out, for every pixel, the light of
// that path blurred: a gaussian summed exactly along each piece of the path
// (a line integral, by erf), so the pieces join without beads or seams. It
// does so at three widths (a wide haze, a body and a bright core that slides
// from edge to edge as the ribbon turns) in floating point, at about half the
// screen's resolution. A second pass scales that up with a smooth B-spline
// filter and adds a vignette, film grain and dither at the screen's own
// resolution, so the light has no bands or ripples.
//
// Moving between posters happens in the same shader. The light pours into its
// new shape, spreads like ink from the tap in a clean circle, blooms and
// condenses, or is carried off by a current. A tap during a move freezes what
// is on screen and dissolves it into the next move.

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const inOut = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeIn = (t) => t * t * t;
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
function shapeOf(kind, r) {
  const sway = () => ({
    a: 0.02 + r() * 0.04,
    w: 0.15 + r() * 0.25,
    p: r() * 6,
  });
  const wob = (s, t) => s.a * Math.sin(t * s.w + s.p);
  if (kind === "ring") {
    const cy = 0.32,
      rad = 0.37 + r() * 0.05,
      s1 = sway();
    return (t, aspect, out) => {
      // Round on any screen, and smaller on a wide one.
      const rr = (rad + wob(s1, t) * 0.25) * Math.min(1, aspect / 1.6);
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
      c[i * 2] = flip ? 1 - x : x;
      c[i * 2 + 1] = k.y + wob(k.sy, t);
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

// Widths of the haze, body and core (in screen widths), the share of the
// core's drift the body follows; and how strong each is.
const RIBBON = { s: [0.19, 0.06, 0.016, 0.4], w: [0.16, 0.5, 1.05, 1] };
const RING = { s: [0.12, 0.03, 0.0105, 0.4], w: [0.18, 0.5, 1.15, 1] };

// The light of one poster at a moment: per point its place, width, the core's
// drift, colour and strength, then the ground's two colours and up to four
// dim zones over the words.
const slotState = (n) => ({
  p: new Float32Array(n * 4),
  c: new Float32Array(n * 4),
  s: new Float32Array(4),
  w: new Float32Array(4),
  ga: new Float32Array(3),
  gb: new Float32Array(3),
  h: new Float32Array(16),
});

// Points spaced evenly along a path: src holds m points in 0..1 of the box;
// out gets n points in screen widths.
const acc = new Float32Array(DENSE);
function resample(src, m, box, aspect, n, out) {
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
  for (let k = 0; k < n; k++) {
    const want = (acc[m - 1] * k) / (n - 1);
    while (j < m - 1 && acc[j] < want) j++;
    const u = clamp((want - acc[j - 1]) / (acc[j] - acc[j - 1] || 1));
    out[k * 2] = src[j * 2 - 2] + (src[j * 2] - src[j * 2 - 2]) * u;
    out[k * 2 + 1] = src[j * 2 - 1] + (src[j * 2 + 1] - src[j * 2 - 1]) * u;
  }
}

// One poster's light as a function of time: fills a slot's state.
function lightOf(look) {
  const r = rng(look.seed),
    shape = shapeOf(look.kind, r),
    ring = look.kind === "ring",
    box = look.box,
    pass = ring ? RING : RIBBON,
    cyc = [...look.stops, look.stops[0]].map(lin),
    ga = lin(mix(look.ground, look.stops[1], 0.06)),
    gb = lin(mix(look.ground, look.stops[0], 0.24)),
    // The ribbon turns along its length, slowly rolling; a soft swell runs
    // along it.
    turns = ring ? 2 : 0.4 + r() * 0.35,
    roll = (r() < 0.5 ? -1 : 1) * (0.025 + r() * 0.02),
    ph = r() * TAU,
    ph2 = r() * TAU,
    swells = ring ? 3 : 1 + r() * 0.6,
    col = [0, 0, 0],
    dense = new Float32Array(DENSE * 2),
    xy = new Float32Array(41 * 2),
    hush = look.hush.map(([x, y, rad]) => [x, y, rad, 0.6]);
  return (time, aspect, n, out) => {
    resample(dense, shape(time, aspect, dense), box, aspect, n, xy);
    const breathe = 1 + 0.05 * Math.sin(time * 0.45 + ph);
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1),
        a = k > 0 ? k - 1 : ring ? n - 2 : 0,
        b = k < n - 1 ? k + 1 : ring ? 1 : n - 1,
        tx = xy[b * 2] - xy[a * 2],
        ty = xy[b * 2 + 1] - xy[a * 2 + 1],
        tl = Math.hypot(tx, ty) || 1,
        hump = ring ? 1 : Math.sin(Math.PI * t),
        th = TAU * (turns * t + roll * time) + ph,
        face = Math.abs(Math.cos(th)),
        width =
          (ring ? 1 : 0.38 + 0.62 * Math.pow(hump, 0.7)) * (0.7 + 0.3 * face),
        lift =
          0.008 *
          Math.sin(TAU * swells * t - 0.55 * time + ph2) *
          (ring ? 0 : hump),
        ends = ring ? 1 : smooth(0, 0.14, t) * smooth(1, 0.86, t),
        u = fract((ring ? t : t * 0.8) + time * look.flow),
        q = Math.min(cyc.length - 1.0001, u * (cyc.length - 1)),
        i = Math.floor(q);
      for (let j = 0; j < 3; j++)
        col[j] = cyc[i][j] + (cyc[i + 1][j] - cyc[i][j]) * (q - i);
      out.p[k * 4] = xy[k * 2] - (ty / tl) * lift;
      out.p[k * 4 + 1] = xy[k * 2 + 1] + (tx / tl) * lift;
      out.p[k * 4 + 2] = width;
      // Edge-on, the ribbon is narrower and brighter, its core in the middle.
      out.p[k * 4 + 3] = pass.s[1] * width * 0.75 * Math.sin(th);
      out.c.set(col, k * 4);
      out.c[k * 4 + 3] =
        ends * (ring ? 1 : 0.5 + 0.5 * hump) * (1 + 0.3 * (1 - face)) * breathe;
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

// ---------- shaders ----------

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

// The light of one slot (A, the poster being left or shown; B, the one
// arriving): three passes over its path, coarser for the wider light.
const slot = (X) => `
uniform vec4 u_p${X}[N];
uniform vec4 u_c${X}[N];
uniform vec4 u_s${X};
uniform vec4 u_w${X};
uniform vec3 u_ga${X};
uniform vec3 u_gb${X};
uniform vec4 u_h${X}[4];
vec3 scene${X}(vec2 P) {
  vec3 g = vec3(0.0), b = vec3(0.0), c = vec3(0.0);
  for (int i = 0; i < N - 1; i += 4)
    g += seg(P, u_p${X}[i], u_p${X}[i + 4], u_c${X}[i], u_c${X}[i + 4], u_s${X}.x, 0.0, 0.0);
  for (int i = 0; i < N - 1; i += 2)
    b += seg(P, u_p${X}[i], u_p${X}[i + 2], u_c${X}[i], u_c${X}[i + 2], u_s${X}.y, u_s${X}.w, 1.0);
  for (int i = 0; i < N - 1; i++)
    c += seg(P, u_p${X}[i], u_p${X}[i + 1], u_c${X}[i], u_c${X}[i + 1], u_s${X}.z, 1.0, 1.0);
  vec2 gd = vec2(0.3, u_aspect);
  vec3 col = mix(u_ga${X}, u_gb${X}, clamp(dot(P, gd) / dot(gd, gd), 0.0, 1.0));
  col += (g * u_w${X}.x + b * u_w${X}.y + c * u_w${X}.z) * u_w${X}.w;
  for (int k = 0; k < 4; k++) {
    vec2 q = P - u_h${X}[k].xy;
    float r = max(u_h${X}[k].z, 0.01);
    col *= 1.0 - u_h${X}[k].w * exp(-dot(q, q) / (0.45 * r * r));
  }
  return col;
}`;

const LIGHT = (n, precision) => `
precision ${precision} float;
#define N ${n}
varying vec2 v_uv;
uniform float u_aspect;
uniform float u_time;
uniform float u_seed;
uniform float u_two;
uniform vec2 u_mixg;
uniform vec4 u_front;
uniform vec4 u_tap;
uniform vec4 u_edge;
uniform float u_lens;
uniform vec4 u_wpA;
uniform vec4 u_wpB;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  return 0.65 * noise(p) + 0.35 * noise(p * 2.03 + 7.1);
}
// erf, to within 5e-4 (Abramowitz and Stegun 7.1.27).
float erf(float x) {
  float a = abs(x);
  float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108)));
  t *= t;
  return sign(x) * (1.0 - 1.0 / (t * t));
}
// The light of one straight piece of the path at P: a gaussian of width sig
// summed along it from a to b. Width, drift and colour blend along the piece.
vec3 seg(vec2 P, vec4 a, vec4 b, vec4 ca, vec4 cb, float sig, float off, float cut) {
  vec2 ab = b.xy - a.xy;
  float L = max(length(ab), 1e-5);
  vec2 u = ab / L;
  vec2 ap = P - a.xy;
  float s = dot(ap, u);
  float f = clamp(s / L, 0.0, 1.0);
  float w = sig * mix(a.z, b.z, f);
  float d = ap.x * u.y - ap.y * u.x - off * mix(a.w, b.w, f);
  if (cut > 0.0 && (abs(d) > 4.0 * w || s < -4.0 * w || s > L + 4.0 * w)) return vec3(0.0);
  float k = 0.70710678 / w;
  vec4 c = mix(ca, cb, f);
  return c.rgb * (c.a * 0.5 * exp(-0.5 * d * d / (w * w)) * (erf((L - s) * k) + erf(s * k)));
}
${slot("A")}
${slot("B")}
// Where a slot is seen from during a move: shifted, turned about the tap and
// stirred.
vec2 warp(vec2 P, vec4 w) {
  vec2 q = P + w.xy;
  vec2 r = q - u_tap.xy;
  float a = w.z * exp(-dot(r, r) * 2.2);
  float cs = cos(a), sn = sin(a);
  q = u_tap.xy + vec2(cs * r.x - sn * r.y, sn * r.x + cs * r.y);
  vec2 n = vec2(noise(q * 2.1 + vec2(0.0, u_time * 0.15)),
                noise(q * 2.1 + vec2(5.2, 1.3 - u_time * 0.15))) - 0.5;
  return q + n * w.w;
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
  vec3 col;
  if (u_two < 0.5) {
    col = sceneA(P);
  } else {
    // The front of the arriving poster: a circle about the tap or a line
    // across, wavering like liquid; or the same everywhere.
    vec2 rel = P - u_tap.xy;
    float dist = mix(length(rel), dot(rel, u_tap.zw), u_front.z);
    dist += (fbm(P * 2.6 + vec2(u_time * 0.25, 0.0)) - 0.5) * u_front.w;
    float fr = u_front.x - dist;
    float m = mix(smoothstep(-u_front.y, u_front.y, fr), u_mixg.x, u_mixg.y);
    float rim = exp(-fr * fr / 0.0012) * (1.0 - u_mixg.y);
    vec2 nrm = mix(rel / max(length(rel), 1e-4), u_tap.zw, u_front.z);
    vec3 A = vec3(0.0), B = vec3(0.0);
    if (m < 0.999) A = sceneA(warp(P + nrm * rim * u_lens, u_wpA));
    if (m > 0.001) B = sceneB(warp(P - nrm * rim * u_lens, u_wpB));
    col = mix(A, B, m) + u_edge.rgb * (rim * u_edge.a);
  }
  col = film(col);
  gl_FragColor = vec4(col + (hash(gl_FragCoord.xy + u_seed) - 0.5) / 255.0, 1.0);
}`;

// Scale the light up to the screen: smooth, with vignette, grain and dither.
// Also copies a frozen frame (u_final = 0).
const SCREEN = (precision) => `
precision ${precision} float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform sampler2D u_snap;
uniform vec2 u_size;
uniform float u_snapK;
uniform float u_final;
uniform float u_seed;
uniform float u_grain;
uniform float u_gs;
uniform float u_fade;
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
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
void main() {
  if (u_final < 0.5) {
    gl_FragColor = vec4(mix(texture2D(u_snap, v_uv).rgb, texture2D(u_tex, v_uv).rgb, u_snapK), 1.0);
    return;
  }
  vec3 c = spline(u_tex, v_uv);
  if (u_snapK < 1.0) c = mix(spline(u_snap, v_uv), c, u_snapK);
  vec2 q = (v_uv - 0.5) * 2.0;
  c *= 1.0 - 0.34 * smoothstep(0.5, 1.5, length(q));
  vec2 cell = floor(gl_FragCoord.xy / u_gs);
  float g = hash(cell + u_seed) + hash(cell + u_seed + 41.7) - 1.0;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c += g * u_grain * (0.3 + 0.7 * smoothstep(0.0, 0.45, l)) * (1.0 - 0.5 * l);
  c += (hash(gl_FragCoord.xy + u_seed + 7.0) - 0.5) / 255.0;
  gl_FragColor = vec4(c * u_fade, 1.0);
}`;

// ---------- moves ----------

// How one poster gives way to the next: how long it takes (ms), and how
// likely (the pour is the light's own move, so it comes up most).
const MOVES = {
  pour: { ms: 1800, w: 3 },
  ink: { ms: 1500, w: 2 },
  bloom: { ms: 1600, w: 2 },
  current: { ms: 1650, w: 2 },
};
const SNAP_MS = 550;
const REVEAL_MS = 2200;

// ---------- the stage ----------

const ATTR = {
  alpha: false,
  antialias: false,
  depth: false,
  stencil: false,
  premultipliedAlpha: false,
  preserveDrawingBuffer: false,
};

// Draws the posters' light into a canvas. Returns null without WebGL, and
// calls opts.fail() if its shaders will not build.
//   go(i, {x, y}): move to poster i from a tap at x, y (0..1 of the screen);
//     returns the move's name and length in ms.
//   draw(ms): draw one frame at a given time; with opts.manual, nothing
//     draws on its own.
//   destroy(): stop and let the GPU go.
export function createLight(canvas, looks, opts = {}) {
  const motion = opts.motion !== false,
    manual = !!opts.manual,
    gl =
      canvas.getContext("webgl2", ATTR) ||
      canvas.getContext("webgl", ATTR) ||
      canvas.getContext("experimental-webgl", ATTR);
  if (!gl) return null;
  const precision =
      gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision >
      0
        ? "highp"
        : "mediump",
    // Shaders build in the background where the GPU allows it, so opening
    // never stalls the page.
    par = manual ? null : gl.getExtension("KHR_parallel_shader_compile"),
    gens = looks.map(lightOf),
    tones = looks.map((l) => lin(l.tone));

  // ----- GPU setup -----
  let prog1 = null,
    prog2 = null,
    sizes = [],
    n = 0,
    U1,
    U2,
    V,
    live = null,
    snaps = null,
    ready = false,
    dead = false;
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
  const where = (p, names) =>
    Object.fromEntries(names.map((k) => [k, gl.getUniformLocation(p, k)]));
  const SLOT = ["u_p", "u_c", "u_s", "u_w", "u_ga", "u_gb", "u_h"];
  function start() {
    // As many points along the path as the GPU's uniforms allow: two slots
    // of two vec4 per point, and a little more. Fewer if a build fails.
    const room = gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS);
    sizes = [41, 25, 17].filter((k) => 4 * k + 30 <= room || k === 17);
    n = sizes.shift();
    prog1 = build(LIGHT(n, precision));
    prog2 = build(SCREEN(precision));
  }
  // Once the shaders are built: true when ready, false while waiting, and
  // a call to fail() if they cannot be.
  function settle() {
    if (ready) return true;
    if (!built(prog1) || !built(prog2)) return false;
    if (!gl.getProgramParameter(prog2, gl.LINK_STATUS)) return give();
    if (!gl.getProgramParameter(prog1, gl.LINK_STATUS)) {
      gl.deleteProgram(prog1);
      if (!sizes.length) return give();
      n = sizes.shift();
      prog1 = build(LIGHT(n, precision));
      return false;
    }
    U1 = where(prog1, [
      "u_aspect",
      "u_time",
      "u_seed",
      "u_two",
      "u_mixg",
      "u_front",
      "u_tap",
      "u_edge",
      "u_lens",
      "u_wpA",
      "u_wpB",
      ...SLOT.map((s) => s + "A"),
      ...SLOT.map((s) => s + "B"),
    ]);
    U2 = where(prog2, [
      "u_tex",
      "u_snap",
      "u_size",
      "u_snapK",
      "u_final",
      "u_seed",
      "u_grain",
      "u_gs",
      "u_fade",
    ]);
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
    // Views of each slot's arrays, cut to this many points once.
    V = new Map(
      [A, B].map((st) => [
        st,
        { p: st.p.subarray(0, n * 4), c: st.c.subarray(0, n * 4) },
      ]),
    );
    ready = true;
    return true;
  }
  function give() {
    dead = true;
    opts.fail?.();
    return false;
  }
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
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fb, w, h };
  };
  const drop = (t) =>
    t && (gl.deleteTexture(t.tex), gl.deleteFramebuffer(t.fb));

  // ----- size -----
  // The light is worked out on at most `budget` pixels (it is soft, so about
  // half the screen's resolution is plenty); the screen pass runs at up to
  // twice the CSS resolution. Both come down if frames run slow.
  let W = 1,
    H = 1,
    aspect = 1,
    scale = 2,
    budget = 64000;
  function size() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width || innerWidth);
    H = Math.max(1, r.height || innerHeight);
    aspect = H / W;
    const dpr = Math.min(devicePixelRatio || 1, scale),
      q = Math.min(0.5, Math.sqrt(budget / (W * H))),
      lw = Math.max(16, Math.round(W * q)),
      lh = Math.max(16, Math.round(H * q));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    if (!live || live.w !== lw || live.h !== lh) {
      [live, ...(snaps || [])].forEach(drop);
      live = target(lw, lh);
      snaps = [target(lw, lh), target(lw, lh)];
      snap = null;
    }
  }

  // ----- what is showing -----
  const A = slotState(41),
    B = slotState(41),
    tmpA = slotState(41),
    tmpB = slotState(41),
    t0 = performance.now();
  let opened = t0,
    cur = Math.max(0, Math.min(looks.length - 1, opts.start || 0)),
    move = null,
    snap = null,
    recent = [];

  // A move at random, not one of the last two. A ring is never poured: its
  // circle would fold on the way.
  const choose = (from, to) => {
    const rings = looks[from].kind === "ring" || looks[to].kind === "ring",
      pool = Object.keys(MOVES).filter(
        (k) => !recent.includes(k) && !(rings && k === "pour"),
      ),
      total = pool.reduce((s, k) => s + MOVES[k].w, 0);
    let x = Math.random() * total;
    const kind = pool.find((k) => (x -= MOVES[k].w) < 0) || pool[0];
    recent = [kind, ...recent].slice(0, 2);
    return kind;
  };

  function plan(kind, from, to, at, now) {
    const tap = [at.x ?? 0.5, (at.y ?? 0.6) * aspect],
      a = Math.random() * TAU,
      dir = [Math.cos(a), Math.sin(a)],
      corners = [
        [0, 0],
        [1, 0],
        [0, aspect],
        [1, aspect],
      ],
      m = {
        kind,
        from,
        to,
        start: now,
        ms: MOVES[kind].ms * (0.92 + Math.random() * 0.16),
        tap,
        dir,
        reach: Math.max(
          ...corners.map(([x, y]) => Math.hypot(x - tap[0], y - tap[1])),
        ),
        sign: Math.random() < 0.5 ? -1 : 1,
      };
    if (kind === "current") {
      // A line crossing the screen along dir, starting off its far side.
      const proj = corners.map(([x, y]) => x * dir[0] + y * dir[1]),
        lo = Math.min(...proj);
      m.tap = [dir[0] * lo, dir[1] * lo];
      m.reach = Math.max(...proj) - lo;
    }
    if (kind === "pour") {
      // Match the ends of the two paths so the light travels least; the part
      // nearest the tap moves first.
      const time = (now - t0) / 1000;
      gens[from](time, aspect, n, tmpA);
      gens[to](time, aspect, n, tmpB);
      let same = 0,
        flip = 0;
      const d = [];
      for (let k = 0; k < n; k++) {
        const ax = tmpA.p[k * 4],
          ay = tmpA.p[k * 4 + 1],
          r = (n - 1 - k) * 4;
        same += Math.hypot(ax - tmpB.p[k * 4], ay - tmpB.p[k * 4 + 1]);
        flip += Math.hypot(ax - tmpB.p[r], ay - tmpB.p[r + 1]);
        d.push(Math.hypot(ax - tap[0], ay - tap[1]));
      }
      const lo = Math.min(...d),
        hi = Math.max(...d);
      m.flip = flip < same;
      m.delay = d.map((x) => (0.38 * (x - lo)) / (hi - lo || 1));
      m.bend = m.sign * (0.12 + Math.random() * 0.16);
    }
    return m;
  }

  // The pour: each point of the old path flows to its partner on the new one,
  // on a curve, swelling as it goes.
  function pour(out, a, b, m, p) {
    const e0 = inOut(p);
    for (let k = 0; k < n; k++) {
      const kb = m.flip ? n - 1 - k : k,
        e = inOut(clamp((p - m.delay[k]) / 0.62)),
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
      out.p[i + 3] = a.p[i + 3] + (b.p[j + 3] - a.p[i + 3]) * e;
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

  const put = (X, st) => {
    const v = V.get(st);
    gl.uniform4fv(U1["u_p" + X], v.p);
    gl.uniform4fv(U1["u_c" + X], v.c);
    gl.uniform4fv(U1["u_s" + X], st.s);
    gl.uniform4fv(U1["u_w" + X], st.w);
    gl.uniform3fv(U1["u_ga" + X], st.ga);
    gl.uniform3fv(U1["u_gb" + X], st.gb);
    gl.uniform4fv(U1["u_h" + X], st.h);
  };

  // The light drawing itself out from its middle when the posters open.
  const reveal = (st, now) => {
    const r = easeOut(clamp((now - opened) / REVEAL_MS));
    if (r >= 1 || !motion) return;
    for (let k = 0; k < n; k++) {
      const d = Math.abs(k / (n - 1) - 0.5) * 2;
      st.c[k * 4 + 3] *= smooth(0, 0.35, r * 1.35 - d);
    }
  };

  function render(now) {
    if (dead || !ready) return;
    const time = (now - t0) / 1000;
    let p = 0;
    if (move) {
      p = clamp((now - move.start) / move.ms);
      if (p >= 1) {
        cur = move.to;
        move = null;
      }
    }
    gl.useProgram(prog1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, live.fb);
    gl.viewport(0, 0, live.w, live.h);
    gl.uniform1f(U1.u_aspect, aspect);
    gl.uniform1f(U1.u_time, time);
    gl.uniform1f(U1.u_seed, (now / 997) % 97);
    gl.uniform2f(U1.u_mixg, 0, 0);
    gl.uniform4f(U1.u_wpA, 0, 0, 0, 0);
    gl.uniform4f(U1.u_wpB, 0, 0, 0, 0);
    gl.uniform4f(U1.u_edge, 0, 0, 0, 0);
    gl.uniform1f(U1.u_lens, 0);
    if (!move) {
      gens[cur](time, aspect, n, A);
      reveal(A, now);
      put("A", A);
      gl.uniform1f(U1.u_two, 0);
    } else if (move.kind === "pour") {
      gens[move.from](time, aspect, n, tmpA);
      gens[move.to](time, aspect, n, tmpB);
      reveal(tmpA, now);
      pour(A, tmpA, tmpB, move, p);
      put("A", A);
      gl.uniform1f(U1.u_two, 0);
    } else {
      gens[move.from](time, aspect, n, A);
      gens[move.to](time, aspect, n, B);
      reveal(A, now);
      const m = move,
        e = inOut(p),
        hump = Math.sin(Math.PI * p),
        tone = tones[m.to];
      let front = [0, 0.04, 0, 0],
        rim = 0;
      gl.uniform4f(U1.u_tap, m.tap[0], m.tap[1], m.dir[0], m.dir[1]);
      if (m.kind === "ink") {
        front = [-0.06 + e * (m.reach + 0.3), 0.045, 0, 0];
        rim = 1.1 * Math.sqrt(hump);
        gl.uniform1f(U1.u_lens, 0.035 * hump);
      } else if (m.kind === "current") {
        // Everything is carried along dir; the new poster rides in behind.
        front = [-0.5 + e * (m.reach + 1), 0.45, 1, 0.12];
        const away = 0.55 * easeIn(p),
          home = 0.55 * (1 - easeOut(p));
        gl.uniform4f(
          U1.u_wpA,
          -m.dir[0] * away,
          -m.dir[1] * away,
          0,
          0.22 * hump,
        );
        gl.uniform4f(
          U1.u_wpB,
          m.dir[0] * home,
          m.dir[1] * home,
          0,
          0.22 * hump,
        );
      } else if (m.kind === "bloom") {
        // The old light swells into a wash; the new one condenses out of it.
        const out = 2.4 * inOut(p),
          back = 2.4 * (1 - easeOut(p));
        for (let c = 0; c < 3; c++) {
          A.s[c] *= 1 + out;
          B.s[c] *= 1 + back;
        }
        A.w[3] *= 1 + 0.35 * hump;
        B.w[3] *= 1 + 0.35 * hump;
        gl.uniform2f(U1.u_mixg, smooth(0.25, 0.75, p), 1);
      }
      gl.uniform4f(U1.u_front, front[0], front[1], front[2], front[3]);
      gl.uniform4f(
        U1.u_edge,
        tone[0] + 0.12,
        tone[1] + 0.12,
        tone[2] + 0.12,
        rim,
      );
      put("A", A);
      put("B", B);
      gl.uniform1f(U1.u_two, 1);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // To the screen.
    let k = 1;
    if (snap) {
      k = inOut(clamp((now - snap.start) / SNAP_MS));
      if (k >= 1) snap = null;
    }
    gl.useProgram(prog2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, live.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, snap ? snaps[snap.i].tex : live.tex);
    gl.uniform1i(U2.u_tex, 0);
    gl.uniform1i(U2.u_snap, 1);
    gl.uniform2f(U2.u_size, live.w, live.h);
    gl.uniform1f(U2.u_snapK, k);
    gl.uniform1f(U2.u_final, 1);
    gl.uniform1f(U2.u_seed, motion ? Math.floor(now / 42) % 89 : 0);
    gl.uniform1f(U2.u_grain, 0.05);
    gl.uniform1f(U2.u_gs, Math.max(1, Math.round(canvas.width / W)));
    gl.uniform1f(U2.u_fade, motion ? inOut(clamp((now - opened) / 800)) : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Freeze what is on screen into a snapshot to dissolve from.
  function freeze(now) {
    if (!ready) return;
    const i = snap ? 1 - snap.i : 0,
      k = snap ? inOut(clamp((now - snap.start) / SNAP_MS)) : 1;
    gl.useProgram(prog2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, snaps[i].fb);
    gl.viewport(0, 0, live.w, live.h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, live.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, snap ? snaps[snap.i].tex : live.tex);
    gl.uniform1i(U2.u_tex, 0);
    gl.uniform1i(U2.u_snap, 1);
    gl.uniform1f(U2.u_snapK, k);
    gl.uniform1f(U2.u_final, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    snap = { i, start: now };
  }

  // ----- the frame loop -----
  // Every display frame during a move; at most about 60 a second while the
  // light only sways, which needs no more.
  let raf = 0,
    last = 0,
    drawn = 0,
    slow = 0,
    frames = 0;
  function loop(now) {
    raf = 0;
    if (dead || document.hidden) return;
    if (!ready) {
      if (settle()) opened = now;
      else if (!dead) raf = requestAnimationFrame(loop);
      if (!ready) return;
    }
    // Frames arriving late a good while (under ~45 a second): draw less.
    if (last) {
      frames++;
      if (now - last > 22) slow++;
      if (frames >= 60) {
        if (slow > 30 && (budget > 40000 || scale > 1)) {
          budget = Math.max(40000, budget * 0.72);
          scale = Math.max(1, scale * 0.8);
          size();
        }
        frames = slow = 0;
      }
    }
    last = now;
    if (move || snap || now - drawn > 10) {
      drawn = now;
      render(now);
    }
    if (motion) raf = requestAnimationFrame(loop);
  }
  const kick = () => {
    if (manual || dead) return;
    last = 0;
    if (!raf) raf = requestAnimationFrame(loop);
  };
  const onResize = () => {
    if (!ready) return;
    size();
    if (!motion) render(performance.now());
  };
  const onVisible = () => !document.hidden && kick();
  const onLost = (e) => {
    e.preventDefault();
    ready = false;
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const onRestored = () => {
    live = snaps = snap = null;
    start();
    size();
    kick();
  };
  addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisible);
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  start();
  size();
  if (manual) settle();
  kick();

  return {
    go(i, at = {}) {
      const now = performance.now();
      if (!motion || !ready) {
        cur = i;
        move = null;
        if (ready) render(now);
        return { kind: null, ms: 0 };
      }
      if (move) {
        // Mid-move: carry on from the poster it was heading to, dissolving
        // the frozen frame into the new move.
        freeze(now);
        cur = move.to;
        move = null;
      }
      const kind = choose(cur, i);
      move = plan(kind, cur, i, at, now);
      kick();
      return { kind, ms: Math.round(move.ms) };
    },
    draw: (ms) => render(t0 + ms),
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisible);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
