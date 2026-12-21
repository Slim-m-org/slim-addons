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

// Spots as [x, z, opening]: out of the players' reach, clear of live foes, and hidden from the players, each as far as the spots allow; the first opening in the list wins when `ordered`.
export function pickSpot(c: SpotCtx, options: Spot[], ordered = false): Spot | null {
  if (options.length === 0) return null;
  const live = c.foes.filter((f) => f.state !== ST_DYING);
  const gap = (s: Spot): number => live.reduce((m, f) => Math.min(m, flat(s[0], s[1], f.body)), Infinity);
  const far = options.filter((s) => c.targets.every((t) => flat(s[0], s[1], t) >= MIN_FROM_PLAYER));
  const reach = far.length ? far : options;
  const roomy = reach.filter((s) => gap(s) >= FROM_FOE);
  if (roomy.length === 0) return reach.reduce((a, b) => (gap(b) > gap(a) ? b : a));
  const unseen = roomy.filter((s) => !c.targets.some((t) => lineOfSight(c.world, t.x, t.y + eyeHeight(false), t.z, s[0], MOUND_Y, s[1])));
  const pool = unseen.length ? unseen : roomy;
  const here = ordered ? pool.filter((s) => s[2] === pool[0][2]) : pool;
  return here[Math.floor(c.rnd() * here.length)];
}

const spotsOf = (op: number): Spot[] => spawnSpots(OPENINGS[op]).map(([x, z]): Spot => [x, z, op]);

// Out of the entries given in the order to try them, an unseen spot with room anywhere beats a seen one, and an earlier opening beats a later one.
export function riseSpot(c: SpotCtx, ops: number[]): Spot | null {
  return pickSpot(c, ops.flatMap(spotsOf), true);
}

// Starts a foe climbing out of the ground where it stands, to go on as it was told to.
export function startRise(f: Foe, then = ST_WALK): void {
  f.was = then;
  setState(f, ST_RISE);
}

// A foe of the wave claws up out of the ground outside a window or door, out of sight if a spot allows, then walks to it and breaks in; the roof crawlers keep their vents.
export function riseFoe(game: SurvivalGame, kind: number, ops?: number[]): Foe | null {
  if (kind === KIND_CRAWLER) return game.spawnFoe(kind);
  const spot = riseSpot({ world: game.host.world, targets: game.targets(), foes: game.foes, rnd: game.rnd }, ops ?? game.entryOrder());
  if (!spot) return null;
  const f = game.spawnFoe(kind, spot[2], [spot[0], spot[1]]);
  if (f) startRise(f);
  return f;
}
