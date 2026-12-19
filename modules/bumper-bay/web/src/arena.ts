import * as C from './consts.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

export interface Rock { x: number; y: number; r: number }

export interface Arena {
  id: number;
  name: string;
  blurb: string;
  // Half the width and height the camera must show.
  half: [number, number];
  // The water drains to these fractions of its full size, then collapses.
  minFrac: number;
  endFrac: number;
  rocks: Rock[];
  hills: Array<[number, number]>;
  // Positive inside the water, negative outside; `ring` is the drain radius of the classic pond.
  sdf(x: number, y: number, t: number, ring: number): number;
  // The current under the boats, as an acceleration.
  flow(x: number, y: number, t: number): [number, number];
  spawn(i: number, n: number, off: number): [number, number, number];
}

const facing = (x: number, y: number): number => Math.atan2(-y, -x);
const NO_FLOW: [number, number] = [0, 0];

function rounded(x: number, y: number, hw: number, hh: number, r: number): number {
  const qx = Math.abs(x) - (hw - r);
  const qy = Math.abs(y) - (hh - r);
  return -(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r);
}

export const WHIRL_HOLE = 3.4;
export const TWIN_C = 9.2;
export const TWIN_BRIDGE_AT = 14;
export const TWIN_BRIDGE_GONE = 26;
export const TWIN_BRIDGE_W = 2.4;

export const twinBridge = (t: number): number => clamp(TWIN_BRIDGE_W * (1 - (t - TWIN_BRIDGE_AT) / (TWIN_BRIDGE_GONE - TWIN_BRIDGE_AT)), 0, TWIN_BRIDGE_W);
// Each island drains with the water and, once the final collapse starts, shrinks to nothing so the round always ends.
export const twinR = (ring: number): number => 6.6 * (0.62 + 0.38 * (ring / C.R0)) * Math.min(1, ring / (0.5 * C.R0));
export const plusHalf = (ring: number): [number, number] => [16 * (ring / C.R0), 4.9 * (0.55 + 0.45 * (ring / C.R0))];
export const rapidsHalf = (ring: number): [number, number] => [16.5 * (ring / C.R0), 10.4 * (ring / C.R0)];
export const whirlR = (ring: number): number => 16 * (ring / C.R0);

const pond: Arena = {
  id: 0, name: 'Pond', blurb: 'The classic round pond. It drains from the edges.',
  half: [C.R0 + 1.9, C.R0 + 1.9], minFrac: 6.5 / C.R0, endFrac: 3.4 / C.R0, rocks: [],
  hills: [[0, 0], [6.2, 0], [0, 6.2], [-6.2, 0], [0, -6.2]],
  sdf: (x, y, _t, ring) => ring - Math.hypot(x, y),
  flow: () => NO_FLOW,
  spawn(i, n, off) {
    const a = off + (i / n) * Math.PI * 2;
    const x = Math.cos(a) * C.R0 * 0.58;
    const y = Math.sin(a) * C.R0 * 0.58;
    return [x, y, facing(x, y)];
  },
};

const whirlpool: Arena = {
  id: 1, name: 'Whirlpool', blurb: 'A drain in the middle swallows boats, and the current swirls around it.',
  half: [18, 18], minFrac: 0.7, endFrac: 0.55, rocks: [],
  hills: [[8.8, 0], [0, 8.8], [-8.8, 0], [0, -8.8]],
  sdf: (x, y, _t, ring) => Math.min(whirlR(ring) - Math.hypot(x, y), Math.hypot(x, y) - WHIRL_HOLE),
  flow(x, y) {
    const d = Math.hypot(x, y) || 1;
    const k = clamp(1 - (d - WHIRL_HOLE) / 14, 0, 1);
    return [(-y / d) * 4.6 * k - (x / d) * 2.6 * k, (x / d) * 4.6 * k - (y / d) * 2.6 * k];
  },
  spawn(i, n, off) {
    const a = off + (i / n) * Math.PI * 2;
    const x = Math.cos(a) * 10.4;
    const y = Math.sin(a) * 10.4;
    return [x, y, facing(x, y)];
  },
};

const crossroads: Arena = {
  id: 2, name: 'Crossroads', blurb: 'Two narrow planks cross over a post. The arms shorten as the tide drops.',
  half: [18, 18], minFrac: 0.62, endFrac: 0.45, rocks: [{ x: 0, y: 0, r: 1.8 }],
  hills: [[7.4, 0], [0, 7.4], [-7.4, 0], [0, -7.4]],
  sdf(x, y, _t, ring) {
    const [l, w] = plusHalf(ring);
    return Math.max(Math.min(l - Math.abs(x), w - Math.abs(y)), Math.min(l - Math.abs(y), w - Math.abs(x)));
  },
  flow: () => NO_FLOW,
  spawn(i) {
    const arm = i % 4;
    const dist = i < 4 ? 11 : 6.6;
    const a = (arm * Math.PI) / 2;
    const x = Math.cos(a) * dist;
    const y = Math.sin(a) * dist;
    return [x, y, facing(x, y)];
  },
};

const rapids: Arena = {
  id: 3, name: 'Rapids', blurb: 'A wide river with rocks. The current swings one way, then the other.',
  half: [18.4, 12.2], minFrac: 0.62, endFrac: 0.48,
  rocks: [{ x: -4, y: -1.8, r: 1.4 }, { x: 3.6, y: 1.6, r: 1.4 }, { x: 0.4, y: -2.2, r: 1.1 }],
  hills: [[0, 0], [-9, 0], [9, 0]],
  sdf(x, y, _t, ring) {
    const [hw, hh] = rapidsHalf(ring);
    return rounded(x, y, hw, hh, 3.2);
  },
  flow: (_x, _y, t) => [Math.sin(t / 3.2) * 5.4, 0],
  spawn(i, n, off) {
    const a = off + (i / n) * Math.PI * 2;
    const x = Math.cos(a) * 11;
    const y = Math.sin(a) * 5.4;
    return [x, y, facing(x, y)];
  },
};

const twin: Arena = {
  id: 4, name: 'Twin isles', blurb: 'Two islands joined by a plank that gives way after a few seconds.',
  half: [TWIN_C + 8.2, 9], minFrac: 0.66, endFrac: 0.5, rocks: [],
  hills: [[-TWIN_C, 0], [TWIN_C, 0]],
  sdf(x, y, t, ring) {
    const r = twinR(ring);
    const left = r - Math.hypot(x + TWIN_C, y);
    const right = r - Math.hypot(x - TWIN_C, y);
    const b = twinBridge(t);
    const bridge = b > 0.05 ? Math.min(TWIN_C - Math.abs(x), b - Math.abs(y)) : -1;
    return Math.max(left, right, bridge);
  },
  flow: () => NO_FLOW,
  spawn(i, n, off) {
    const half = Math.ceil(n / 2);
    const side = i < half ? -1 : 1;
    const idx = side < 0 ? i : i - half;
    const m = side < 0 ? half : n - half;
    const a = off + (idx / Math.max(1, m)) * Math.PI * 2;
    const x = side * TWIN_C + Math.cos(a) * (m > 1 ? 3.6 : 0);
    const y = Math.sin(a) * (m > 1 ? 3.6 : 0);
    return [x, y, facing(x, y)];
  },
};

export const ARENAS: Arena[] = [pond, whirlpool, crossroads, rapids, twin];
export const arenaById = (id: number): Arena => ARENAS[id] ?? pond;

export function hillAt(arena: Arena, t: number): [number, number] {
  return arena.hills[Math.floor(Math.max(0, t) / C.HILL_MOVE) % arena.hills.length];
}

// The way out of the water, found by sampling, so every shape needs only its distance function.
export function inward(arena: Arena, x: number, y: number, t: number, ring: number): [number, number] {
  const e = 0.05;
  const gx = arena.sdf(x + e, y, t, ring) - arena.sdf(x - e, y, t, ring);
  const gy = arena.sdf(x, y + e, t, ring) - arena.sdf(x, y - e, t, ring);
  const l = Math.hypot(gx, gy);
  return l < 1e-9 ? [-x / (Math.hypot(x, y) || 1), -y / (Math.hypot(x, y) || 1)] : [gx / l, gy / l];
}
