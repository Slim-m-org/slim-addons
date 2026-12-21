import { addRamp, indexBoxes, paneBox, paneRing, withFoeView, type Box, type LiveGates, type Ramp, type Spawn, type World } from '../world.ts';
import { RIFLE, SHOTGUN, SNIPER } from '../combat.ts';
import { activateLayout, layoutId, FROSTLINE_MAP, BOARDS, DOORS, EDGE_X, EDGE_Z, FIELD_HALF, GAP_H, GAP_W, HALL_SPAWNS, MAP_NAME, OPENINGS, WALL_H, WALL_T, doorGap, gateOfOpening, spawnYaw } from './layout.ts';
import { exitPen, plankBoxes, windowBoxes } from './planks.ts';
import { buildSquare } from './squaremap.ts';
import { SQUARE_ID } from './square.ts';
import { GROUND_RAMPS, KIND, RAMPS, buildTown, roofBoxes } from './town.ts';

export { KIND, RAMPS };

interface Run { fixed: number; from: number; to: number; alongX: boolean; color: number }

// Wall lines: the building walls, and the fences of the two yards. Each is cut where an opening or a door goes through it.
const RUNS: Run[] = [
  { fixed: -EDGE_Z, from: -EDGE_X, to: -12.75, alongX: true, color: KIND.fence }, { fixed: -EDGE_Z, from: -12.75, to: -0.75, alongX: true, color: KIND.stone },
  { fixed: -EDGE_Z, from: -0.75, to: 12.75, alongX: true, color: KIND.wall }, { fixed: -EDGE_Z, from: 12.75, to: EDGE_X, alongX: true, color: KIND.fence },
  { fixed: EDGE_Z, from: -EDGE_X, to: -12.75, alongX: true, color: KIND.fence }, { fixed: EDGE_Z, from: -12.75, to: 0.75, alongX: true, color: KIND.wall },
  { fixed: EDGE_Z, from: 0.75, to: 12.75, alongX: true, color: KIND.wall }, { fixed: EDGE_Z, from: 12.75, to: EDGE_X, alongX: true, color: KIND.fence },
  { fixed: -8.25, from: -12.75, to: -0.75, alongX: true, color: KIND.stone }, { fixed: -8.25, from: -0.75, to: 12.75, alongX: true, color: KIND.wall },
  { fixed: 8.25, from: -12.75, to: 0.75, alongX: true, color: KIND.wall }, { fixed: 8.25, from: 0.75, to: 12.75, alongX: true, color: KIND.wall },
  { fixed: -EDGE_X, from: -EDGE_Z, to: EDGE_Z, alongX: false, color: KIND.fence }, { fixed: EDGE_X, from: -EDGE_Z, to: EDGE_Z, alongX: false, color: KIND.fence },
  { fixed: -12.75, from: -EDGE_Z, to: -8.25, alongX: false, color: KIND.stone }, { fixed: -12.75, from: -8.25, to: 8.25, alongX: false, color: KIND.wall },
  { fixed: -12.75, from: 8.25, to: EDGE_Z, alongX: false, color: KIND.wall }, { fixed: 12.75, from: -EDGE_Z, to: -8.25, alongX: false, color: KIND.wall },
  { fixed: 12.75, from: -8.25, to: 8.25, alongX: false, color: KIND.wall }, { fixed: 12.75, from: 8.25, to: EDGE_Z, alongX: false, color: KIND.wall },
  { fixed: -0.75, from: -EDGE_Z, to: -8.25, alongX: false, color: KIND.stone }, { fixed: 0.75, from: 8.25, to: EDGE_Z, alongX: false, color: KIND.wall },
];

// A jump and a mantle from the bluff or a deck reach 4.7 m, and from a crypt 5.7 m, so a fence has to stand above that.
export const FENCE_H = 7;

function gapsOn(run: Run): number[] {
  const near = (v: number): boolean => Math.abs(v - run.fixed) < 0.01;
  const gaps: number[] = [];
  for (const o of OPENINGS) if (run.alongX ? o.dx === 0 && near(o.z) : o.dz === 0 && near(o.x)) gaps.push(run.alongX ? o.x : o.z);
  for (const d of DOORS) if (run.alongX ? d.alongX && near(d.z) : !d.alongX && near(d.x)) gaps.push(run.alongX ? d.x : d.z);
  return gaps.filter((g) => g > run.from && g < run.to).sort((a, b) => a - b);
}

function walls(boxes: Box[]): void {
  for (const run of RUNS) {
    const t = WALL_T;
    const height = run.color === KIND.fence ? FENCE_H : WALL_H;
    const put = (a: number, b: number, y0: number, y1: number, color: number): void => {
      if (b - a < 0.01) return;
      boxes.push(run.alongX ? { x0: a, x1: b, z0: run.fixed - t / 2, z1: run.fixed + t / 2, y0, y1, color } : { x0: run.fixed - t / 2, x1: run.fixed + t / 2, z0: a, z1: b, y0, y1, color });
    };
    let at = run.from - t / 2;
    for (const c of gapsOn(run)) {
      put(at, c - GAP_W / 2, 0, height, run.color);
      put(c - GAP_W / 2, c + GAP_W / 2, GAP_H, height, KIND.lintel);
      at = c + GAP_W / 2;
    }
    put(at, run.to + t / 2, 0, height, run.color);
    const [lo, hi] = [run.from - t / 2, run.to + t / 2];
    boxes.push(run.alongX ? paneBox(lo, hi, run.fixed - t / 2, run.fixed + t / 2, height - 0.5) : paneBox(run.fixed - t / 2, run.fixed + t / 2, lo, hi, height - 0.5));
  }
}

function gates(boxes: Box[]): void {
  for (const d of DOORS) boxes.push({ ...doorGap(d), y0: 0, y1: GAP_H, color: KIND.door, gate: d.id });
  for (const o of OPENINGS) boxes.push(...windowBoxes(o, KIND.lintel), ...plankBoxes(o, gateOfOpening(o.id), KIND.slat));
}

function field(boxes: Box[]): void {
  const h = FIELD_HALF;
  for (const [x0, x1, z0, z1] of [[-h - 2, h + 2, -h - 2, -h], [-h - 2, h + 2, h, h + 2], [-h - 2, -h, -h, h], [h, h + 2, -h, h]]) boxes.push({ x0, x1, z0, z1, y0: -2, y1: 14, color: KIND.plain, hidden: true });
}

// A fresh copy each time, because the gates are state: the host and every page keep their own.
export function buildStation(opts: { open?: boolean; id?: number } = {}): World {
  activateLayout(opts.id ?? layoutId());
  if (layoutId() === SQUARE_ID) return buildSquare(opts);
  const boxes: Box[] = [];
  walls(boxes);
  gates(boxes);
  buildTown(boxes);
  roofBoxes(boxes);
  field(boxes);
  boxes.push(...exitPen(KIND.fence));
  paneRing(boxes, EDGE_X, EDGE_Z, WALL_T, FENCE_H - 0.5);
  const live: LiveGates = {
    doors: opts.open ? (1 << DOORS.length) - 1 : 0,
    boards: OPENINGS.map(() => (opts.open ? 0 : BOARDS)),
    apply(doors, boards) {
      live.doors = doors;
      for (let i = 0; i < live.boards.length; i++) live.boards[i] = boards[i] ?? 0;
    },
  };
  const solid = (b: Box): boolean => b.gate === undefined || (b.gate < DOORS.length ? (live.doors & (1 << b.gate)) === 0 : (b.slat as number) < live.boards[b.gate - DOORS.length]);
  const ramps: Ramp[] = [];
  for (const r of [...RAMPS, ...GROUND_RAMPS]) addRamp({ boxes, ramps }, r);
  const base = indexBoxes(boxes, FIELD_HALF);
  const spawns: Spawn[] = HALL_SPAWNS.map(([x, z]) => ({ x, y: 0, z, yaw: spawnYaw(x, z) }));
  return withFoeView({
    id: FROSTLINE_MAP, name: MAP_NAME, loadout: [RIFLE, SHOTGUN, SNIPER], scoreLimit: 99999, matchMs: 3000000, duel: false, sight: 30, spawnFar: 12, navSpacing: 1.5, navRise: 0.8, navRobust: true,
    boxes, ramps, spawns, pickups: [], ziplines: [], half: FIELD_HALF, terrain: null, forest: null, live,
    query: (a, b, c, d) => base.query(a, b, c, d).filter(solid),
    queryRay: (a, b, c, d, e) => base.queryRay(a, b, c, d, e).filter(solid),
  });
}
