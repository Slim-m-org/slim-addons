import { capOf, paneBox, type Box, type Ramp } from '../world.ts';
import { BLUFF_Y, LOFT_Y, TOWER, WALL_H } from './layout.ts';

// Colours double as the kind of thing a box is, so the mesh builder knows what to draw.
export const KIND = {
  wall: 0x6a5744, lintel: 0x5a4a3a, roof: 0x4a4540, door: 0x35505f, slat: 0x8b6b45, gen: 0x57642a, plain: 0x777777, loft: 0x5f5a52, rail: 0x9a8a4a, ramp: 0x7a7468, stack: 0x6e7f8a,
  stone: 0x7d8088, fence: 0x66553f, boxA: 0xa34a3a, boxB: 0x3d6a86, pillar: 0xa9d4e6, crypt: 0x666a72, grave: 0x8f949c, pew: 0x70563b,
  tank: 0x5a6670, hull: 0x3b5568, tower: 0xd8d2c4, band: 0xb23a32, bluff: 0x7d8a96, pier: 0x6a5a4a, boulder: 0x6d7584,
} as const;

// A player can jump and then mantle a ledge, so anything between the height of a kerb and this can be stood on: solid props are one or the other.
export const TALL = 3;

type Rect = [number, number, number, number];
const box = (b: Box[], r: Rect, y0: number, y1: number, color: number, extra: Partial<Box> = {}): void => void b.push({ x0: r[0], x1: r[1], z0: r[2], z1: r[3], y0, y1, color, ...extra });
const at = (cx: number, cz: number, w: number, d: number): Rect => [cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2];

// A deck on the first level of a building: a slab, a rail along its open side and a ramp up at each end, all from one rectangle.
export interface Deck { slab: Rect; y: number; rail: 'x1' | 'x0'; ramps: Ramp[] }

const flight = (r: Rect, hiAt: number): Ramp => ({ x0: r[0], x1: r[1], z0: r[2], z1: r[3], axis: 'x', hiAt, yHi: LOFT_Y, yLo: 0, color: KIND.ramp });

export const DECKS: Deck[] = [
  { slab: [-12.45, -9.45, 11.25, 21.75], y: LOFT_Y, rail: 'x1', ramps: [flight([-9.45, -4.95, 11.25, 13.65], -9.45), flight([-9.45, -4.95, 19.35, 21.75], -9.45)] },
  { slab: [-12.45, -9.45, -21.75, -11.25], y: LOFT_Y, rail: 'x1', ramps: [flight([-9.45, -4.95, -21.75, -19.35], -9.45), flight([-9.45, -4.95, -13.65, -11.25], -9.45)] },
  { slab: [10.35, 12.45, -21.75, -11.25], y: LOFT_Y, rail: 'x0', ramps: [flight([5.85, 10.35, -21.75, -19.35], 10.35), flight([5.85, 10.35, -13.65, -11.25], 10.35)] },
];

export const RAMPS: Ramp[] = DECKS.flatMap((d) => d.ramps);

// The bluff in the churchyard and the pier on the quay: solid ground raised off the snow, each with a ramp up at both ends.
export const BLUFF: Rect = [-30.75, -21.75, -15, -9];
export const PIER: Rect = [20.25, 29.25, -5.25, 5.25];
export const PIER_H = 1.2;
const hill = (r: Rect, hiAt: number, axis: 'x' | 'z', y: number): Ramp => ({ x0: r[0], x1: r[1], z0: r[2], z1: r[3], axis, hiAt, yHi: y, yLo: 0, color: KIND.ramp });
export const GROUND_RAMPS: Ramp[] = [
  hill([-27.75, -25.95, -9, -4.5], -9, 'z', BLUFF_Y), hill([-21.75, -17.25, -13.35, -11.55], -21.75, 'x', BLUFF_Y),
  hill([15.75, 20.25, -0.9, 0.9], 20.25, 'x', PIER_H), hill([29.25, 31.7, -0.9, 0.9], 29.25, 'x', PIER_H),
];

export const CONTAINERS: Array<{ r: Rect; color: number }> = [
  { r: [15.75, 21.75, -13.5, -11.1], color: KIND.boxA }, { r: [24.75, 30.75, -13.5, -11.1], color: KIND.boxB },
  { r: [15.75, 21.75, 11.1, 13.5], color: KIND.boxB }, { r: [24.75, 30.75, 11.1, 13.5], color: KIND.boxA },
];
export const PILLARS: Array<[number, number]> = [[-7.5, -4.5], [7.5, -4.5], [-7.5, 4.5], [7.5, 4.5], [-16.5, -3], [-16.5, 3], [16.5, -18], [16.5, 18]];
export const CRYPTS: Rect[] = [[-27, -22.5, 3, 6], [-21, -16.5, 9, 12], [-30, -25.5, 13.5, 16.5], [-19.5, -15, -6, -3]];
export const GRAVES: Array<[number, number]> = [[-31.5, 1.5], [-31.5, 4.5], [-31.5, 7.5], [-28.5, 9], [-25.5, 9], [-22.5, 7.5], [-24, 12], [-19.5, 4.5], [-16.5, 7.5], [-16.5, 15], [-22.5, 18], [-27, 20]];
export const PEWS: Rect[] = [[-8.4, -5.4, -17.1, -16.5], [-3.6, -1.8, -17.1, -16.5], [-8.4, -5.4, -14.1, -13.5], [-3.6, -1.8, -14.1, -13.5]];
export const BOULDERS: Array<[number, number, number]> = [[-38, -10, 1.6], [-38, 12, 1.4], [38, -12, 1.5], [38, 10, 1.6], [-20, -29, 1.5], [18, 29, 1.6], [-8, 30, 1.4], [26, -29, 1.5]];

function lighthouse(b: Box[]): void {
  const h = TOWER.half;
  const t = 0.75;
  box(b, [-h, h, -h, -h + t], 0, 3.6, KIND.tower);
  box(b, [-h, -h + t, -h, h], 0, 3.6, KIND.tower);
  box(b, [h - t, h, -h, h], 0, 3.6, KIND.tower);
  box(b, [-h, -0.75, h - t, h], 0, 3.6, KIND.tower);
  box(b, [0.75, h, h - t, h], 0, 3.6, KIND.tower);
  box(b, [-0.75, 0.75, h - t, h], 2.4, 3.6, KIND.tower);
  box(b, [-h, h, -h, h], 3.6, 4.0, KIND.band);
  box(b, [-1.8, 1.8, -1.8, 1.8], 4.0, 15, KIND.tower, { hidden: true });
  b.push(paneBox(-h, h, -h, h, 3.1));
}

// A prop nobody is meant to stand on: solid, with a pane over its top.
const prop = (b: Box[], r: Rect, y1: number, color: number, extra: Partial<Box> = {}, y0 = 0): void => {
  box(b, r, y0, y1, color, extra);
  b.push(capOf(b[b.length - 1]));
};

const END_GAP = 0.45;

function rails(b: Box[]): void {
  for (const d of DECKS) {
    const [x0, x1, z0, z1] = d.slab;
    const edge = d.rail === 'x1' ? x1 : x0;
    const flank = d.ramps.map((r) => [r.z0, r.z1]).sort((p, q) => p[0] - q[0]);
    box(b, [edge - 0.03, edge + 0.03, flank[0][1], flank[1][0]], d.y, d.y + 1, KIND.rail, { open: true });
    // The end rails stop short of the side a ramp comes up on, so no rail stands in its headroom.
    const [from, to] = d.rail === 'x1' ? [x0, x1 - END_GAP] : [x0 + END_GAP, x1];
    for (const z of [z0, z1]) box(b, [from, to, z - 0.03, z + 0.03], d.y, d.y + 1, KIND.rail, { open: true });
  }
}

export function buildTown(b: Box[]): void {
  for (const d of DECKS) box(b, d.slab, d.y - 0.2, d.y, KIND.loft);
  rails(b);
  lighthouse(b);
  box(b, BLUFF, 0, BLUFF_Y, KIND.bluff);
  box(b, PIER, 0, PIER_H, KIND.pier);
  for (const c of CONTAINERS) prop(b, c.r, TALL, c.color);
  for (const [x, z] of PILLARS) prop(b, at(x, z, 1.5, 1.5), TALL, KIND.pillar);
  for (const r of CRYPTS) prop(b, r, TALL + 1.6, KIND.crypt);
  for (const [x, z] of GRAVES) box(b, at(x, z, 0.7, 0.3), 0, 0.5, KIND.grave);
  for (const r of PEWS) box(b, r, 0, 0.5, KIND.pew);
  prop(b, [-2.25, 0.45, 16.8, 20.4], TALL, KIND.hull);
  prop(b, [10.5, 12.45, 16.5, 21], TALL, KIND.gen);
  for (const [x, z] of [[4.5, 18], [8.25, 15]]) prop(b, at(x, z, 1.5, 1.5), TALL + 0.4, KIND.tank);
  for (const [x, z] of [[2.25, -17.25]]) prop(b, at(x, z, 1.5, 1.5), TALL, KIND.stack);
  for (const [x, z, s] of BOULDERS) prop(b, at(x, z, s, s), TALL, KIND.boulder, { hidden: true }, -1);
}

export const ROOFS: Rect[] = [[-13.05, 0.9, 8.1, 24.9], [0.6, 13.05, 8.1, 24.9], [-13.05, -0.6, -24.9, -8.1], [-0.9, 13.05, -24.9, -8.1]];
export const roofBoxes = (b: Box[]): void => {
  for (const r of ROOFS) {
    box(b, r, WALL_H, WALL_H + 0.3, KIND.roof);
    b.push(capOf(b[b.length - 1], 1));
  }
};
export { box, at };
