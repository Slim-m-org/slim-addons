import { eyeHeight, lineOfSight } from '../combat.ts';
import type { World } from '../world.ts';
import type { SurvivalGame } from './game.ts';
import { OPENINGS, spawnSpots } from './layout.ts';
import { KIND_CRAWLER, ST_DYING, ST_RISE, ST_WALK } from './foes.ts';
import { setState, type Foe, type Target } from './foeai.ts';

// Nobody is shown a foe rising nearer than this; the spots lie several metres past a wall, so it holds on any map.
export const MIN_FROM_PLAYER = 4;
// Two foes never rise on top of each other.
export const FROM_FOE = 1.2;
// Chest height of a foe half out of the ground, for judging who could see the mound.
const MOUND_Y = 0.9;

export type Spot = [number, number, number];

const flat = (ax: number, az: number, b: { x: number; z: number }): number => Math.hypot(ax - b.x, az - b.z);

export interface SpotCtx { world: World; targets: Target[]; foes: Foe[]; rnd: () => number }

// Spots as [x, z, opening]: clear of live foes, and hidden from the players when one is; with no room anywhere, the one farthest from the foes.
export function pickSpot(c: SpotCtx, options: Spot[]): Spot | null {
  if (options.length === 0) return null;
  const live = c.foes.filter((f) => f.state !== ST_DYING);
  const gap = (s: Spot): number => live.reduce((m, f) => Math.min(m, flat(s[0], s[1], f.body)), Infinity);
  const roomy = options.filter((s) => gap(s) >= FROM_FOE);
  if (roomy.length === 0) return options.reduce((a, b) => (gap(b) > gap(a) ? b : a));
  const unseen = roomy.filter((s) => !c.targets.some((t) => lineOfSight(c.world, t.x, t.y + eyeHeight(false), t.z, s[0], MOUND_Y, s[1])));
  const pool = unseen.length ? unseen : roomy;
  return pool[Math.floor(c.rnd() * pool.length)];
}

const spotsOf = (op: number): Spot[] => spawnSpots(OPENINGS[op]).map(([x, z]): Spot => [x, z, op]);

// Out of the entries given, the first opening with a free spot wins, the rest being tried only when it has none.
export function riseSpot(c: SpotCtx, ops: number[]): Spot | null {
  const room = (s: Spot): boolean => c.foes.every((f) => f.state === ST_DYING || flat(s[0], s[1], f.body) >= FROM_FOE);
  for (const op of ops) {
    const here = spotsOf(op);
    if (here.some(room)) return pickSpot(c, here);
  }
  return pickSpot(c, ops.flatMap(spotsOf));
}

// Starts a foe climbing out of the ground where it stands, to go on as it was told to.
export function startRise(f: Foe, then = ST_WALK): void {
  f.was = then;
  setState(f, ST_RISE);
}

// A foe of the wave claws up out of the ground outside a window or door, out of sight if a spot allows, then walks to it and breaks in; the roof crawlers keep their vents.
export function riseFoe(game: SurvivalGame, kind: number, op?: number): Foe | null {
  if (kind === KIND_CRAWLER) return game.spawnFoe(kind);
  const ops = op === undefined ? game.entryOrder() : [op];
  const spot = riseSpot({ world: game.host.world, targets: game.targets(), foes: game.foes, rnd: game.rnd }, ops);
  if (!spot) return null;
  const f = game.spawnFoe(kind, spot[2], [spot[0], spot[1]]);
  if (f) startRise(f);
  return f;
}
