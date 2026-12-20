import { addRamp, capOf, indexBoxes, paneBox, paneRing, withFoeView, type Box, type LiveGates, type Ramp, type Spawn, type World } from '../world.ts';
import { AVENUE_X, BAND_Z, SQUARE, SQ_EDGE_X, SQ_EDGE_Z, SQ_WALL_H } from './square.ts';
import { BOARDS, DOORS, LAMPS, GAP_H, GAP_W, OPENINGS, WALL_T, doorGap, doorSpan, gateOfOpening, spawnYaw } from './layout.ts';
import { exitPen, plankBoxes, windowBoxes } from './planks.ts';
import { KIND } from './town.ts';

// New colours double as the kind of thing a box is, as they do in town.ts.
export const SQ = { tram: 0x9b3a2c, stall: 0x8a6a42, terrace: 0x8a7f72, clock: 0x817a6c, loft: 0x6e5a42, shelf: 0x7d7160 } as const;

export const TERRACE: [number, number, number, number] = [-12.75, -6.75, -15.75, -11.25];
export const TERRACE_H = 1.8;
export const TRAM: [number, number, number, number] = [6.75, 9.75, -3, 9];
export const TRAM_H = 3.4;
export const STALL_H = 3.2;
export const STALLS: Array<[number, number, number, number]> = [[-10.125, -7.875, 10.5, 13.5], [-10.125, -7.875, -7.5, -4.5], [9.75, 12, -16.5, -13.5]];
export type Side = 'n' | 's' | 'w' | 'e';
// What each building is: its footprint, the gaps in its walls, and the name its sign gives it.
export interface House { name: string; x0: number; x1: number; z0: number; z1: number; gaps: Array<[Side, number]> }
export const HOUSES: House[] = [
  { name: 'inn', x0: -27.75, x1: -17.25, z0: -15.75, z1: -6.75, gaps: [['s', -24], ['e', -12], ['w', -12]] },
  { name: 'bakery', x0: -24.75, x1: -17.25, z0: 6.75, z1: 14.25, gaps: [['n', -21], ['e', 10.5], ['w', 10.5]] },
  { name: 'pharmacy', x0: 20.25, x1: 27.75, z0: -15.75, z1: -8.25, gaps: [['s', 24], ['w', -12], ['e', -12]] },
  { name: 'workshop', x0: 17.25, x1: 26.25, z0: 8.25, z1: 15.75, gaps: [['n', 21], ['w', 12], ['e', 12]] },
];

// The inn's first floor: a landing, a gallery along the north wall and a balcony over the lane, with a stair up from the ground floor.
export const LOFT_Y = 2.4;
export const LOFT_UNDER = 2.1;
const GAP_H_UP = 1.9;
export const LOFTS: Array<[number, number, number, number]> = [[-27.75, -25.5, -15.75, -7.5], [-27.75, -19.5, -15.75, -13.5], [-24.75, -21.75, -17.55, -15.75], [-25.5, -19.5, -13.5, -11.4]];
// The north wall opens at the gallery's height onto the balcony.
export const BALCONY_GAP = { x: -23.25, w: 3 };
// A bay window in each avenue wall, so the street bends instead of running straight.
export const BAYS: Array<[number, number, number, number]> = [[-14.25, -12.75, 11.4, 13.5], [12.75, 14.25, 11.4, 13.5]];
// A trim along the balcony's open edges, flush with the boards: a rail would have to be solid, and a solid rail can be climbed.
export const BALCONY_SILL_H = 0.04;
const SILL_T = 0.12;
const bal = (): [number, number, number, number] => LOFTS[2];
export const BALCONY_SILLS: Array<[number, number, number, number]> = [[bal()[0], bal()[1], bal()[2], bal()[2] + SILL_T], [bal()[0], bal()[0] + SILL_T, bal()[2], bal()[3]], [bal()[1] - SILL_T, bal()[1], bal()[2], bal()[3]]];
// A low bar in the inn's north-east corner, short enough to step over.
export const BAR: [number, number, number, number] = [-18.5, -17.8, -15.5, -13.3];
export const BAR_H = 0.4;
// The overturned cart with its barrels, and the tram line's poles: drawn solid, so they are; a player may climb onto the cart or a bowl.
export const CART: [number, number, number, number] = [-4.4, -1.6, -18.1, -17.1];
export const CART_H = 1.2;
export const POLE_Z = [-17, -9.5, 15.5];
export const POLE_R = 0.12;
// A landslip in the east wing's south lane: a slope up to a shelf under the outer wall.
export const SHELF: [number, number, number, number] = [28.5, 30.75, 16.05, 18.6];
export const SHELF_H = 1.2;

export const RAMPS_SQ: Ramp[] = [
  { x0: -6.75, x1: -2.25, z0: -15.75, z1: -11.25, axis: 'x', hiAt: -6.75, yHi: TERRACE_H, yLo: 0, color: KIND.ramp },
  { x0: -25.5, x1: -19.5, z0: -11.25, z1: -7.5, axis: 'x', hiAt: -25.5, yHi: LOFT_Y, yLo: 0, color: KIND.ramp },
  { x0: 24, x1: 28.5, z0: 16.05, z1: 18.6, axis: 'x', hiAt: 28.5, yHi: SHELF_H, yLo: 0, color: KIND.ramp },
];

interface Run { fixed: number; from: number; to: number; alongX: boolean; color: number; gaps: Array<[number, number]> }

const free = (list: Array<[Side, number]>, side: Side): Array<[number, number]> => list.filter(([s]) => s === side).map(([, c]) => [c, GAP_W]);

function runs(): Run[] {
  const x = SQ_EDGE_X;
  const z = SQ_EDGE_Z;
  const out: Run[] = [
    { fixed: -z, from: -x, to: x, alongX: true, color: KIND.stone, gaps: [] }, { fixed: z, from: -x, to: x, alongX: true, color: KIND.stone, gaps: [] },
    { fixed: -x, from: -z, to: z, alongX: false, color: KIND.stone, gaps: [] }, { fixed: x, from: -z, to: z, alongX: false, color: KIND.stone, gaps: [] },
    { fixed: -AVENUE_X, from: -z, to: z, alongX: false, color: KIND.wall, gaps: [] }, { fixed: AVENUE_X, from: -z, to: z, alongX: false, color: KIND.wall, gaps: [] },
    { fixed: BAND_Z, from: -AVENUE_X, to: AVENUE_X, alongX: true, color: KIND.wall, gaps: [] },
  ];
  for (const h of HOUSES) {
    out.push({ fixed: h.z0, from: h.x0, to: h.x1, alongX: true, color: KIND.wall, gaps: free(h.gaps, 'n') }, { fixed: h.z1, from: h.x0, to: h.x1, alongX: true, color: KIND.wall, gaps: free(h.gaps, 's') });
    out.push({ fixed: h.x0, from: h.z0, to: h.z1, alongX: false, color: KIND.wall, gaps: free(h.gaps, 'w') }, { fixed: h.x1, from: h.z0, to: h.z1, alongX: false, color: KIND.wall, gaps: free(h.gaps, 'e') });
  }
  return out;
}

function gapsOn(run: Run): Array<[number, number, boolean]> {
  const near = (v: number): boolean => Math.abs(v - run.fixed) < 0.01;
  const gaps: Array<[number, number, boolean]> = run.gaps.map(([c, w]) => [c, w, false]);
  for (const o of OPENINGS) if (run.alongX ? o.dx === 0 && near(o.z) : o.dz === 0 && near(o.x)) gaps.push([run.alongX ? o.x : o.z, GAP_W, true]);
  for (const d of DOORS) if (run.alongX ? d.alongX && near(d.z) : !d.alongX && near(d.x)) gaps.push([run.alongX ? d.x : d.z, doorSpan(d), true]);
  return gaps.filter(([g]) => g > run.from && g < run.to).sort((a, b) => a[0] - b[0]);
}

function walls(boxes: Box[]): void {
  for (const run of runs()) {
    const t = WALL_T;
    const put = (a: number, b: number, y0: number, y1: number, color: number): void => {
      if (b - a < 0.01) return;
      boxes.push(run.alongX ? { x0: a, x1: b, z0: run.fixed - t / 2, z1: run.fixed + t / 2, y0, y1, color } : { x0: run.fixed - t / 2, x1: run.fixed + t / 2, z0: a, z1: b, y0, y1, color });
    };
    let at = run.from - t / 2;
    const balcony = !run.alongX || Math.abs(run.fixed - HOUSES[0].z0) > 0.01 || BALCONY_GAP.x < run.from || BALCONY_GAP.x > run.to ? null : BALCONY_GAP;
    const gapList = gapsOn(run);
    if (balcony) gapList.push([balcony.x, balcony.w, false]);
    gapList.sort((a, b) => a[0] - b[0]);
    for (const [c, w, lintel] of gapList) {
      if (balcony && c === balcony.x) {
        put(at, c - w / 2, 0, SQ_WALL_H, run.color);
        put(c - w / 2, c + w / 2, 0, LOFT_Y, run.color);
        put(c - w / 2, c + w / 2, LOFT_Y + GAP_H_UP, SQ_WALL_H, KIND.lintel);
        at = c + w / 2;
        continue;
      }
      put(at, c - w / 2, 0, SQ_WALL_H, run.color);
      if (lintel && w <= GAP_W) put(c - w / 2, c + w / 2, GAP_H, SQ_WALL_H, KIND.lintel);
      at = c + w / 2;
    }
    put(at, run.to + t / 2, 0, SQ_WALL_H, run.color);
    boxes.push(run.alongX ? paneBox(run.from - t / 2, run.to + t / 2, run.fixed - t / 2, run.fixed + t / 2, SQ_WALL_H - 0.5) : paneBox(run.fixed - t / 2, run.fixed + t / 2, run.from - t / 2, run.to + t / 2, SQ_WALL_H - 0.5));
  }
}

function gates(boxes: Box[]): void {
  for (const d of DOORS) {
    boxes.push({ ...doorGap(d), y0: 0, y1: GAP_H, color: KIND.door, gate: d.id });
    // A street gate has no lintel, so nothing drawn stops a player who climbs a prop beside it from going over the top.
    if (doorSpan(d) > GAP_W) boxes.push({ ...doorGap(d), y0: GAP_H, y1: SQ_WALL_H, color: KIND.door, gate: d.id, hidden: true });
  }
  for (const o of OPENINGS) boxes.push(...windowBoxes(o, KIND.lintel), ...plankBoxes(o, gateOfOpening(o.id), KIND.slat));
}

const rect = (r: [number, number, number, number], y0: number, y1: number, color: number, extra: Partial<Box> = {}): Box => ({ x0: r[0], x1: r[1], z0: r[2], z1: r[3], y0, y1, color, ...extra });

function clockTower(b: Box[]): void {
  const h = SQUARE.tower.half;
  const t = 0.75;
  const put = (r: [number, number, number, number], y0 = 0, y1 = 3.6): void => void b.push(rect(r, y0, y1, KIND.tower));
  put([-h, -h + t, -h, h]);
  put([h - t, h, -h, h]);
  put([-h, -0.75, -h, -h + t]);
  put([0.75, h, -h, -h + t]);
  put([-0.75, 0.75, -h, -h + t], 2.4);
  put([-h, -0.75, h - t, h]);
  put([0.75, h, h - t, h]);
  put([-0.75, 0.75, h - t, h], 2.4);
  b.push(rect([-h, h, -h, h], 3.6, 4.0, KIND.band));
  b.push(rect([-1.8, 1.8, -1.8, 1.8], 4.0, 15, KIND.tower, { hidden: true }));
  b.push(paneBox(-h, h, -h, h, 3.1));
}

function fieldWalls(boxes: Box[]): void {
  const h = SQUARE.fieldHalf;
  for (const [x0, x1, z0, z1] of [[-h - 2, h + 2, -h - 2, -h], [-h - 2, h + 2, h, h + 2], [-h - 2, -h, -h, h], [h, h + 2, -h, h]]) boxes.push({ x0, x1, z0, z1, y0: -2, y1: 14, color: KIND.plain, hidden: true });
}

export function squareBoxes(): Box[] {
  const boxes: Box[] = [];
  walls(boxes);
  gates(boxes);
  clockTower(boxes);
  const solid = (r: [number, number, number, number], y1: number, color: number): void => void boxes.push(rect(r, 0, y1, color), capOf(rect(r, 0, y1, color)));
  solid(TRAM, TRAM_H, SQ.tram);
  boxes.push(rect(TERRACE, 0, TERRACE_H, SQ.terrace));
  for (const s of STALLS) solid(s, STALL_H, SQ.stall);
  for (const r of BAYS) solid(r, SQ_WALL_H - 0.6, KIND.wall);
  for (const r of LOFTS) boxes.push(rect(r, LOFT_UNDER, LOFT_Y, SQ.loft));
  boxes.push(rect(BAR, 0, BAR_H, SQ.loft));
  solid(CART, CART_H, SQ.stall);
  const poleX = (TRAM[0] + TRAM[1]) / 2;
  for (const z of POLE_Z) solid([poleX - POLE_R, poleX + POLE_R, z - POLE_R, z + POLE_R], 6.6, KIND.wall);
  for (const l of LAMPS) if (l.fire && l.y < 1.2) boxes.push(rect([l.x - 0.2, l.x + 0.2, l.z - 0.2, l.z + 0.2], 0, l.y, KIND.wall));
  boxes.push(rect(SHELF, 0, SHELF_H, SQ.shelf));
  fieldWalls(boxes);
  boxes.push(...exitPen(KIND.stone));
  paneRing(boxes, SQ_EDGE_X, SQ_EDGE_Z, WALL_T, SQ_WALL_H - 0.5);
  return boxes;
}

// A fresh copy each time, because the gates are state: the host and every page keep their own.
export function buildSquare(opts: { open?: boolean } = {}): World {
  const boxes = squareBoxes();
  const doorCount = DOORS.length;
  const live: LiveGates = {
    doors: opts.open ? (1 << doorCount) - 1 : 0,
    boards: OPENINGS.map(() => (opts.open ? 0 : BOARDS)),
    apply(doors, boards) {
      live.doors = doors;
      for (let i = 0; i < live.boards.length; i++) live.boards[i] = boards[i] ?? 0;
    },
  };
  const solid = (b: Box): boolean => b.gate === undefined || (b.gate < doorCount ? (live.doors & (1 << b.gate)) === 0 : (b.slat as number) < live.boards[b.gate - doorCount]);
  const ramps: Ramp[] = [];
  for (const r of RAMPS_SQ) addRamp({ boxes, ramps }, r);
  const base = indexBoxes(boxes, SQUARE.fieldHalf);
  const spawns: Spawn[] = SQUARE.hallSpawns.map(([x, z]) => ({ x, y: 0, z, yaw: spawnYaw(x, z) }));
  return withFoeView({
    id: SQUARE.id, name: SQUARE.name, loadout: [0, 1, 2], scoreLimit: 99999, matchMs: 3000000, duel: false, sight: 30, spawnFar: 12, navSpacing: 1.5, navRise: 0.8, navRobust: true,
    boxes, ramps, spawns, pickups: [], ziplines: [], half: SQUARE.fieldHalf, terrain: null, forest: null, live,
    query: (a, b, c, d) => base.query(a, b, c, d).filter(solid),
    queryRay: (a, b, c, d, e) => base.queryRay(a, b, c, d, e).filter(solid),
  });
}
