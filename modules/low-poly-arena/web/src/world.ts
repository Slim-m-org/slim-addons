import { MATCH_MS, SCORE_LIMIT } from './consts.ts';
import { RIFLE, SHOTGUN } from './combat.ts';
import type { ForestProps } from './forest.ts';
import type { Terrain } from './terrain.ts';
import { arenaLayout } from './arenalayout.ts';

export interface Box {
  x0: number; y0: number; z0: number;
  x1: number; y1: number; z1: number;
  color: number;
  // A stair of a ramp: solid for physics, not drawn (the wedge is).
  ramp?: boolean;
  // Solid, but drawn by something else or not at all.
  hidden?: boolean;
  // Solid to a body, but made of bars: shots and sight pass through.
  open?: boolean;
  // Solid to a body only: a thrown grenade goes through as well.
  pane?: boolean;
  // In the way of people only: foes climb through a window that a player may not leave by.
  people?: boolean;
  // A door or a board that a mode can open: it blocks only while its gate is shut, and `slat` counts boards from the bottom.
  gate?: number;
  slat?: number;
  // What a mapkit part made this for, so a renderer or footstep can dispatch on it; local only, never on the wire and not in the world hash.
  tag?: string;
}

// What a map with doors and boards keeps up to date from the host's frames.
export interface LiveGates {
  doors: number;
  boards: number[];
  apply(doors: number, boards: number[]): void;
}

export interface Ramp {
  // Footprint, and which way it rises: the high end is at `hi`.
  x0: number; z0: number; x1: number; z1: number;
  axis: 'x' | 'z';
  hiAt: number;
  yHi: number;
  yLo: number;
  color: number;
}

// A cable to ride, from its high end to its low end.
export interface Zipline { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }

export interface Spawn { x: number; y: number; z: number; yaw: number }
export interface PickupDef { kind: 0 | 1; x: number; y: number; z: number }

export interface MapRules {
  id: number;
  name: string;
  // The weapons carried, in key order; the first is the one in hand on spawn.
  loadout: number[];
  scoreLimit: number;
  matchMs: number;
  // Two play at a time and the rest wait their turn.
  duel: boolean;
  // How far a bot sees, and how far apart spawns try to be.
  sight: number;
  spawnFar: number;
  navSpacing: number;
  // The steepest step between two neighbouring nodes, where a map's ramps need more than the usual.
  navRise?: number;
  // Keep a climbing link only when it also works from a body offset to either side, so a foe that comes in slightly off still gets up.
  navRobust?: boolean;
  // Where the nav grid stops short of the centre line, for a map whose features sit on a grid.
  navHalf?: number;
  // Walkable levels more than 4 m up, which the nav graph must look for and bots must be able to step down from.
  tall?: boolean;
}

export interface World extends MapRules {
  boxes: Box[];
  ramps: Ramp[];
  spawns: Spawn[];
  pickups: PickupDef[];
  ziplines: Zipline[];
  half: number;
  terrain: Terrain | null;
  forest: ForestProps | null;
  live?: LiveGates;
  // The same place as a foe finds it, where that differs.
  foeView?: World;
  query(minx: number, minz: number, maxx: number, maxz: number): Box[];
  queryRay(ox: number, oz: number, dx: number, dz: number, maxT: number): Box[];
}

// What a foe walks through: everything but what stops only people.
export function withFoeView(w: World): World {
  w.foeView = { ...w, query: (a, b, c, d) => w.query(a, b, c, d).filter((x) => !x.people) };
  return w;
}

export const groundAt = (w: World, x: number, z: number): number => (w.terrain ? w.terrain.height(x, z) : 0);

export const HALF = 32;
// The underside of the central deck, which the drawn beams under it hang to.
export const DECK_BOTTOM = 2.34;
export const RAMP_RISE = 0.04;
// A flight's rails stop this far short of both ends, where people step on and off sideways.
export const RAIL_OPEN = 1.6;
const RAIL_CHUNK = 0.25;
const CELL = 4;

export const PALETTE = {
  floor: 0x8d8777, wall: 0x8a90b4, wallTop: 0xa8aed0, concrete: 0xb9b3a4, crate: 0xd9823b, crateTeal: 0x3fae9d,
  deck: 0xc8cfe6, pillar: 0x7a6f8f, container: 0x4d7fa8, containerRed: 0xb8504a, rail: 0xe8c34d, ramp: 0xa7aed0,
  gantry: 0x6b7189, bunker: 0x7a80a0, parapet: 0xa2a6b8, crateLite: 0xd5803a,
};

export function addCentered(boxes: Box[], cx: number, cz: number, w: number, d: number, h: number, color: number, y0 = 0): void {
  boxes.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0, y1: y0 + h, color });
}

export function addRamp(world: { boxes: Box[]; ramps: Ramp[] }, ramp: Ramp): void {
  world.ramps.push(ramp);
  // Each tread rises no more than the camera's step smoothing ignores, so a flight reads as a slope.
  const n = Math.max(16, Math.ceil((ramp.yHi - ramp.yLo) / RAMP_RISE));
  const lo = ramp.axis === 'z' ? (ramp.hiAt === ramp.z0 ? ramp.z1 : ramp.z0) : ramp.hiAt === ramp.x0 ? ramp.x1 : ramp.x0;
  const len = Math.abs(lo - ramp.hiAt);
  const sign = Math.sign(lo - ramp.hiAt);
  for (let i = 0; i < n; i++) {
    const a = ramp.hiAt + sign * (len * i) / n;
    const b = ramp.hiAt + sign * (len * (i + 1)) / n;
    const top = ramp.yLo + (ramp.yHi - ramp.yLo) * (1 - (i + 0.5) / n);
    const y0 = ramp.yLo === 0 ? 0 : ramp.yLo - 1;
    const [s0, s1] = a < b ? [a, b] : [b, a];
    if (ramp.axis === 'z') world.boxes.push({ x0: ramp.x0, x1: ramp.x1, z0: s0, z1: s1, y0, y1: top, color: ramp.color, ramp: true });
    else world.boxes.push({ x0: s0, x1: s1, z0: ramp.z0, z1: ramp.z1, y0, y1: top, color: ramp.color, ramp: true });
  }
}

// Solid handrails just outside both edges of a flight, matching the drawn ones; the mesh draws them, so these are hidden.
export const hasRails = (r: Ramp): boolean => r.yLo > 0 && r.yHi - r.yLo > 1.2;

export function addRailBoxes(boxes: Box[], ramp: Ramp, color: number): void {
  if (!hasRails(ramp)) return;
  const len = ramp.axis === 'z' ? ramp.z1 - ramp.z0 : ramp.x1 - ramp.x0;
  const hiSign = ramp.axis === 'z' ? (ramp.hiAt === ramp.z0 ? -1 : 1) : ramp.hiAt === ramp.x0 ? -1 : 1;
  const loAt = ramp.hiAt - hiSign * len;
  const surface = (u: number): number => ramp.yLo + ((ramp.yHi - ramp.yLo) * u) / len;
  const start = Math.min(RAIL_OPEN, len / 3);
  const end = len - start;
  const [s0, s1] = ramp.axis === 'z' ? [ramp.x0, ramp.x1] : [ramp.z0, ramp.z1];
  for (let u = start; u < end - 1e-9; u += RAIL_CHUNK) {
    const u1 = Math.min(end, u + RAIL_CHUNK);
    const a = loAt + hiSign * u;
    const b = loAt + hiSign * u1;
    const [t0, t1] = a < b ? [a, b] : [b, a];
    for (const [e0, e1] of [[s0 - 0.12, s0], [s1, s1 + 0.12]]) {
      const [x0, x1, z0, z1] = ramp.axis === 'z' ? [e0, e1, t0, t1] : [t0, t1, e0, e1];
      boxes.push({ x0, x1, z0, z1, y0: surface(u) - 0.05, y1: surface(u1) + 0.95, color, hidden: true });
    }
  }
}

// Railings are drawn as posts and bars, so every box of that colour lets shots through.
export function openRails(boxes: Box[], color: number): void {
  for (const b of boxes) if (b.color === color) b.open = true;
}

export const PANE_TOP = 40;

// A box only bodies feel, from `y0` up: shots, sight and grenades pass, and nothing is drawn.
export const paneBox = (x0: number, x1: number, z0: number, z1: number, y0: number, y1 = PANE_TOP): Box => ({ x0, x1, z0, z1, y0, y1, color: 0, hidden: true, open: true, pane: true });

// A pane over a solid box's footprint from just under its top: the top can be neither reached nor stood on.
export const capOf = (b: Box, under = 0.5): Box => paneBox(b.x0, b.x1, b.z0, b.z1, b.y1 - under);

// Four panes along the lines x = +-hx and z = +-hz, `t` thick each side, from `y0` up: a wall's top can neither be reached nor stood on.
export function paneRing(boxes: Box[], hx: number, hz: number, t: number, y0: number): void {
  boxes.push(paneBox(-hx - t, hx + t, -hz - t, -hz + t, y0), paneBox(-hx - t, hx + t, hz - t, hz + t, y0));
  boxes.push(paneBox(-hx - t, -hx + t, -hz - t, hz + t, y0), paneBox(hx - t, hx + t, -hz - t, hz + t, y0));
}

function perimeter(boxes: Box[]): void {
  const t = 1.5;
  const h = 7;
  const c = PALETTE.wall;
  boxes.push({ x0: -HALF - t, x1: HALF + t, z0: -HALF - t, z1: -HALF, y0: 0, y1: h, color: c });
  boxes.push({ x0: -HALF - t, x1: HALF + t, z0: HALF, z1: HALF + t, y0: 0, y1: h, color: c });
  boxes.push({ x0: -HALF - t, x1: -HALF, z0: -HALF, z1: HALF, y0: 0, y1: h, color: c });
  boxes.push({ x0: HALF, x1: HALF + t, z0: -HALF, z1: HALF, y0: 0, y1: h, color: c });
  paneRing(boxes, HALF + t / 2, HALF + t / 2, t / 2, h - 0.5);
}

function deck(boxes: Box[]): void {
  boxes.push({ x0: -8, x1: 8, z0: -8, z1: 8, y0: DECK_BOTTOM, y1: 3.2, color: PALETTE.deck });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addCentered(boxes, sx * 7, sz * 7, 1.2, 1.2, 2.5, PALETTE.pillar);
  addCentered(boxes, 0, 0, 2, 2, 2.5, PALETTE.pillar);
  const r = PALETTE.rail;
  for (const s of [-1, 1]) {
    for (const [a, b] of [[-7.9, -2.2], [2.2, 7.9]]) {
      boxes.push({ x0: a, x1: b, z0: s * 7.7 - 0.15, z1: s * 7.7 + 0.15, y0: 3.2, y1: 4.25, color: r });
      boxes.push({ x0: s * 7.7 - 0.15, x1: s * 7.7 + 0.15, z0: a, z1: b, y0: 3.2, y1: 4.25, color: r });
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addCentered(boxes, sx * 3.8, sz * 3.8, 1.6, 1.6, 1.0, PALETTE.crate, 3.2);
  addCentered(boxes, 0, 0, 1.8, 1.8, 1.3, PALETTE.crateTeal, 3.2);
}

function cover(boxes: Box[]): void {
  for (const [x, z] of [[14, 10], [-14, -10], [10, -14], [-10, 14], [24, -8], [-24, 8]]) {
    addCentered(boxes, x, z, 1.8, 1.8, 1.0, PALETTE.crate);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addCentered(boxes, sx * 13, sz * 13, 1.6, 1.6, 5, PALETTE.pillar);
  addCentered(boxes, -5, -19, 1.8, 1.8, 1.0, PALETTE.crate);
  addCentered(boxes, -5, -19, 1.2, 1.2, 1.0, PALETTE.crateTeal, 1.0);
  addCentered(boxes, 5, 19, 1.8, 1.8, 1.0, PALETTE.crate);
  addCentered(boxes, 5, 19, 1.2, 1.2, 1.0, PALETTE.crateTeal, 1.0);
}

function spawns(): Spawn[] {
  const pts: Array<[number, number, number]> = [];
  for (const k of [0, 1, 2, 3]) {
    for (const [x, z] of [[17, -17], [6, -14], [17, -27]]) pts.push([...turn(k, x, z), 0] as [number, number, number]);
    pts.push([...turn(k, 6, 6), 3.2]);
  }
  return pts.map(([x, z, y]) => ({ x, y, z, yaw: Math.atan2(x, z) }));
}

// A point turned a quarter at a time about the centre.
export function turn(k: number, x: number, z: number): [number, number] {
  let p: [number, number] = [x, z];
  for (let i = 0; i < k; i++) p = [-p[1], p[0]];
  return p;
}

function pickups(): PickupDef[] {
  const p: PickupDef[] = [];
  p.push({ kind: 0, x: 0, y: 3.2, z: 5.6 }, { kind: 0, x: 0, y: 3.2, z: -5.6 });
  p.push({ kind: 1, x: 0, y: 0, z: 21 }, { kind: 1, x: 0, y: 0, z: -21 });
  for (const k of [0, 1, 2, 3]) {
    const [bx, bz] = turn(k, 30, -0.2);
    p.push({ kind: 0, x: bx, y: 0, z: bz });
    const [tx, tz] = turn(k, 29, 25.5);
    p.push({ kind: 1, x: tx, y: 5.6, z: tz });
  }
  return p;
}

// Two long cables across the north and south lanes, high at one end so that a ride runs downhill from either direction's start post.
function arenaZiplines(): Zipline[] {
  return [
    { x0: -28.5, y0: 3.7, z0: 16, x1: 28.5, y1: 2.5, z1: 16 },
    { x0: 28.5, y0: 3.7, z0: -16, x1: -28.5, y1: 2.5, z1: -16 },
  ];
}

// A solid post under each end of a cable, so that bots path around it and bullets stop on it.
export function addZipPosts(boxes: Box[], lines: Zipline[]): void {
  for (const z of lines) {
    for (const [x, y, zz] of [[z.x0, z.y0, z.z0], [z.x1, z.y1, z.z1]]) {
      boxes.push({ x0: x - 0.22, x1: x + 0.22, z0: zz - 0.22, z1: zz + 0.22, y0: 0, y1: y + 0.25, color: PALETTE.pillar });
    }
  }
}

export function buildWorld(): World {
  const boxes: Box[] = [];
  const ramps: Ramp[] = [];
  perimeter(boxes);
  deck(boxes);
  cover(boxes);
  const acc = { boxes, ramps };
  arenaLayout(acc);
  const rc = PALETTE.ramp;
  addRamp(acc, { x0: -2, x1: 2, z0: 8, z1: 18, axis: 'z', hiAt: 8, yHi: 3.2, yLo: 0, color: rc });
  addRamp(acc, { x0: -2, x1: 2, z0: -18, z1: -8, axis: 'z', hiAt: -8, yHi: 3.2, yLo: 0, color: rc });
  addRamp(acc, { x0: 8, x1: 18, z0: -2, z1: 2, axis: 'x', hiAt: 8, yHi: 3.2, yLo: 0, color: rc });
  addRamp(acc, { x0: -18, x1: -8, z0: -2, z1: 2, axis: 'x', hiAt: -8, yHi: 3.2, yLo: 0, color: rc });

  const ziplines = arenaZiplines();
  addZipPosts(boxes, ziplines);
  openRails(boxes, PALETTE.rail);
  return {
    id: 0, name: 'Arena', loadout: [RIFLE, SHOTGUN], scoreLimit: SCORE_LIMIT, matchMs: MATCH_MS, duel: false, sight: 70, spawnFar: 30, navSpacing: 2, navHalf: 30, tall: true,
    boxes, ramps, spawns: spawns(), pickups: pickups(), ziplines, half: HALF, terrain: null, forest: null, ...indexBoxes(boxes, HALF),
  };
}

// A coarse grid over the boxes, asked either for an area or for the cells a ray crosses.
export function indexBoxes(boxes: Box[], half: number): Pick<World, 'query' | 'queryRay'> {
  const origin = -(half + 2);
  const size = Math.ceil(((half + 2) * 2) / CELL);
  const cells: number[][] = Array.from({ length: size * size }, () => []);
  const cellOf = (v: number): number => Math.min(size - 1, Math.max(0, Math.floor((v - origin) / CELL)));
  boxes.forEach((b, i) => {
    for (let cx = cellOf(b.x0); cx <= cellOf(b.x1); cx++) for (let cz = cellOf(b.z0); cz <= cellOf(b.z1); cz++) cells[cz * size + cx].push(i);
  });
  const stamp = new Int32Array(boxes.length);
  let tick = 0;
  const collect = (cx: number, cz: number, out: Box[]): void => {
    for (const i of cells[cz * size + cx]) {
      if (stamp[i] !== tick) {
        stamp[i] = tick;
        out.push(boxes[i]);
      }
    }
  };
  const query = (minx: number, minz: number, maxx: number, maxz: number): Box[] => {
    tick++;
    const out: Box[] = [];
    for (let cx = cellOf(minx); cx <= cellOf(maxx); cx++) for (let cz = cellOf(minz); cz <= cellOf(maxz); cz++) collect(cx, cz, out);
    return out;
  };
  const queryRay = (ox: number, oz: number, dx: number, dz: number, maxT: number): Box[] => {
    tick++;
    const out: Box[] = [];
    const ex = ox + dx * maxT;
    const pad = 0.1;
    for (let cx = cellOf(Math.min(ox, ex) - pad); cx <= cellOf(Math.max(ox, ex) + pad); cx++) {
      let t0 = 0;
      let t1 = maxT;
      if (Math.abs(dx) > 1e-9) {
        // The border columns also hold everything outside the grid, so they are never clipped on that side.
        const left = cx === 0 ? -1e9 : origin + cx * CELL - pad;
        const right = cx === size - 1 ? 1e9 : origin + (cx + 1) * CELL + pad;
        const a = (left - ox) / dx;
        const b = (right - ox) / dx;
        t0 = Math.max(0, Math.min(a, b));
        t1 = Math.min(maxT, Math.max(a, b));
        if (t0 > t1) continue;
      }
      const za = oz + dz * t0;
      const zb = oz + dz * t1;
      for (let cz = cellOf(Math.min(za, zb) - pad); cz <= cellOf(Math.max(za, zb) + pad); cz++) collect(cx, cz, out);
    }
    return out;
  };
  return { query, queryRay };
}
