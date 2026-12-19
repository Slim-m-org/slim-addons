import { SIM_DT } from '../src/consts.ts';
import { newBody, stepBody, type Body, type MoveInput } from '../src/physics.ts';
import { REACH_UP } from '../src/survival/foeai.ts';
import { BLUFF_Y, HALL_SPAWNS, LOFT_Y } from '../src/survival/layout.ts';
import { buildStation } from '../src/survival/map.ts';
import { nodeAt, stationNav } from '../src/survival/nav.ts';
import { BLUFF, DECKS, GROUND_RAMPS, PIER, PIER_H, RAMPS } from '../src/survival/town.ts';
import type { World } from '../src/world.ts';

export interface Spot { x: number; y: number; z: number }

const CELL = 1;
const key = (x: number, y: number, z: number): string => `${Math.round(x / CELL)},${Math.round(y / 0.35)},${Math.round(z / CELL)}`;

type Mode = { name: string; run: (t: number) => Partial<MoveInput> };

// Everything a player can do to get up or over: run, hop, run and hop, slide and hop.
const MODES: Mode[] = [
  { name: 'walk', run: () => ({}) },
  { name: 'hop', run: (t) => ({ jump: t > 0.05, sprint: true }) },
  { name: 'run-hop', run: (t) => ({ jump: t > 0.45, sprint: true }) },
  { name: 'slide-hop', run: (t) => ({ jump: t > 0.8, sprint: true, crouch: t > 0.45 && t < 0.75 }) },
];

function trial(w: World, from: Spot, yaw: number, mode: Mode, seconds: number, out: Spot[]): void {
  const b: Body = newBody(from.x, from.y, from.z);
  const ticks = Math.round(seconds / SIM_DT);
  for (let i = 0; i < ticks; i++) {
    stepBody(w, b, { fwd: 1, side: 0, yaw, jump: false, sprint: false, crouch: false, ...mode.run(i * SIM_DT) }, SIM_DT);
    if (b.onGround && b.climb === null && b.vy === 0 && i % 8 === 0) out.push({ x: b.x, y: b.y, z: b.z });
  }
  if (b.onGround && b.climb === null) out.push({ x: b.x, y: b.y, z: b.z });
}

const nearGeometry = (w: World, s: Spot): boolean => w.query(s.x - 1.5, s.z - 1.5, s.x + 1.5, s.z + 1.5).some((b) => b.y1 > s.y + 0.4 && b.y0 < s.y + 2);

// Every spot a player can end up standing on, found by trying every move from every spot already found. Stops at `cap`.
export function reachableSpots(w: World = buildStation({ open: true }), cap = 40000, seeds: Array<[number, number]> = HALL_SPAWNS): Spot[] {
  const seen = new Map<string, Spot>();
  const todo: Spot[] = seeds.map(([x, z]) => ({ x, y: 0, z }));
  for (const s of todo) seen.set(key(s.x, s.y, s.z), s);
  const yaws = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
  while (todo.length && seen.size < cap) {
    const at = todo.pop() as Spot;
    const found: Spot[] = [];
    const near = nearGeometry(w, at);
    for (const yaw of yaws) for (const mode of near ? MODES : MODES.slice(0, 1)) trial(w, at, yaw, mode, mode.name === 'walk' ? 0.35 : 1.4, found);
    for (const s of found) {
      const k = key(s.x, s.y, s.z);
      if (seen.has(k)) continue;
      seen.set(k, s);
      todo.push(s);
    }
  }
  return [...seen.values()];
}

const inside = (r: number[], x: number, z: number, pad = 0.5): boolean => x > r[0] - pad && x < r[1] + pad && z > r[2] - pad && z < r[3] + pad;

// Whether somebody may stand this high up here (a handrail counts): only on the decks, the bluff, the pier and the ramps up to them.
export function raisedByDesign(s: Spot): boolean {
  if (s.y < 0.65) return true;
  if (DECKS.some((d) => inside(d.slab, s.x, s.z) && s.y < d.y + 1.3)) return true;
  if (inside(BLUFF, s.x, s.z) && s.y < BLUFF_Y + 0.2) return true;
  if (inside(PIER, s.x, s.z) && s.y < PIER_H + 0.2) return true;
  return [...RAMPS, ...GROUND_RAMPS].some((r) => inside([r.x0, r.x1, r.z0, r.z1], s.x, s.z, 0.5) && s.y < r.yHi + 0.2);
}

// The nav graph, flooded from the hall with every gate open, and a way to ask whether a spot is within a foe's reach.
export function foeReach(from: [number, number] = HALL_SPAWNS[0]): (s: Spot) => boolean {
  const nav = stationNav();
  const start = nodeAt(nav, from[0], from[1], 0);
  const seen = new Set<number>([start]);
  const todo = [start];
  while (todo.length) {
    const c = todo.pop() as number;
    for (const j of nav.nodes[c].links) if (!seen.has(j)) {
      seen.add(j);
      todo.push(j);
    }
  }
  const nodes = [...seen].map((i) => nav.nodes[i]);
  // A spot above the floor can be struck from beside it, so it counts when a foe could stand close enough to swing.
  return (s) => nodes.some((n) => {
    const above = s.y - n.y > 0.4;
    const r = above ? 2.2 : 1.6;
    return Math.abs(n.x - s.x) < r && Math.abs(n.z - s.z) < r && s.y - n.y < REACH_UP + 0.2 && n.y - s.y < 0.9;
  });
}

export { LOFT_Y };
