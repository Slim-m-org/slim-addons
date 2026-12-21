import { Color, type BufferGeometry } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { GeoBuilder } from './geo.ts';

const WOOD = [0x8a6240, 0x75502f, 0x9a7048, 0x664528];
const PAINTED = [0x2f6f6a, 0x8f3a30, 0xb08a3c];
const CORE = 0x2b2119;
const BEAM = 0x3d2c1e;
const RED = 0xb8382c;
const WHITE = 0xd9d2c0;

// A street closed off with doors and floorboards: solid all the way through, like the box it stands for, with crossed braces and a striped rail that says it can be opened.
export function barricade(sx: number, sy: number, sz: number, seed: number): BufferGeometry {
  const g = new GeoBuilder();
  const rnd = mulberry32(seed);
  const along = sx >= sz;
  const half = (along ? sx : sz) / 2;
  const deep = (along ? sz : sx) / 2;
  const put = (a0: number, a1: number, y0: number, y1: number, d0: number, d1: number, color: number, cut = 0): void => {
    const b = [y0 - sy / 2, y1 - sy / 2];
    const make = cut > 0 ? g.block.bind(g) : (...a: Parameters<GeoBuilder['box']>) => g.box(...a);
    if (along) make(a0, b[0], d0, a1, b[1], d1, color, cut);
    else make(d0, b[0], a0, d1, b[1], a1, color, cut);
  };
  put(-half, half, 0, sy - 0.35, -deep * 0.6, deep * 0.6, CORE);
  for (const side of [-1, 1]) {
    const face = (from: number, to: number): [number, number] => (side < 0 ? [-to, -from] : [from, to]);
    for (let a = -half; a < half - 0.05;) {
      const wide = Math.min(half - a, 0.28 + rnd() * 0.3);
      const color = rnd() < 0.16 ? PAINTED[Math.floor(rnd() * PAINTED.length)] : WOOD[Math.floor(rnd() * WOOD.length)];
      put(a + 0.012, a + wide - 0.012, rnd() * 0.06, sy - rnd() * 0.34, ...face(deep * 0.6, deep * (0.82 + rnd() * 0.16)), color, 0.012);
      a += wide;
    }
    for (const y of [0.35, sy - 0.62]) put(-half, half, y, y + 0.15, ...face(deep, deep + 0.04), BEAM, 0.01);
    const stripes = Math.max(2, Math.round((half * 2) / 0.55));
    const step = (half * 2) / stripes;
    for (let i = 0; i < stripes; i++) put(-half + i * step, -half + (i + 1) * step, 1.02, 1.22, ...face(deep, deep + 0.05), i % 2 ? WHITE : RED);
    const lo = -half + 0.2;
    const hi = half - 0.2;
    const d = face(deep, deep + 0.035);
    const brace = (y0: number, y1: number): void => {
      const dx = hi - lo;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      const n = [-dy / len, dx / len];
      const w = 0.06;
      const pts = [[lo + n[0] * w, y0 + n[1] * w], [hi + n[0] * w, y1 + n[1] * w], [hi - n[0] * w, y1 - n[1] * w], [lo - n[0] * w, y0 - n[1] * w]];
      const at = (q: number[], dd: number): number[] => (along ? [q[0], q[1] - sy / 2, dd] : [dd, q[1] - sy / 2, q[0]]);
      g.inside = at([(lo + hi) / 2, (y0 + y1) / 2], (d[0] + d[1]) / 2);
      const c = new Color(BEAM);
      g.quad(at(pts[0], d[1]), at(pts[1], d[1]), at(pts[2], d[1]), at(pts[3], d[1]), c.clone().multiplyScalar(1.1));
      for (let k = 0; k < 4; k++) g.quad(at(pts[k], d[0]), at(pts[(k + 1) % 4], d[0]), at(pts[(k + 1) % 4], d[1]), at(pts[k], d[1]), c);
      g.inside = null;
    };
    if (half > 0.8) {
      brace(0.45, sy - 0.75);
    }
    for (const y of [0.42, sy - 0.55]) for (const a of [lo, hi]) put(a - 0.035, a + 0.035, y - 0.035, y + 0.035, ...face(deep + 0.03, deep + 0.05), 0x1c1a19);
  }
  return g.build();
}

const GREY = [0x6f6252, 0x5d5246, 0x7a6a55, 0x4f463c];
const GRAIN = 0x2c241c;
const NAIL = 0x1c1a19;
const FRESH = 0xb59a70;

// One board nailed across a window: weathered, with a ragged end or two, nail heads, grain, and every third one cracked through and sagging.
export function plankGeometry(w: number, h: number, t: number, seed: number): BufferGeometry {
  const g = new GeoBuilder();
  const rnd = mulberry32(seed * 7919 + 13);
  const color = GREY[Math.floor(rnd() * GREY.length)];
  const cut = [rnd() * 0.1, rnd() * 0.1];
  const x0 = -w / 2 + cut[0];
  const x1 = w / 2 - cut[1];
  const front = t / 2;
  const piece = (a: number, b: number, drop: number): void => {
    g.box(a, -h / 2 + drop, -front, b, h / 2 + drop * 0.5, front, color, 0);
    g.box(a, -h * 0.2 + drop, front, b, -h * 0.2 + 0.012 + drop, front + 0.004, GRAIN, 0);
    g.box(a, h * 0.18 + drop, front, b, h * 0.18 + 0.01 + drop, front + 0.004, GRAIN, 0);
  };
  if (seed % 3 === 0) {
    const at = x0 + (x1 - x0) * (0.35 + rnd() * 0.3);
    piece(x0, at - 0.015, 0);
    piece(at + 0.015, x1, -0.03);
    g.box(at - 0.02, -h / 2 - 0.02, front * 0.4, at + 0.02, -h * 0.1, front + 0.005, FRESH, 0);
  } else piece(x0, x1, 0);
  for (const end of [-1, 1]) {
    const x = end < 0 ? x0 : x1;
    g.tri([x, -h / 2, -front], [x, h / 2, -front], [x + end * (0.05 + rnd() * 0.07), h * (0.1 - rnd() * 0.5), -front * 0.2], new Color(FRESH));
    g.box(x - end * 0.11 - 0.02, -0.02, front, x - end * 0.11 + 0.02, 0.02, front + 0.02, NAIL, 0);
  }
  return g.build();
}
