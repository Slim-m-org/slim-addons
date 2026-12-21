import { eyeHeight, lineOfSight } from '../combat.ts';
import type { World } from '../world.ts';
import type { SurvivalGame } from './game.ts';
import { OPENINGS, spawnSpots } from './layout.ts';
import { KIND_BOSS, KIND_CRAWLER, ST_RISE } from './foes.ts';
import { setState, type Foe, type Target } from './foeai.ts';

// Nobody is shown a foe rising nearer than this; the spots lie several metres past a wall, so it holds on any map.
export const MIN_FROM_PLAYER = 4;
// Chest height of a foe half out of the ground, for judging who could see the mound.
const MOUND_Y = 0.9;

// The spots outside an opening that nobody inside can see; every spot if none is hidden, so the rise is still the way it appears.
export function hiddenSpots(world: World, spots: Array<[number, number]>, targets: Target[], y: number): Array<[number, number]> {
  const unseen = spots.filter(([x, z]) => targets.every((t) => !lineOfSight(world, t.x, t.y + eyeHeight(false), t.z, x, y + MOUND_Y, z)));
  return unseen.length ? unseen : spots;
}

// A foe of the wave claws up out of the ground outside a window or door, out of sight if a spot allows, then walks to it and breaks in; the boss and the roof crawlers keep their own ways in.
export function riseFoe(game: SurvivalGame, kind: number): Foe | null {
  if (kind === KIND_BOSS || kind === KIND_CRAWLER) return game.spawnFoe(kind);
  const targets = game.targets();
  const probe = game.spawnFoe(kind);
  if (!probe) return null;
  const spots = hiddenSpots(game.host.world, spawnSpots(OPENINGS[probe.op]), targets, probe.body.y);
  const [x, z] = spots[Math.floor(game.rnd() * spots.length)];
  probe.body.x = x;
  probe.body.z = z;
  probe.was = probe.state;
  setState(probe, ST_RISE);
  return probe;
}
