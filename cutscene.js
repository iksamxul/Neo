/* Neo showcase: the cutscene after the pill choice.

   Red: the camera glides low over a glossy capsule, pulls back as it turns
   and gathers light (the picture tears twice), everything holds while the
   lens breathes in, and it breaks open. The white comes apart cell by cell
   into a world of falling code; time nearly stops beside a single red
   column and cuts away to Neo's own screens. It comes back diving straight
   down through the columns, levels out into a run down the lane with one
   full roll, and stops dead: the rain holds, Neo's mark comes up in the
   distance and a wave of light runs back to meet the camera. White, and
   the title decodes out of the rain before it settles into the page's.
   Blue breaks straight through to the download.

   Everything on screen is a function of time since the click, so the
   cutscene can be skipped, held or sought. WebGL renders it with two
   shaders; without WebGL the page simply lands. */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const smooth = k => k * k * (3 - 2 * k);
  const easeOut = k => 1 - Math.pow(1 - k, 3);
  const easeIn = k => k * k * k;
  const easeInOut = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const quartOut = k => 1 - Math.pow(1 - k, 4);

  // 3x3 matrices, row-major.
  const mmul = (a, b) => {
    const o = new Array(9);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    return o;
  };
  const mt = a => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
  const ry = t => { const c = Math.cos(t); const s = Math.sin(t); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  const rz = t => { const c = Math.cos(t); const s = Math.sin(t); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
  const mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];

  const hashf = n => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 300 }) : setTimeout(r, 30)));
  const GLYPHS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ZΞ:=+*<>';

  /* Timelines, in ms from the click. -------------------------------------- */
  // a: the capsule comes out of the dark; b: it gathers light; c: everything
  // holds; d: it breaks; e: white.
  const RED = {
    // macro: the glide over the shell, then the pull back to the full view.
    // dolly: how far the lens breathes in while everything holds.
    pill: { a: 250, b: 1700, c: 3400, d: 4350, e: 5150, macro: [250, 1150, 1900], dolly: 0.16 },
    // Tears in the picture: when, and for how long.
    glitches: [[2350, 140], [2980, 220], [6800, 160], [7260, 110], [11150, 120]],
    beat: 250,
    world: 5150,
    // Seconds into the code world when time nearly stops.
    slow: 0.95,
    // Away from the code world: Neo's own frames, then black.
    cut: [6850, 7260],
    shot: 110,
    // Back in, diving: where the fall bottoms out, the tilt up to the
    // horizon, the roll, the stop and the white.
    land: 9500,
    level: [8500, 9550],
    roll: [9700, 11100],
    stop: 11150,
    hit: 12500,
    title: 12550,
    settle: 14200,
    reveal: 14850,
    end: 15300
  };
  const BLUE = {
    pill: { a: 200, b: 600, c: 1150, d: 1330, e: 1880, macro: null, dolly: 0 },
    glitches: [[880, 120]],
    beat: 200,
    reveal: 1880,
    end: 2360
  };

  const LOOK = {
    red: { colA: [0.22, 0.003, 0.008], colB: [0.9, 0.07, 0.05], light: [0.22, 1.0, 0.52], code: [0.12, 0.95, 0.42] },
    blue: { colA: [0.004, 0.03, 0.25], colB: [0.12, 0.42, 1.0], light: [0.55, 0.78, 1.0], code: [0.2, 0.5, 1.0] }
  };

  /* Shaders --------------------------------------------------------------- */
  const VERT = 'attribute vec2 p;\nvoid main() { gl_Position = vec4(p, 0.0, 1.0); }\n';

  const COMMON = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCamPos;
uniform vec3 uCamTgt;
uniform float uFocal;
uniform float uRoll;
uniform float uExposure;
uniform float uGrain;
uniform float uFade;
uniform float uGlitch;
uniform float uSeed;

float hash1(float n) { return fract(sin(n) * 43758.5453123); }
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise2(vec2 x) {
  vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
float vnoise3(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float band(float x, float w, float s) { return 1.0 - smoothstep(w, w + s, abs(x)); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float sdBox(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float sdRBox(vec3 p, vec3 b, float r) { return sdBox(p, b - r) - r; }

mat3 camBasis() {
  vec3 f = normalize(uCamTgt - uCamPos);
  vec3 up = vec3(sin(uRoll), cos(uRoll), 0.0);
  vec3 r = normalize(cross(f, up));
  return mat3(r, cross(r, f), f);
}
vec2 project(vec3 p, mat3 cam) {
  vec3 d = p - uCamPos;
  float z = max(dot(d, cam[2]), 0.001);
  return vec2(dot(d, cam[0]), dot(d, cam[1])) * uFocal / z;
}
// A tear: bands of the picture slip sideways for a frame or two.
float tear(inout vec2 uv) {
  if (uGlitch <= 0.0) return 0.0;
  float rows = 14.0 + 26.0 * hash1(uSeed + 0.5);
  float row = floor(gl_FragCoord.y / uRes.y * rows);
  float on = step(0.58, hash2(vec2(row, uSeed)));
  uv.x += (hash2(vec2(row, uSeed + 1.7)) - 0.5) * 0.4 * uGlitch * on;
  return on * uGlitch;
}
// The torn bands go flat phosphor.
vec3 torn(vec3 c, float g) {
  if (g <= 0.0) return c;
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  return mix(c, vec3(0.35, 1.0, 0.6) * (l * 1.6 + 0.06), 0.7 * g);
}
vec3 grade(vec3 col, vec2 uv) {
  col = aces(col * uExposure);
  col = pow(col, vec3(0.4545));
  vec2 w = uv * vec2(0.42, 0.75);
  col *= 1.0 - 0.32 * dot(w, w);
  col += (hash2(gl_FragCoord.xy + fract(uTime * 7.31) * 113.0) - 0.5) * uGrain;
  return col * uFade;
}
`;

  const PILL = `
uniform mat3 uML;
uniform vec3 uPL;
uniform mat3 uMR;
uniform vec3 uPR;
uniform vec3 uCore;
uniform float uBound;
uniform float uOpen;
uniform float uGlow;
uniform float uCoreI;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uLight;
uniform float uSwirl;
uniform float uSwirlT;
uniform float uBurst;
uniform float uShock;
uniform float uRays;
uniform float uHaze;
uniform sampler2D uAtlas;
uniform float uCode;
uniform float uClock;
uniform vec3 uCodeCol;

const float CA = 0.6;
const float CR = 0.4;
const float SH = 0.032;

float sdCaps(vec3 p, float r) { p.x -= clamp(p.x, -CA, CA); return length(p) - r; }

// One half of the capsule, in its own frame: side -1 keeps x <= 0.
float halfD(vec3 l, float side) {
  float o = sdCaps(l, CR);
  float c = -side * l.x;
  float d = max(o, c);
  d = max(d, (o + c) * 0.7071 + 0.007);
  if (uOpen > 0.0) d = max(d, -sdCaps(l, CR - SH));
  return d;
}

float mapP(vec3 p) { return min(halfD(uML * (p - uPL), -1.0), halfD(uMR * (p - uPR), 1.0)); }

vec3 nrmP(vec3 p) {
  const vec2 k = vec2(1.0, -1.0);
  const float e = 0.0012;
  return normalize(k.xyy * mapP(p + k.xyy * e) + k.yyx * mapP(p + k.yyx * e) + k.yxy * mapP(p + k.yxy * e) + k.xxx * mapP(p + k.xxx * e));
}

// A studio around the capsule: a softbox overhead, a strip to the left, a
// phosphor kicker to the right.
vec3 env(vec3 r) {
  vec3 c = vec3(0.01, 0.013, 0.012) * (0.6 + 0.4 * r.y);
  c += vec3(1.0, 0.97, 0.92) * 7.0 * smoothstep(0.72, 0.93, r.y) * band(r.x, 0.24, 0.22);
  c += vec3(0.95, 1.0, 0.97) * 4.0 * band(r.x + 0.8, 0.028, 0.03) * band(r.y - 0.05, 0.42, 0.12);
  c += uLight * 3.0 * band(r.x - 0.86, 0.022, 0.03) * band(r.y + 0.05, 0.36, 0.12);
  c += vec3(0.03, 0.06, 0.045) * smoothstep(0.1, 0.7, r.z) * (1.0 - abs(r.y));
  c += vec3(0.015, 0.035, 0.025) * smoothstep(0.0, 0.6, -r.y);
  return c;
}

// One glyph of the atlas, softened a little: the code sits far behind the
// capsule, out of focus.
float glyph(float gi, vec2 f, float b) {
  vec2 cell = vec2(mod(gi, 8.0), floor(gi / 8.0));
  float g = 0.0;
  g += texture2D(uAtlas, (cell + clamp(f + vec2(b, b), 0.03, 0.97)) / 8.0).r;
  g += texture2D(uAtlas, (cell + clamp(f + vec2(-b, b), 0.03, 0.97)) / 8.0).r;
  g += texture2D(uAtlas, (cell + clamp(f + vec2(b, -b), 0.03, 0.97)) / 8.0).r;
  g += texture2D(uAtlas, (cell + clamp(f + vec2(-b, -b), 0.03, 0.97)) / 8.0).r;
  return g * 0.25;
}

// Columns of falling code, as brightness: a bright head, a fading trail.
float code(vec2 p, float n, float seed, float b) {
  vec2 q = p * n;
  float ci = floor(q.x);
  if (hash2(vec2(ci, seed + 3.3)) < 0.42) return 0.0;
  float h1 = hash2(vec2(ci, seed));
  float h2 = hash2(vec2(ci, seed + 7.1));
  float row = floor(q.y);
  float head = h1 * 80.0 - uClock * (4.0 + 7.0 * h2);
  float L = 6.0 + 14.0 * h2;
  float km = mod(row - head, L + 12.0 + 30.0 * h1);
  if (km >= L) return 0.0;
  float gi = floor(hash2(vec2(row * 1.37 + floor(uClock * (2.0 + 4.0 * h2)) * 0.73, ci * 1.91 + seed)) * 64.0);
  return glyph(gi, fract(q), b) * (pow(1.0 - km / L, 1.6) + (km < 1.0 ? 1.6 : 0.0));
}

void main() {
  vec2 uv = (2.0 * gl_FragCoord.xy - uRes) / uRes.y;
  float gt = tear(uv);
  mat3 cam = camBasis();
  vec3 ro = uCamPos;
  vec3 rd = normalize(cam * vec3(uv, uFocal));
  vec2 lc = project(uCore, cam);
  vec2 dv = uv - lc;
  float rl = length(dv);

  // The dark: a haze of the inner light.
  vec3 col = vec3(0.002, 0.003, 0.0025);
  col += uLight * uHaze * (0.008 * exp(-rl * 1.4) + 0.05 * exp(-rl * 3.5));

  // Far behind it, code falls: two layers on a drum around the camera, so
  // they turn as it moves. When everything holds, so do they.
  if (uCode > 0.001) {
    vec2 sp = vec2(atan(rd.x, -rd.z), rd.y / max(length(rd.xz), 0.001));
    float c = code(sp, 46.0, 0.0, 0.05) * 0.6 + code(sp + vec2(0.37, 0.11), 21.0, 17.0, 0.09) * 0.32;
    float lit = 1.0 + 0.5 * uGlow * exp(-rl * 2.0) + 3.0 * uCoreI * exp(-rl * 1.4);
    col += uCodeCol * c * uCode * 0.075 * lit;
  }

  // March the capsule inside its bounding sphere.
  float t = -1.0;
  vec3 oc = ro - uCore;
  float b = dot(oc, rd);
  float disc = b * b - (dot(oc, oc) - uBound * uBound);
  if (disc > 0.0) {
    float s = sqrt(disc);
    float tt = max(-b - s, 0.0);
    float t1 = -b + s;
    for (int i = 0; i < 96; i++) {
      float d = mapP(ro + rd * tt);
      if (d < 0.0005 * tt) { t = tt; break; }
      tt += d * 0.9;
      if (tt > t1) break;
    }
  }

  if (t > 0.0) {
    vec3 p = ro + rd * t;
    vec3 n = nrmP(p);
    vec3 la = uML * (p - uPL);
    vec3 lb = uMR * (p - uPR);
    vec3 l = halfD(la, -1.0) < halfD(lb, 1.0) ? la : lb;
    float o = abs(sdCaps(l, CR));
    float ci = abs(sdCaps(l, CR - SH));
    float cc = abs(l.x);
    float ndv = clamp(dot(n, -rd), 0.0, 1.0);
    vec3 r = reflect(rd, n);
    float fr = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
    vec3 sh;
    if (uOpen > 0.0 && ci < o && ci < cc + 0.004) {
      // Inside the shell, lit by what was held there: brightest near the core.
      float near = 1.0 / (1.0 + 2.5 * dot(p - uCore, p - uCore));
      sh = mix(uColB * 0.4, uLight, 0.6) * (0.12 + 0.22 * uGlow) * near * (0.4 + 0.6 * ndv);
    } else if (uOpen > 0.0 && cc < o - 0.0015) {
      sh = mix(uLight, vec3(1.0), 0.6) * (0.8 + 0.6 * uGlow);
    } else {
      vec3 L = normalize(vec3(-0.45, 0.85, 0.55));
      float wrap = clamp(dot(n, L) * 0.6 + 0.4, 0.0, 1.0);
      vec3 alb = mix(uColA, uColB, smoothstep(-0.8, 0.9, n.y) * 0.75 + 0.15 * wrap);
      sh = alb * (0.03 + 0.95 * wrap * wrap);
      float rim = pow(1.0 - ndv, 2.5);
      sh += uColB * rim * 0.3;
      // The inner light shows through the thin edges.
      sh += uLight * min(uGlow, 1.2) * rim * 0.3;
      sh = sh * (1.0 - fr) + env(r) * fr;
      sh += vec3(1.0) * pow(clamp(dot(r, L), 0.0, 1.0), 220.0) * 5.0;
      // Light leaks along the seam before it gives.
      sh += mix(uLight, vec3(1.0), 0.3) * exp(-cc * 42.0) * uGlow * 4.0 * (1.0 - uOpen);
    }
    col = sh;
  }

  // The aura, and the light at the core once it opens.
  float tc = dot(uCore - ro, rd);
  float dc = length(ro + rd * tc - uCore);
  float occ = (t > 0.0 && t < tc) ? 0.08 : 1.0;
  col += uLight * uGlow * 0.01 / (dc * dc + 0.05) * exp(-dc * 1.2) * mix(0.15, 1.0, occ);
  col += uLight * uCoreI * occ * 0.02 / (dc * dc + 0.008) * exp(-dc * 2.5);
  col += vec3(1.0) * uCoreI * occ * 0.006 / (dc * dc + 0.0012) * exp(-dc * 2.0);

  // Rays from the core, thin and uneven.
  vec2 ad = dv / max(rl, 0.0001);
  float ray = vnoise2(ad * 9.0 + vec2(uClock * 0.35, 0.0)) * 0.55 + vnoise2(ad * 23.0 - vec2(0.0, uClock * 0.5)) * 0.45;
  ray = pow(smoothstep(0.5, 1.0, ray), 2.0);
  col += mix(uLight, vec3(1.0), 0.35) * ray * uRays * exp(-rl * 1.7) * smoothstep(0.0, 0.3, rl) * mix(0.35, 1.0, occ);

  // A lens streak, flat across the frame, as the light gets out.
  float ana = exp(-abs(dv.y) * 90.0) * (0.3 * exp(-abs(dv.x) * 0.8) + exp(-abs(dv.x) * 5.0))
            + 0.12 * exp(-abs(dv.y) * 16.0) * exp(-abs(dv.x) * 1.5);
  col += mix(uLight, vec3(0.75, 1.0, 0.9), 0.45) * ana * (0.45 * uCoreI + 0.04 * uGlow) * mix(0.25, 1.0, occ);

  // Motes drawn in while it gathers, thrown out when it breaks: points in
  // the world around the capsule, so they hold their depth as the lens moves.
  if (uSwirl > 0.001 || (uBurst > 0.0 && uBurst < 1.0)) {
    float acc = 0.0;
    float hitT = t > 0.0 ? t : 100000.0;
    for (int i = 0; i < 30; i++) {
      float fi = float(i);
      float h1 = hash1(fi * 1.731 + 0.13);
      float h2 = hash1(fi * 2.417 + 0.71);
      float h3 = hash1(fi * 3.119 + 0.37);
      vec3 wp;
      vec3 wv;
      float bri;
      float stretch = 0.28;
      if (uBurst > 0.0) {
        float az = h1 * 6.2832;
        vec3 dir = normalize(vec3(cos(az), (h2 - 0.5) * 1.6, sin(az)));
        wp = uCore + dir * (0.15 + uBurst * (0.8 + 3.2 * h3));
        wv = dir;
        bri = (1.0 - uBurst) * 1.4;
        stretch = 0.18;
      } else {
        float ph = fract(h3 + uSwirlT * (0.45 + 0.35 * h2));
        float rad = mix(2.0, 0.12, ph * ph);
        float a = h1 * 6.2832 + uSwirlT * (0.8 + h2) + ph * 2.4;
        float tl = mix(0.35, 1.25, h2);
        vec3 e2 = vec3(0.0, cos(tl), sin(tl));
        wp = uCore + (vec3(cos(a), 0.0, 0.0) + e2 * sin(a)) * rad;
        wv = vec3(-sin(a), 0.0, 0.0) + e2 * cos(a);
        bri = smoothstep(0.0, 0.2, ph) * (1.0 - smoothstep(0.88, 1.0, ph)) * mix(0.3, 1.0, ph) * uSwirl;
      }
      vec3 rel = wp - ro;
      float z = dot(rel, cam[2]);
      if (z < 0.3 || length(rel) > hitT) continue;
      vec2 sp = project(wp, cam);
      vec2 sv = project(wp + wv * 0.08, cam) - sp;
      vec2 sd = sv / max(length(sv), 0.0001);
      vec2 q = uv - sp;
      // Streaks along their motion; nearer ones are bigger.
      q = vec2(dot(q, sd) * stretch, dot(q, vec2(-sd.y, sd.x))) * (z / 3.2);
      acc += bri * (0.5 + h2) * 0.00005 / (dot(q, q) + 0.000012);
    }
    col += (uLight * 0.85 + 0.2) * acc;
  }

  // The shock ring.
  if (uShock > 0.0 && uShock < 1.0) {
    float ring = exp(-pow((rl - uShock * 2.4) * 30.0, 2.0)) * (1.0 - uShock) * (1.0 - uShock);
    col += mix(uLight, vec3(1.0), 0.5) * ring * 0.8;
  }

  gl_FragColor = vec4(torn(grade(col, uv), gt), 1.0);
}
`;

  const WORLD = `
uniform sampler2D uAtlas;
uniform float uRain;
uniform float uFlick;
uniform float uDim;
uniform float uHorizon;
uniform float uWipe;
uniform float uPulse;
uniform float uPulseZ;
uniform float uPulseFill;
uniform vec3 uThread;

const float S = 1.6;
const float W = 0.34;
const float G = 0.34;

// Columns of falling glyphs on a grid, walked cell by cell along the ray.
// Each column is a strip facing the ray, so it reads from any angle.
vec3 rain(vec3 ro, vec3 rd) {
  vec2 d = rd.xz;
  d.x = abs(d.x) < 0.0001 ? 0.0001 : d.x;
  d.y = abs(d.y) < 0.0001 ? 0.0001 : d.y;
  vec2 p = ro.xz / S;
  vec2 cell = floor(p);
  vec2 st = sign(d);
  vec2 tDelta = abs(S / d);
  vec2 tMax = (cell + max(st, 0.0) - p) * S / d;
  vec2 perp = normalize(vec2(-d.y, d.x));
  float hh = max(dot(d, d), 0.000001);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 44; i++) {
    vec2 c = (cell + 0.5 + (vec2(hash2(cell + 1.7), hash2(cell + 4.3)) - 0.5) * 0.5) * S;
    float t = dot(c - ro.xz, d) / hh;
    float u = dot(ro.xz + d * t - c, perp) / W + 0.5;
    float y = ro.y + rd.y * t;
    float row = floor(y / G);
    float fall = (0.7 + 1.6 * hash2(cell + 9.1)) * 3.0;
    float head = hash2(cell + 2.2) * 300.0 - uRain * fall / G;
    float L = 7.0 + 16.0 * hash2(cell + 5.5);
    float km = mod(row - head, L + 8.0 + 24.0 * hash2(cell + 6.6));
    float b = km < L ? pow(1.0 - km / L, 1.8) : 0.0;
    float rate = 1.0 + 3.0 * hash2(vec2(row, cell.x + 3.3));
    float gi = floor(hash2(vec2(row * 1.37 + floor(uFlick * rate) * 0.731, dot(cell, vec2(7.13, 13.71)))) * 64.0);
    vec2 auv = (vec2(mod(gi, 8.0), floor(gi / 8.0)) + vec2(clamp(u, 0.02, 0.98), fract(y / G))) / 8.0;
    float g = texture2D(uAtlas, auv).r;
    // A clear lane down the middle for the camera.
    float on = step(0.32, hash2(cell + 0.31)) * step(0.0, u) * step(u, 1.0) * step(0.15, t) * step(0.9, abs(c.x));
    float headK = 1.0 - step(1.0, km);
    vec3 gc = mix(vec3(0.12, 0.95, 0.42) * b, vec3(0.8, 1.0, 0.88) * 2.2, headK);
    acc += gc * g * on * exp(-t * 0.055);
    // The break carried on: a ring of light running away down the columns.
    // uPulseFill: how much of the column between trails it lights.
    acc += vec3(0.4, 1.0, 0.65) * g * on * uPulse * mix(uPulseFill, 1.0, 1.0 - step(L, km)) * exp(-pow((c.y - uPulseZ) * 1.3, 2.0)) * exp(-t * 0.04);
    if (tMax.x < tMax.y) { tMax.x += tDelta.x; cell.x += st.x; }
    else { tMax.y += tDelta.y; cell.y += st.y; }
  }
  // Straight down the rows crowd into less than a pixel: let it go dark.
  return acc * smoothstep(0.1, 0.38, length(rd.xz));
}

// One red column in the lane ahead: the thread from the capsule. It never
// runs dry, so it is there whenever the camera reaches it.
vec3 thread(vec3 ro, vec3 rd) {
  vec2 d = rd.xz;
  float hh = max(dot(d, d), 0.000001);
  vec2 c = uThread.xz;
  float t = dot(c - ro.xz, d) / hh;
  if (t < 0.15) return vec3(0.0);
  vec2 perp = normalize(vec2(-d.y, d.x));
  float u = dot(ro.xz + d * t - c, perp) / W + 0.5;
  if (u < 0.0 || u > 1.0) return vec3(0.0);
  float y = ro.y + rd.y * t;
  float row = floor(y / G);
  float km = mod(row - (10.7 - uRain * 2.6 / G), 34.0);
  float b = 0.25 + 0.75 * pow(1.0 - km / 34.0, 1.3);
  float gi = floor(hash2(vec2(row * 1.37 + floor(uFlick * 1.5) * 0.731, 91.7)) * 64.0);
  float g = texture2D(uAtlas, (vec2(mod(gi, 8.0), floor(gi / 8.0)) + vec2(clamp(u, 0.02, 0.98), fract(y / G))) / 8.0).r;
  vec3 c3 = km < 1.0 ? vec3(1.0, 0.8, 0.75) * 2.6 : vec3(1.0, 0.07, 0.05) * (0.3 + 1.6 * b);
  return c3 * g * exp(-t * 0.045);
}

void main() {
  vec2 uv = (2.0 * gl_FragCoord.xy - uRes) / uRes.y;
  float gt = tear(uv);
  mat3 cam = camBasis();
  vec3 ro = uCamPos;
  vec3 rd = normalize(cam * vec3(uv, uFocal));
  vec3 col = vec3(0.002, 0.004, 0.003);
  // Light far ahead, and a low green haze at eye level.
  float fwd = max(dot(rd, vec3(0.0, -0.05, 0.9987)), 0.0);
  col += vec3(0.05, 0.3, 0.15) * pow(fwd, 18.0) * uHorizon;
  col += vec3(0.4, 1.0, 0.7) * pow(fwd, 400.0) * uHorizon * 0.6;
  col += vec3(0.015, 0.07, 0.04) * exp(-abs(rd.y + 0.02) * 9.0);
  vec2 hd = uv - project(ro + vec3(0.0, -0.05, 0.9987) * 100.0, cam);
  col += vec3(0.3, 1.0, 0.6) * uHorizon * 0.06 * exp(-abs(hd.y) * 80.0) * exp(-abs(hd.x) * 1.2);
  col += rain(ro, rd) * uDim;
  col += thread(ro, rd) * uDim;
  vec3 outc = torn(grade(col, uv), gt);
  // Out of the white, cell by cell, the centre first.
  if (uWipe < 1.0) {
    float px = uRes.y / 24.0;
    vec2 cid = floor(gl_FragCoord.xy / px);
    vec2 cuv = fract(gl_FragCoord.xy / px);
    float r = length(((cid + 0.5) * px - 0.5 * uRes) / uRes.y);
    float thr = min(r * 0.62, 0.8) + hash2(cid + 0.5) * 0.2;
    float k = clamp((uWipe * 1.15 - thr) / 0.12, 0.0, 1.0);
    k = floor(k * 3.0 + 0.5) / 3.0;
    float gi = floor(hash2(cid + floor(uTime * 24.0) * 0.37) * 64.0);
    float g = texture2D(uAtlas, (vec2(mod(gi, 8.0), floor(gi / 8.0)) + clamp(cuv, 0.04, 0.96)) / 8.0).r;
    vec3 white = mix(vec3(1.0), vec3(0.55, 0.95, 0.72), smoothstep(0.1, 1.2, r));
    outc = k >= 1.0 ? outc : mix(white * (1.0 - 0.3 * g), outc + vec3(0.35, 1.0, 0.6) * g * 0.9, k);
  }
  gl_FragColor = vec4(outc, 1.0);
}
`;

  /* GL state, prepared while the boot plays. ------------------------------ */
  let gl = null;
  let glCanvas = null;
  let progs = null;
  let parallel = null;
  let buf = null;
  let atlas = null;
  let blank = null;
  let status = 'idle';
  let renderer = '';
  let current = null;
  let last = null;
  let pollTimer = 0;

  const compile = src => {
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, VERT);
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, COMMON + src);
    gl.compileShader(fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'p');
    gl.linkProgram(prog);
    return { prog, vs, fs, locs: Object.create(null) };
  };

  const loc = (p, name) => (name in p.locs ? p.locs[name] : (p.locs[name] = gl.getUniformLocation(p.prog, name)));
  const set = (p, name, v) => {
    const l = loc(p, name);
    if (l === null) return;
    if (typeof v === 'number') gl.uniform1f(l, v);
    else if (v.length === 2) gl.uniform2f(l, v[0], v[1]);
    else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]);
    else if (v.length === 9) gl.uniformMatrix3fv(l, false, mt(v));
  };

  // No mipmaps: the atlas is read inside branches, where mip levels can't
  // be trusted.
  const makeTexture = source => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return tex;
  };

  // Glyphs for the code world: eight by eight, white on black.
  const loadAtlas = async () => {
    try {
      await document.fonts?.load('500 46px "Geist Mono"');
    } catch {}
    await idle();
    if (!gl || gl.isContextLost()) return;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, 512, 512);
    x.fillStyle = '#fff';
    x.font = '500 46px "Geist Mono", ui-monospace, monospace';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (let i = 0; i < 64; i++) x.fillText(GLYPHS[(i * 7) % GLYPHS.length], (i % 8) * 64 + 32, Math.floor(i / 8) * 64 + 34);
    atlas = makeTexture(c);
  };

  const finalize = () => {
    if (status !== 'compiling') return status === 'ready';
    clearTimeout(pollTimer);
    for (const p of [progs.pill, progs.world]) {
      if (!gl.getProgramParameter(p.prog, gl.LINK_STATUS)) {
        console.warn('Neo cutscene shader:', gl.getShaderInfoLog(p.fs) || gl.getProgramInfoLog(p.prog));
        status = 'failed';
        return false;
      }
    }
    // A tiny draw with each program so the driver finishes its work now.
    glCanvas.width = 4;
    glCanvas.height = 4;
    gl.viewport(0, 0, 4, 4);
    for (const p of [progs.pill, progs.world]) {
      gl.useProgram(p.prog);
      set(p, 'uRes', [4, 4]);
      set(p, 'uFocal', 2);
      set(p, 'uCamPos', [0, 0, 5]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    status = 'ready';
    return true;
  };

  const poll = () => {
    if (status !== 'compiling') return;
    const done = !parallel || [progs.pill, progs.world].every(p => gl.getProgramParameter(p.prog, parallel.COMPLETION_STATUS_KHR));
    if (done) finalize();
    else pollTimer = setTimeout(poll, 120);
  };

  const prepare = () => {
    if (status !== 'idle') return;
    status = 'failed';
    try {
      glCanvas = document.createElement('canvas');
      glCanvas.className = 'cut-gl';
      gl = glCanvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: true
      });
      if (!gl) return;
      const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (!hp || hp.precision < 16) return;
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
      glCanvas.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        if (status !== 'disposed') status = 'failed';
        current?.skip('context-lost');
      });
      parallel = gl.getExtension('KHR_parallel_shader_compile');
      buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const px = document.createElement('canvas');
      px.width = 1;
      px.height = 1;
      blank = makeTexture(px);
      progs = { pill: compile(PILL), world: compile(WORLD) };
      status = 'compiling';
      pollTimer = setTimeout(poll, 60);
      loadAtlas();
    } catch (err) {
      console.warn('Neo cutscene:', err);
      status = 'failed';
    }
  };

  const dispose = () => {
    current?.skip('dispose');
    clearTimeout(pollTimer);
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    gl = null;
    progs = null;
    atlas = null;
    if (status !== 'idle') status = 'disposed';
  };

  // Tears: strongest as they hit, flickering as they fade.
  const glitchAt = (t, list) => {
    for (const [at, len] of list) {
      if (t >= at && t < at + len) {
        const n = Math.floor(t / 40);
        return { g: (1 - 0.7 * (t - at) / len) * (0.55 + 0.45 * hashf(n)), seed: n % 97 };
      }
    }
    return { g: 0, seed: 0 };
  };

  /* The capsule ----------------------------------------------------------- */
  const pillState = (t, P, aspect, look, glitches) => {
    const kIn = seg(t, P.a, P.b);
    const kB = seg(t, P.b, P.c);
    const kH = seg(t, P.c, P.d);
    const kX = seg(t, P.d, P.e);
    // A clock that stands still while everything holds.
    const ct = (t < P.c ? t : t < P.d ? P.c : t - (P.d - P.c)) / 1000;
    const tall = aspect < 0.8;
    // Slow at first when the camera starts on the shell.
    const turn = P.macro ? easeInOut(seg(t, P.a, P.c)) : easeOut(seg(t, P.a, P.c));
    const yaw = mix(2.1, 0, turn);
    const tilt = mix(0.5, tall ? Math.PI / 2 - 0.1 : 0.07, turn) + 0.02 * Math.sin(ct * 1.3);
    const R = mmul(ry(yaw), rz(tilt));
    const RT = mt(R);
    const core = [0, 0.035 * Math.sin(ct * 1.6), 0];

    // The halves part slowly, as if time had slowed.
    const open = quartOut(kX);
    const sep = 0.95 * open;
    const fwd = 0.25 * open;
    const halves = [-1, 1].map(side => {
      const M = mmul(ry(-side * 0.8 * open), mmul(rz(-side * 0.32 * open), RT));
      const o = mv(R, [side * sep, -0.06 * open * side, fwd]);
      return { M, P: [core[0] + o[0], core[1] + o[1], core[2] + o[2]] };
    });

    let glow;
    let expo;
    let rays;
    let swirl;
    if (t < P.b) {
      glow = 0.04 * kIn;
      // The seam blinks as the camera passes over it.
      if (P.macro) glow += 0.35 * Math.exp(-Math.pow((t - (P.macro[0] + 0.56 * (P.macro[1] - P.macro[0]))) / 140, 2));
      expo = 1;
      rays = 0;
      swirl = 0;
    } else if (t < P.c) {
      const beatK = Math.pow(Math.max(0, Math.sin(ct * TAU * 1.6)), 6);
      glow = 0.04 + easeIn(kB) + 0.35 * kB * beatK;
      expo = 1 + 0.12 * kB;
      rays = 0.35 * easeIn(kB);
      swirl = smooth(kB);
    } else if (t < P.d) {
      const rise = easeIn(seg(t, P.d - 140, P.d));
      glow = mix(1.04, 0.5, smooth(seg(t, P.c, P.c + 160))) + 1.1 * rise;
      // Held, the seam can't keep still.
      if (kH > 0.05 && kH < 0.85 && hashf(Math.floor(t / 60)) > 0.7) glow += 0.12;
      expo = mix(1.12, 0.72, smooth(seg(t, P.c, P.c + 150))) + 0.4 * rise;
      rays = 0.12;
      swirl = 0.8;
    } else {
      glow = 1.5 + 0.8 * easeOut(kX);
      expo = 1 + 0.12 * easeIn(kX);
      rays = 0.22 + 0.5 * easeOut(kX);
      swirl = 0;
    }
    const db = (P.c - P.b) / 1000;
    const swirlT = db * (0.3 * kB + 0.85 * kB * kB);
    const coreI = t >= P.d ? 3 * easeOut(seg(t, P.d, P.d + 200)) * (1 - 0.25 * kX) : 0;

    // The camera comes in close, shakes as it builds, stops, then pushes in
    // as the lens widens.
    const fit = tall ? 1 : Math.max(1, 0.93 / aspect);
    // While everything holds, the camera eases back as the lens closes in:
    // the capsule keeps its size and the code behind it swells.
    const dz = 1 + (P.dolly || 0) * easeInOut(kH);
    const D = (7.2 - 2.9 * easeOut(kIn) - 0.95 * easeInOut(kB) - 0.07 * smooth(kH) - 0.55 * easeOut(kX)) * fit * dz;
    const yawC = 0.55 - 0.37 * easeOut(kIn) - 0.18 * easeInOut(kB);
    const el = 0.3 - 0.2 * easeOut(kIn) - 0.08 * easeInOut(kB);
    const amp = t < P.c ? 0.022 * kB * kB : t < P.d ? 0 : 0.2 * kX * (1 - kX);
    const s = t / 1000;
    const shake = [amp * (Math.sin(s * 53) + 0.5 * Math.sin(s * 97)), amp * (Math.sin(s * 61 + 1) + 0.5 * Math.sin(s * 89)), 0];
    const cam = [D * Math.sin(yawC) * Math.cos(el) + shake[0] * 2, D * Math.sin(el) + shake[1] * 2, D * Math.cos(yawC) * Math.cos(el)];

    // First, low over the shell, gliding along it; then the pull back.
    let camPos = cam;
    let camTgt = shake;
    let focal = (2.3 - 0.75 * easeOut(kX)) * dz;
    let roll = 0.04 * (1 - kIn) - 0.06 * easeOut(kX);
    if (P.macro) {
      const [m0, m1, m2] = P.macro;
      const g = easeInOut(seg(t, m0, m1));
      const w = easeInOut(seg(t, m1, m2));
      const L = [mix(0.95, -0.5, g), 0.56, 0.6];
      const cw = mv(R, L);
      const aw = mv(R, [L[0] - 0.95, 0.12, 0.18]);
      camPos = cam.map((v, i) => mix(core[i] + cw[i], v, w));
      camTgt = shake.map((v, i) => mix(core[i] + aw[i], v, w));
      focal = mix(2.7, focal, w);
      roll = mix(0.03 + 0.12 * (1 - g), roll, w);
    }
    const tr = glitchAt(t, glitches);

    return {
      uTime: s,
      uClock: ct,
      uCode: smooth(P.macro ? seg(t, P.a, P.a + 900) : seg(t, P.a, P.b + 300)),
      uCodeCol: look.code,
      uGlitch: tr.g,
      uSeed: tr.seed,
      uCamPos: camPos,
      uCamTgt: camTgt,
      uFocal: focal,
      uRoll: roll,
      uExposure: expo,
      uGrain: 0.045,
      uFade: smooth(seg(t, P.a, P.a + 450)),
      uML: halves[0].M,
      uPL: halves[0].P,
      uMR: halves[1].M,
      uPR: halves[1].P,
      uCore: core,
      uBound: 1.15 + Math.hypot(sep, fwd, 0.1),
      uOpen: open,
      uGlow: glow,
      uCoreI: coreI,
      uColA: look.colA,
      uColB: look.colB,
      uLight: look.light,
      uSwirl: swirl,
      uSwirlT: swirlT,
      uBurst: t >= P.d ? seg(t, P.d, P.d + 700) : 0,
      uShock: t >= P.d + 20 ? seg(t, P.d + 20, P.d + 820) : 0,
      uRays: rays,
      uHaze: 0.2 + 0.8 * Math.min(glow, 1.5) / 1.5
    };
  };

  /* The code world --------------------------------------------------------- */
  // Integral of smoothstep, for clocks that ease from one rate to another.
  const smoothInt = x => (x <= 0 ? 0 : x >= 1 ? 0.5 + (x - 1) : x * x * x - 0.5 * x * x * x * x);

  // Where the red thread stands in the code world.
  const THREAD = [1.0, 10.9];

  // Seconds into the code world for each moment after the cut back, and the
  // rain's and the camera's travel from there to the white, integrated once
  // into tables so any moment can be drawn on its own.
  const STEP = 1 / 500;
  const clockCache = new WeakMap();
  const clocksFor = T => {
    let C = clockCache.get(T);
    if (C) return C;
    const at = ms => (ms - T.world) / 1000;
    C = { back: at(T.cut[1]), land: at(T.land), level: T.level.map(at), roll: T.roll.map(at), stop: at(T.stop), hit: at(T.hit) };
    const rainRate = s => (s < C.stop ? 1.5 : 1.5 * (1 - smooth(seg(s, C.stop, C.stop + 0.2))));
    const speed = s => (1.2 + 1.8 * smooth(seg(s, C.level[0], C.level[1])) + 7 * smooth(seg(s, C.level[1], C.roll[0] + 0.35)))
      * (1 - 0.985 * smooth(seg(s, C.stop, C.stop + 0.22)));
    const n = Math.ceil((C.hit - C.back) / STEP) + 1;
    C.rain = new Float64Array(n + 1);
    C.z = new Float64Array(n + 1);
    C.rain[0] = C.back - 0.94 * 0.3 * smoothInt((C.back - T.slow) / 0.3);
    C.z[0] = 30;
    for (let i = 1; i <= n; i++) {
      const m = C.back + (i - 0.5) * STEP;
      C.rain[i] = C.rain[i - 1] + rainRate(m) * STEP;
      C.z[i] = C.z[i - 1] + speed(m) * STEP;
    }
    clockCache.set(T, C);
    return C;
  };
  const sample = (C, arr, s) => {
    const x = clamp((s - C.back) / STEP, 0, arr.length - 1.001);
    const i = Math.floor(x);
    return arr[i] + (arr[i + 1] - arr[i]) * (x - i);
  };

  const worldState = (t, T, aspect) => {
    const s = Math.max(0, t - T.world) / 1000;
    const C = clocksFor(T);
    const ac = clamp(aspect, 0.65, 1);
    const tr = glitchAt(t, T.glitches);
    const base = {
      uTime: t / 1000,
      uExposure: 1,
      uGrain: 0.045,
      uFade: 1,
      uWipe: seg(s, 0, 0.7),
      uPulseFill: 1,
      uThread: [THREAD[0], 0, THREAD[1]],
      uGlitch: tr.g,
      uSeed: tr.seed
    };

    // Out of the white at speed, easing to a drift; then time nearly stops
    // beside the thread. The cut away hides the snap.
    if (s < C.back) {
      const k = clamp(s / 0.9, 0, 1);
      const slowK = smooth(seg(s, T.slow, T.slow + 0.3));
      const sw = 0.3 * smoothInt((s - T.slow) / 0.3);
      const rain = s - 0.94 * sw;
      const camT = s - 0.7 * sw;
      const x = 0.25 * Math.sin(s * 0.7);
      const z = 8.1 * (1 - Math.pow(1 - k, 4)) + 2.2 * camT;
      const pos = [x, 1.1 + 0.5 * (1 - easeOut(k)), z];
      // The camera turns to keep the thread in view as it passes.
      const follow = smooth(seg(s, 0.55, 1.0));
      const yaw = follow * clamp(Math.atan2(THREAD[0] - x, THREAD[1] - z), 0, 1.25);
      return {
        ...base,
        uCamPos: pos,
        uCamTgt: [x + 4 * Math.sin(yaw), pos[1] - 0.14 * (1 - k), z + 4 * Math.cos(yaw)],
        uFocal: mix(1.15, 1.75, easeOut(k)) * ac * (1 + 0.12 * slowK),
        uRoll: 0.16 * (1 - easeOut(k)) * Math.sin(s * 3 + 0.6) - 0.08 * follow,
        uRain: rain,
        uFlick: rain * 2.5,
        uDim: 1,
        uHorizon: 0.6 + 1.6 * (1 - easeOut(k)),
        uPulse: 2.2 * (1 - smooth(seg(s, 0.05, 1.0))),
        uPulseZ: 1.5 + 14 * s
      };
    }

    // Back in, diving: straight down through the columns, turning as it
    // falls, levelling out into a run down the lane with one full roll.
    // Then everything holds, and the lens pushes in on the light ahead.
    if (s < C.hit) {
      const rain = sample(C, C.rain, s);
      const z = sample(C, C.z, s);
      const dive = easeOut(seg(s, C.back, C.land));
      const lvl = smooth(seg(s, C.level[0], C.level[1]));
      const rush = smooth(seg(s, C.level[1], C.roll[0] + 0.35)) * (1 - smooth(seg(s, C.stop, C.stop + 0.3)));
      const hold = smooth(seg(s, C.stop, C.stop + 0.3));
      const push = smooth(seg(s, C.stop, C.hit));
      // Portrait screens see far more of the fall: tilt down less there.
      const dip = 0.8 + 0.35 * clamp((aspect - 0.6) / 0.6, 0, 1);
      const pitch = mix(-dip, -0.05, lvl);
      const yaw = 1.2 * (1 - easeOut(seg(s, C.back, C.level[1])));
      const cp = Math.cos(pitch);
      const pos = [0, 1.1 + 12.9 * (1 - dive), z];
      // Twice in the run a ring of light races on ahead; while everything
      // holds, one comes back down the lane to meet the camera.
      let pulse;
      let pz;
      const r1 = C.roll[0] - 0.1;
      const r2 = C.roll[0] + 0.7;
      const rs = C.stop + 0.15;
      if (s >= rs) {
        pulse = 2.6 * smooth(seg(s, rs, rs + 0.3));
        pz = z + 0.6 + 36 * (1 - Math.pow(seg(s, rs, C.hit), 1.6));
      } else {
        const r = s < r2 ? r1 : r2;
        pulse = 1.8 * smooth(seg(s, r, r + 0.1)) * (1 - smooth(seg(s, r + 0.45, r + 0.75)));
        pz = z + 1.5 + 26 * Math.max(0, s - r);
      }
      return {
        ...base,
        uCamPos: pos,
        uCamTgt: [4 * Math.sin(yaw) * cp, pos[1] + 4 * Math.sin(pitch), z + 4 * Math.cos(yaw) * cp],
        uFocal: mix(mix(mix(1.05, 1.6, lvl), 1.3, rush), mix(1.75, 2.15, push), hold) * ac,
        uRoll: TAU * smooth(seg(s, C.roll[0], C.roll[1])) + 0.1 * Math.sin(s * 2.3) * (1 - lvl),
        uRain: rain,
        uFlick: rain * 2.5,
        uDim: mix(1, 0.7, push),
        // The lens pushes in while everything holds, so the glow ahead would
        // fill the frame: it drops back and the mark carries the light.
        uHorizon: 0.6 + 0.6 * rush - 0.35 * hold,
        uPulse: pulse,
        uPulseZ: pz,
        uPulseFill: 0.08
      };
    }

    // White, then the title shot: a fresh stretch of the lane, the rain
    // falling again and the light of the hit running on ahead.
    const settle = smooth(seg(t, T.hit, T.title + 700));
    const rain = sample(C, C.rain, C.hit) + 1.2 * (s - C.hit);
    const z = 70 + 2.2 * (s - C.hit);
    const pos = [0, 1.1 + 0.15 * settle, z];
    return {
      ...base,
      uCamPos: pos,
      uCamTgt: [0, pos[1] + 0.06 * settle, z + 4],
      uFocal: 1.75 * ac,
      uRoll: 0,
      uRain: rain,
      uFlick: rain * 2.5,
      uDim: mix(1, 0.42, settle) * mix(1, 0.75, smooth(seg(t, T.settle, T.reveal))),
      uHorizon: 0.6,
      uPulse: 2 * (1 - smooth(seg(s, C.hit, C.hit + 1))),
      uPulseZ: z + 1.5 + 14 * (s - C.hit)
    };
  };

  /* Playback -------------------------------------------------------------- */
  // Pixel budgets per scene; they shrink if frames run long.
  const PIXELS = { pill: 1.8e6, world: 1.6e6 };

  const play = ({ host, mode, target, shots = [], mark = '', onStart, onReveal }) => {
    if (status === 'compiling') finalize();
    if (status !== 'ready' || !gl || gl.isContextLost()) return null;
    current?.skip('replaced');
    const blue = mode === 'blue';
    const T = blue ? BLUE : RED;
    const P = T.pill;
    const look = blue ? LOOK.blue : LOOK.red;

    const stage = document.createElement('div');
    stage.className = `cut is-${blue ? 'blue' : 'red'}`;
    stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML = '<div class="cut-insert"></div><div class="cut-flash"></div><div class="cut-title display"><span class="line"></span><span class="line line-accent"></span></div>'
      + '<div class="cut-bar is-top"></div><div class="cut-bar is-bottom"><p class="cut-caption"></p></div>';
    stage.prepend(glCanvas);
    host.append(stage);
    const flash = stage.querySelector('.cut-flash');
    // Neo's own screens, cut in for a beat; fetched now so they're ready.
    const insert = stage.querySelector('.cut-insert');
    const shotEls = blue ? [] : shots.slice(0, 3).map(url => {
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      img.src = url;
      img.decode?.().catch(() => {});
      insert.append(img);
      return img;
    });
    // Neo's mark, far down the lane while everything holds.
    let markEl = null;
    if (!blue && mark) {
      markEl = document.createElement('div');
      markEl.className = 'cut-mark';
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      img.src = mark;
      img.decode?.().catch(() => {});
      markEl.append(img);
      insert.after(markEl);
    }
    let lastMark = '';
    const caption = stage.querySelector('.cut-caption');
    const titleEl = stage.querySelector('.cut-title');
    const titleLines = [...titleEl.children];
    // The page's own title, so the one here can land exactly on it.
    const words = target ? [...target.querySelectorAll('.line')].map(l => l.textContent.trim()) : [];
    const lines = words.length === 2 ? words : ['Every film.', 'Zero noise.'];
    // Each character of the title, and when it locks.
    const flat = lines.flatMap((line, li) => [...line].map(ch => ({ ch, li })));
    flat.forEach((c, i) => {
      c.i = i;
      c.at = (T.title || 0) + 200 + i * 55 + hashf(i) * 260;
    });
    const lockedAt = Math.max(...flat.map(c => c.at));
    let titleMode = '';
    let widths = null;
    let lastFlare = '';
    let dy = null;
    let lastMove = '';

    // Boxes the width of the final letters, so the scramble can't change
    // the width of a line (katakana run wider than Latin).
    const buildChars = () => {
      titleLines.forEach(el => { el.textContent = ''; });
      for (const c of flat) {
        const span = document.createElement('span');
        span.className = 'ch';
        span.textContent = c.ch;
        titleLines[c.li].append(span);
        c.el = span;
      }
      if (!widths) widths = flat.map(c => c.el.getBoundingClientRect().width);
      flat.forEach((c, i) => { c.el.style.width = `${widths[i]}px`; });
    };

    const drawTitle = t => {
      // Once every letter has locked, plain text again for true kerning.
      const mode = t >= lockedAt + 140 ? 'plain' : 'chars';
      if (mode !== titleMode) {
        titleMode = mode;
        if (mode === 'plain') titleLines.forEach((el, i) => { el.textContent = lines[i]; });
        else buildChars();
      }
      if (mode === 'chars') {
        for (const c of flat) {
          let text = c.ch;
          let cls = 'ch';
          if (c.ch === ' ') text = ' ';
          else if (t < c.at) {
            text = GLYPHS[Math.floor(hashf(c.i * 31 + Math.floor(t / 70)) * GLYPHS.length)];
            cls = 'ch is-code';
          } else if (t < c.at + 160) cls = 'ch is-hit';
          if (c.el.textContent !== text) c.el.textContent = text;
          if (c.el.className !== cls) c.el.className = cls;
        }
      }
      // One flare as the last letter locks.
      const flare = (t >= lockedAt ? Math.max(0, 1 - (t - lockedAt) / 700) : 0).toFixed(3);
      if (flare !== lastFlare) {
        titleEl.style.setProperty('--flare', flare);
        lastFlare = flare;
      }
    };

    let t0 = performance.now();
    let held = null;
    let raf = 0;
    let started = false;
    let revealed = false;
    let finished = false;
    let phase = '';
    const budget = { ...PIXELS };
    let lastNow = 0;
    let avgDt = 0;
    let settle = 0;
    let lastCaption = '';
    let lastFlash = -1;
    let lastShot = 0;
    const stats = { pill: { frames: 0, ms: 0, long: 0, dts: [] }, world: { frames: 0, ms: 0, long: 0, dts: [] }, budget, sizes: {}, drops: [], renderer };
    let resolve;
    const done = new Promise(r => { resolve = r; });

    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      clearTimeout(watchdog);
      if (current === ctl) current = null;
      resolve();
    };
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      stage.classList.add('is-out');
      onReveal?.();
    };

    // Size the drawing buffer for the phase within its pixel budget.
    const fit = which => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      let w = innerWidth * dpr;
      let h = innerHeight * dpr;
      const cap = budget[which];
      if (w * h > cap) {
        const k = Math.sqrt(cap / (w * h));
        w *= k;
        h *= k;
      }
      w = Math.max(16, Math.round(w));
      h = Math.max(16, Math.round(h));
      if (glCanvas.width !== w || glCanvas.height !== h) {
        glCanvas.width = w;
        glCanvas.height = h;
        settle = 4;
      }
      stats.sizes[which] = `${w}x${h}`;
      return [w, h];
    };

    const drawGL = (which, prog, uniforms, texture) => {
      const [w, h] = fit(which);
      gl.viewport(0, 0, w, h);
      gl.useProgram(prog.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      if (texture) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform1i(loc(prog, 'uAtlas'), 0);
      }
      set(prog, 'uRes', [w, h]);
      for (const key in uniforms) set(prog, key, uniforms[key]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const typed = (line, since, t, ms = 34) => {
      if (t < since) return '';
      const n = Math.min(line.length, Math.floor((t - since) / ms) + 1);
      return `› ${line.slice(0, n)}`;
    };

    // Captions in the lower bar, one per beat, each typed out with time to
    // read it before the next. The facts are the page's own.
    const CAPTIONS = blue ? [] : [
      [P.b, 'Loading the story'],
      [P.c, 'Breaking the seal'],
      [T.world + 150, 'Entering the code'],
      [T.world + 1350, 'One and a half million films and series', 20],
      [T.cut[1] + 640, 'All of it, searchable offline', 24],
      [T.roll[0] - 450, 'A player that does what you ask', 24],
      [T.roll[0] + 900, 'Invite only. No ads or tracking', 24],
      [T.title, '']
    ];

    const render = t => {
      if (!started && t >= T.beat) {
        started = true;
        stage.classList.add('is-live', 'is-framed');
        onStart?.();
      }
      const aspect = innerWidth / Math.max(1, innerHeight);
      const next = t < P.e || blue ? 'pill' : 'world';
      if (next !== phase) {
        phase = next;
        settle = 4;
      }

      const away = !blue && t >= T.cut[0] && t < T.cut[1];
      if (phase === 'pill') {
        if (t >= P.a) drawGL('pill', progs.pill, pillState(Math.min(t, P.e), P, aspect, look, T.glitches), atlas || blank);
      } else if (!away) {
        drawGL('world', progs.world, worldState(t, T, aspect), atlas || blank);
      }

      // Away from the code world for a beat: Neo's own frames, hard cut, then
      // black. A frame that hasn't loaded stays black.
      if (!blue) {
        insert.classList.toggle('is-on', away);
        const idx = away ? Math.floor((t - T.cut[0]) / T.shot) : -1;
        shotEls.forEach((img, i) => {
          const on = i === idx && img.complete && img.naturalWidth > 0;
          if (img.classList.contains('is-on') !== on) img.classList.toggle('is-on', on);
          if (on) img.style.transform = `scale(${(1.08 - 0.08 * easeOut(seg(t, T.cut[0] + i * T.shot, T.cut[0] + (i + 1) * T.shot))).toFixed(4)})`;
        });
      }

      // The white of the break, clearing into the code world.
      let fl;
      if (t < P.e) fl = easeIn(seg(t, P.d + 400, P.e));
      else if (blue) fl = 1;
      // The code world clears the first white itself, cell by cell; the
      // second hits as the wave arrives and clears like a cut.
      else if (t < T.hit) fl = easeIn(seg(t, T.hit - 150, T.hit));
      else fl = 1 - easeOut(seg(t, T.hit, T.hit + 320));
      fl = Math.round(fl * 1000) / 1000;
      if (fl !== lastFlash) {
        flash.style.opacity = String(fl);
        lastFlash = fl;
      }

      // The mark comes up out of the distance while everything holds.
      if (markEl) {
        const on = t >= T.stop && t < T.hit;
        const o = on ? smooth(seg(t, T.stop + 150, T.stop + 550)).toFixed(3) : '0';
        const k = on ? (0.55 + 0.45 * easeOut(seg(t, T.stop, T.hit))).toFixed(4) : '0.55';
        const glow = on ? (0.35 + 0.65 * smooth(seg(t, T.stop + 300, T.hit))).toFixed(3) : '0';
        const key = `${o}|${k}|${glow}`;
        if (key !== lastMark) {
          lastMark = key;
          markEl.style.opacity = o;
          markEl.style.transform = `translate(-50%, -50%) scale(${k})`;
          markEl.style.setProperty('--glow', glow);
        }
      }

      // A hard cut costs a frame or two; don't let it cost the sharpness.
      if (!blue) {
        const shot = t < T.cut[0] ? 0 : t < T.cut[1] ? 1 : t < T.stop ? 2 : t < T.hit ? 3 : 4;
        if (shot !== lastShot) {
          lastShot = shot;
          settle = Math.max(settle, 6);
        }
      }

      // The title: decoded out of the rain, then moved onto the page's title.
      if (!blue) {
        const on = t >= T.title;
        stage.classList.toggle('is-titled', on);
        if (on) drawTitle(t);
        let move = '';
        if (on && t >= T.settle) {
          if (dy === null) {
            const r0 = titleEl.getBoundingClientRect();
            const r1 = target?.getBoundingClientRect();
            dy = r1 && r1.height ? Math.round(r1.top - r0.top) : 0;
          }
          move = `translateY(-50%) translateY(${dy}px)`;
        }
        if (move !== lastMove) {
          titleEl.style.transform = move;
          lastMove = move;
        }
      }

      let cap = '';
      if (blue) cap = typed('Fetching Neo Setup', P.b, t);
      else {
        const beat = CAPTIONS.filter(([at]) => t >= at).pop();
        if (beat && beat[1]) cap = typed(beat[1], beat[0], t, beat[2]);
      }
      // A tear scrambles the caption too.
      const tr = glitchAt(t, T.glitches);
      if (tr.g > 0.2 && cap) {
        cap = [...cap].map((ch, i) => (ch !== ' ' && i > 1 && hashf(i * 7 + tr.seed) < 0.45 ? GLYPHS[Math.floor(hashf(i + tr.seed * 13) * GLYPHS.length)] : ch)).join('');
      }
      if (cap !== lastCaption) {
        caption.textContent = cap;
        lastCaption = cap;
      }

      if (t >= T.reveal) reveal();
      if (t >= T.end) {
        ctl.endedBy = 'end';
        finish();
      }
    };

    const frame = now => {
      if (finished) return;
      raf = requestAnimationFrame(frame);
      const dt = lastNow ? now - lastNow : 16;
      lastNow = now;
      const t = held === null ? now - t0 : held;
      if (phase && held === null) {
        const s = stats[phase];
        s.frames += 1;
        s.ms += dt;
        if (s.dts.length < 14) s.dts.push(Math.round(dt));
        if (dt > 1000 / 45) s.long += 1;
        // Frames running long: draw fewer pixels.
        if (settle > 0) settle -= 1;
        else {
          // One slow frame shouldn't cost the rest of the scene its
          // sharpness: a frame can only add so much.
          const d = Math.min(dt, 34);
          avgDt = avgDt ? avgDt * 0.8 + d * 0.2 : d;
          if (avgDt > 24 && budget[phase] > 0.3e6) {
            budget[phase] = Math.max(0.3e6, budget[phase] * 0.7);
            stats.drops.push(`${phase}@${Math.round(t)}`);
            avgDt = 0;
            settle = 6;
          }
        }
      }
      try {
        render(t);
      } catch (err) {
        console.warn('Neo cutscene:', err);
        ctl.skip('error');
      }
    };

    const watchdog = setTimeout(() => ctl.skip('watchdog'), T.end + 2500);

    const ctl = {
      done,
      mode,
      startedAt: t0,
      stats,
      endedBy: null,
      // Esc, Skip or a click cuts straight to the page.
      skip(why = 'skip') {
        if (finished) return;
        ctl.endedBy = why;
        reveal();
        finish();
      },
      // For checks: freeze the picture at a moment, or let it run on.
      hold(ms) {
        if (finished) return;
        clearTimeout(watchdog);
        if (ms === null) {
          if (held !== null) t0 = performance.now() - held;
          held = null;
          lastNow = 0;
          return;
        }
        held = ms;
      },
      now() {
        return held === null ? performance.now() - t0 : held;
      }
    };
    current = ctl;
    last = ctl;
    raf = requestAnimationFrame(frame);
    return ctl;
  };

  window.neoCutscene = {
    prepare,
    play,
    dispose,
    supported: () => status === 'ready' || status === 'compiling',
    get current() { return current; },
    get last() { return last; },
    info: () => ({ status, renderer, parallel: Boolean(parallel), atlas: Boolean(atlas) })
  };
})();
