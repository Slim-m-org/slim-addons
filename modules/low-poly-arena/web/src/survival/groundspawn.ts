import { overlapping } from '../physics.ts';
import type { World } from '../world.ts';
import type { SurvivalGame } from './game.ts';
import { DOORS, OPENINGS, doorGap, openingGap } from './layout.ts';
import { stationNav, type StationNav } from './nav.ts';
import { KIND_BOSS, KIND_CRAWLER, ST_CHASE, ST_DYING, ST_RISE, ST_WALK } from './foes.ts';
import { setState, type Foe, type Target } from './foeai.ts';

// Where foes may claw up out of open ground: nobody closer than this when it starts, and nothing nearer than this to another foe.
export const MIN_FROM_PLAYER = 10;
// A rise at a window is further out than any player inside, but the street can bring one closer.
export const MIN_FROM_PLAYER_AT_WINDOW = 6;
export const MAX_FROM_PLAYER = 48;
const NEAR_FROM = 34;
const FROM_FOE = 1.6;
// Room all round a spot, and how close to a window or a door it may be: the mound must not close a way.
const ROOM = 1.1;
const FROM_GATE = 3;
// Streets and yards lie on the ground; anything higher is a roof or a ledge.
const GROUND_Y = 0.6;
const HEADROOM = 7;

export interface GroundSpot { x: number; z: number; node: number }

export interface GroundCtx {
  nav: StationNav;
  world: World;
  targets: Target[];
  foes: Foe[];
  rnd: () => number;
  // Whether somebody can be walked to from this node with the gates as they stand.
  reach(node: number): boolean;
}

const cache = new WeakMap<StationNav, Map<World, number[]>>();

const nearGate = (x: number, z: number): boolean => {
  const gaps = [...DOORS.map(doorGap), ...OPENINGS.map(openingGap)];
  return gaps.some((g) => x > g.x0 - FROM_GATE && x < g.x1 + FROM_GATE && z > g.z0 - FROM_GATE && z < g.z1 + FROM_GATE);
};

const roomAround = (w: World, x: number, y: number, z: number): boolean => {
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    if (overlapping(w, x + Math.cos(a) * ROOM, y + 0.31, z + Math.sin(a) * ROOM, 1.5)) return false;
  }
  return !overlapping(w, x, y + 0.31, z, 1.5);
};

const openSky = (w: World, x: number, y: number, z: number): boolean => !w.query(x, z, x, z).some((b) => !b.hidden && b.x0 <= x && b.x1 >= x && b.z0 <= z && b.z1 >= z && b.y0 > y + 1.5 && b.y0 < y + HEADROOM);

// The nodes of the walking graph that are open ground: low, under the sky, clear all round, away from every way in, and joined to the rest.
export function groundSpots(nav: StationNav, world: World): number[] {
  const known = cache.get(nav)?.get(world);
  if (known) return known;
  const out: number[] = [];
  nav.nodes.forEach((n, i) => {
    if (n.low || n.links.length === 0 || n.y > GROUND_Y) return;
    if (nearGate(n.x, n.z) || !openSky(world, n.x, n.y, n.z) || !roomAround(world, n.x, n.y, n.z)) return;
    out.push(i);
  });
  const byWorld = cache.get(nav) ?? new Map<World, number[]>();
  byWorld.set(world, out);
  cache.set(nav, byWorld);
  return out;
}

const flat = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

// A spot in the open for a foe to rise at: out of sight at arm's length, walkable to somebody, clear of the other foes, and by preference not too far from the action.
export function pickGround(c: GroundCtx): GroundSpot | null {
  if (c.targets.length === 0) return null;
  const live = c.foes.filter((f) => f.state !== ST_DYING);
  const fits = groundSpots(c.nav, c.world)
    .map((node) => ({ node, x: c.nav.nodes[node].x, z: c.nav.nodes[node].z }))
    .filter((s) => c.targets.every((t) => flat(s, t) >= MIN_FROM_PLAYER) && live.every((f) => flat(s, f.body) >= FROM_FOE));
  const inRange = fits.filter((s) => Math.min(...c.targets.map((t) => flat(s, t))) <= MAX_FROM_PLAYER);
  const close = inRange.filter((s) => Math.min(...c.targets.map((t) => flat(s, t))) <= NEAR_FROM);
  for (const pool of [close, inRange]) {
    const reachable = pool.filter((s) => c.reach(s.node));
    if (reachable.length) return reachable[Math.floor(c.rnd() * reachable.length)];
  }
  return null;
}

// Whether a spot at a window is far enough from everybody to be shown rising.
export const roomAtWindow = (x: number, z: number, targets: Target[]): boolean => targets.every((t) => flat({ x, z }, t) >= MIN_FROM_PLAYER_AT_WINDOW);

// Out of every ten that rise, this many do it in the open street and the rest outside a window, where the boards are what holds them.
const OPEN_SHARE = 0.45;

// A foe of the wave comes up through the ground, in the open or at a window; the boss and the roof crawlers keep their own ways in.
export function riseFoe(game: SurvivalGame, kind: number): Foe | null {
  if (kind === KIND_BOSS || kind === KIND_CRAWLER) return game.spawnFoe(kind);
  const targets = game.targets();
  const open = game.rnd() < OPEN_SHARE ? pickGround({ nav: stationNav(), world: game.host.world.foeView ?? game.host.world, targets, foes: game.foes, rnd: game.rnd, reach: game.reaches() }) : null;
  const f = open ? game.spawnFoe(kind, undefined, [open.x, open.z], true) : game.spawnFoe(kind);
  if (!f) return null;
  const after = open ? ST_CHASE : ST_WALK;
  if (open || roomAtWindow(f.body.x, f.body.z, targets)) {
    f.was = after;
    const near = targets.reduce<Target | null>((a, t) => (!a || flat(f.body, t) < flat(f.body, a) ? t : a), null);
    if (open && near) f.yaw = Math.atan2(-(near.x - f.body.x), -(near.z - f.body.z));
    setState(f, ST_RISE);
  }
  return f;
}
