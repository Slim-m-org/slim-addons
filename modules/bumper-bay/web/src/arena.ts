import * as C from './consts.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

export interface Rock { x: number; y: number; r: number }

export interface Arena {
  id: number;
  name: string;
  blurb: string;
  // An old shape kept only so a room led by an older page still draws and plays it; the lobby never offers it.
  legacy?: boolean;
  // The page generation that first knew this id, and the id an older page can draw in its place; a room plays it only when every page is new enough.
  gen?: number;
  older?: number;
  // The map a retired shape was replaced by, so a setting that names the old one means the new one.
  newer?: number;
  // The shape moves with the tide, so the water cannot swell back after a round without sliding away from the boats.
  noSwell?: boolean;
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

// A point a fraction p of the way round a rectangle with the given half sides, starting at the middle of its right side.
function onRect(hw: number, hh: number, p: number): [number, number] {
  const perim = 4 * (hw + hh);
  let d = ((p * perim + hh) % perim + perim) % perim;
  if (d < 2 * hh) return [hw, -hh + d];
  d -= 2 * hh;
  if (d < 2 * hw) return [hw - d, hh];
  d -= 2 * hw;
  if (d < 2 * hh) return [-hw, hh - d];
  return [-hw + (d - 2 * hh), -hh];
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

export const CROSS_ARM = 16.6;
export const CROSS_W = 6.4;
// The four arms shorten and thin with the tide, and their ends round off until the cross is a pill-shaped blob; at the end they close to nothing.
export function crossDims(ring: number): [number, number, number] {
  const k = ring / C.R0;
  const close = Math.min(1, k / 0.5);
  const l = CROSS_ARM * k * close;
  const w = CROSS_W * (0.62 + 0.38 * k) * close;
  const r = Math.min(w, l, 2.4 + (1 - k) * 2.4);
  return [l, w, r];
}

export const POOL_C = 9.8;
export const POOL_R = 9.0;
export const POOL_NECK = 5.0;
// The two pools drift together as the tide drops until they are one pool, so the round always ends in one shared place.
export const poolC = (ring: number): number => POOL_C * (ring / C.R0);
export const poolR = (ring: number): number => POOL_R * (0.62 + 0.38 * (ring / C.R0)) * Math.min(1, ring / (0.5 * C.R0));
// The tide fraction at which the two pools touch, and the one at which the neck starts to narrow.
export const POOL_TOUCH = (POOL_R * 0.62) / (POOL_C - POOL_R * 0.38);
export const POOL_NECK_FROM = 0.96;
// The neck narrows with the tide and is gone exactly when the pools meet, so nobody is ever cut off, in any mode.
export const poolNeck = (ring: number): number => POOL_NECK * clamp((ring / C.R0 - POOL_TOUCH) / (POOL_NECK_FROM - POOL_TOUCH), 0, 1);

export const RIVER_BANK_R = 3.6;
export const RIVER_PUSH = 5;
// Seats sit on a rectangle the same distance inside the bank all the way round, so none starts nearer the drop.
export const RIVER_SEAT_W = 12.4;
export const RIVER_SEAT_H = 6.2;
export const RIVER_SWING = 3.4;
export const riverHalf = (ring: number): [number, number] => {
  const k = ring / C.R0;
  return [16.8 * k * Math.min(1, k / 0.5), 10.6 * (0.5 + 0.5 * k) * Math.min(1, k / 0.5)];
};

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
  id: 2, legacy: true, newer: 6, name: 'Crossroads', blurb: 'Two narrow planks cross over a post. The arms shorten as the tide drops.',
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
  id: 3, legacy: true, newer: 7, name: 'Rapids', blurb: 'A wide river with rocks. The current swings one way, then the other.',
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
  id: 4, legacy: true, newer: 8, name: 'Twin isles', blurb: 'Two islands joined by a plank that gives way after a few seconds.',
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

// Four arms a boat can line up a run along, no post in the way, so the middle is where everything meets.
const crossroads2: Arena = {
  id: 6, gen: 1, older: 2, name: 'Crossroads', blurb: 'Four wide arms meet in an open middle. The arms shorten and round off as the tide drops.',
  half: [18.8, 18.8], minFrac: 0.62, endFrac: 0.45, rocks: [],
  hills: [[0, 0], [8.4, 0], [0, 8.4], [-8.4, 0], [0, -8.4]],
  sdf(x, y, _t, ring) {
    const [l, w, r] = crossDims(ring);
    return Math.max(rounded(x, y, l, w, r), rounded(x, y, w, l, r));
  },
  flow: () => NO_FLOW,
  spawn(i, n) {
    const arm = (n <= 4 ? [0, 2, 1, 3] : [0, 1, 2, 3])[i % 4];
    const half = i < 4 ? -1 : 1;
    const side = n <= 4 ? 0 : half;
    const a = (arm * Math.PI) / 2;
    const dist = 10.4;
    const lat = side * 2.3;
    const x = Math.cos(a) * dist - Math.sin(a) * lat;
    const y = Math.sin(a) * dist + Math.cos(a) * lat;
    return [x, y, facing(x, y)];
  },
};

// A river with a still middle: the water runs one way on the north bank and the other on the south, and swings.
const rapids2: Arena = {
  id: 7, gen: 1, older: 3, name: 'Rapids', blurb: 'A wide river with a few rocks. The banks run opposite ways and swing; the middle is still.',
  half: [18.4, 12.2], minFrac: 0.62, endFrac: 0.48,
  rocks: [{ x: -5, y: -3.2, r: 1.2 }, { x: 5, y: 3.2, r: 1.2 }, { x: 5, y: -3.2, r: 1.2 }, { x: -5, y: 3.2, r: 1.2 }],
  hills: [[0, 0], [-9, 0], [9, 0]],
  sdf(x, y, _t, ring) {
    const [hw, hh] = riverHalf(ring);
    return rounded(x, y, hw, hh, Math.min(RIVER_BANK_R, hh, hw));
  },
  flow: (_x, y, t) => [Math.sin(t / RIVER_SWING) * RIVER_PUSH * clamp(y / 8, -1, 1), 0],
  spawn(i, n, off) {
    const p = (off / (Math.PI * 2) + i / n) % 1;
    const [x, y] = onRect(RIVER_SEAT_W, RIVER_SEAT_H, p);
    return [x, y, facing(x, y)];
  },
};


// Two pools joined by a neck wide enough to fight on; the neck closes as the pools slide together into one.
const twin2: Arena = {
  id: 8, gen: 2, older: 4, noSwell: true, name: 'Twin isles', blurb: 'Two pools joined by a wide neck that closes. The pools drift together as the tide drops.',
  half: [POOL_C + POOL_R + 1.2, POOL_R + 1.8], minFrac: 0.62, endFrac: 0.45, rocks: [],
  hills: [[-7.8, 0], [7.8, 0]],
  sdf(x, y, _t, ring) {
    const c = poolC(ring);
    const r = poolR(ring);
    const left = r - Math.hypot(x + c, y);
    const right = r - Math.hypot(x - c, y);
    const b = poolNeck(ring);
    const neck = b > 0.05 ? Math.min(c - Math.abs(x), b - Math.abs(y)) : -1;
    return Math.max(left, right, neck);
  },
  flow: () => NO_FLOW,
  spawn(i, n, off) {
    const half = Math.ceil(n / 2);
    const side = i < half ? -1 : 1;
    const idx = side < 0 ? i : i - half;
    const m = side < 0 ? half : n - half;
    const a = off + (idx / Math.max(1, m)) * Math.PI * 2;
    const x = side * (POOL_C - 1) + Math.cos(a) * (m > 1 ? 3 : 0);
    const y = Math.sin(a) * (m > 1 ? 3 : 0);
    return [x, y, facing(x, y)];
  },
};

// What the lobby offers and Random draws from, in the order it lists them.
export const ARENAS: Arena[] = [pond, whirlpool, crossroads2, rapids2, twin2];
// Every map this page can draw and play, the retired shapes included.
export const ALL_ARENAS: Arena[] = [...ARENAS, crossroads, rapids, twin];
const EVERY = ALL_ARENAS;
// The page's own id for a map it can name; an id it cannot is a newer map than this page knows.
export const knownArena = (id: number): boolean => EVERY.some((a) => a.id === id);
export const arenaById = (id: number): Arena => EVERY.find((a) => a.id === id) ?? pond;
// The newest arena set this page can draw; it rides on every input message so the host knows what each page can show.
export const ARENA_GEN = 2;
// The id a room whose oldest page knows only `gen` may play in place of `id`, following each map back to the one it replaced.
export function playableId(id: number, gen: number): number {
  const a = arenaById(id);
  return (a.gen ?? 0) <= gen ? a.id : playableId(a.older ?? 0, gen);
}
// The newest map that stands in for this one, for a setting that was made when the retired shape was on offer.
export const newestId = (id: number): number => { const a = arenaById(id); return a.newer !== undefined && knownArena(a.newer) ? newestId(a.newer) : a.id; };
// What to call a map this page has no entry for, which only a newer host can send.
export const arenaName = (id: number): string => (knownArena(id) ? arenaById(id).name : 'Newer map');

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
