import { SIM_DT } from '../src/consts.ts';
import { newBody, overlapping, stepBody, type Body, type MoveInput } from '../src/physics.ts';
import type { World } from '../src/world.ts';

export interface Spot { x: number; y: number; z: number }
export interface Found extends Spot { from?: string }

const key = (x: number, y: number, z: number): string => `${Math.round(x / 0.8)},${Math.round(y / 0.3)},${Math.round(z / 0.8)}`;

// One script of keys over time; `turn` bends the heading, in radians per second.
export interface Move { name: string; secs: number; turn: number; run: (t: number) => Partial<MoveInput> }

const hop = (at: number): Move['run'] => (t) => ({ jump: t > at, sprint: true });
const slideHop = (slideAt: number, jumpAt: number): Move['run'] => (t) => ({ jump: t > jumpAt, sprint: true, crouch: t > slideAt && t < jumpAt - 0.02 });
// Slide, jump, land, slide again: the chained slide-jump the movement code rewards.
const chain = (period: number): Move['run'] => (t) => {
  const p = t % period;
  return { sprint: true, crouch: p > 0.02 && p < 0.35, jump: p > 0.36 && p < 0.5 && t > 0.5 };
};

export const MOVES: Move[] = [
  { name: 'walk', secs: 0.35, turn: 0, run: () => ({}) },
  { name: 'crouch-walk', secs: 0.5, turn: 0, run: () => ({ crouch: true }) },
  { name: 'hop', secs: 1.4, turn: 0, run: hop(0.05) },
  { name: 'run-hop', secs: 1.4, turn: 0, run: hop(0.45) },
  { name: 'run-hop-late', secs: 1.6, turn: 0, run: hop(0.8) },
  { name: 'slide-hop', secs: 1.5, turn: 0, run: slideHop(0.45, 0.8) },
  { name: 'slide-hop-short', secs: 1.5, turn: 0, run: slideHop(0.5, 0.62) },
  { name: 'slide-hop-long', secs: 1.9, turn: 0, run: slideHop(0.5, 1.1) },
  { name: 'chain', secs: 2.6, turn: 0, run: chain(0.95) },
  { name: 'chain-fast', secs: 2.6, turn: 0, run: chain(0.8) },
  { name: 'hop-curl-l', secs: 1.5, turn: 1.4, run: hop(0.4) },
  { name: 'hop-curl-r', secs: 1.5, turn: -1.4, run: hop(0.4) },
  { name: 'slide-curl', secs: 1.6, turn: 1.2, run: slideHop(0.45, 0.8) },
  { name: 'double-hop', secs: 2.2, turn: 0, run: (t) => ({ sprint: true, jump: (t > 0.3 && t < 0.4) || (t > 1.0 && t < 1.1) }) },
];

function trial(w: World, from: Spot, yaw: number, mv: Move, out: Spot[]): void {
  const b: Body = newBody(from.x, from.y, from.z);
  const ticks = Math.round(mv.secs / SIM_DT);
  let h = yaw;
  for (let i = 0; i < ticks; i++) {
    h += mv.turn * SIM_DT;
    stepBody(w, b, { fwd: 1, side: 0, yaw: h, jump: false, sprint: false, crouch: false, ...mv.run(i * SIM_DT) }, SIM_DT);
    if (b.onGround && b.climb === null && b.vy === 0 && i % 6 === 0) out.push({ x: b.x, y: b.y, z: b.z });
  }
  if (b.onGround && b.climb === null) out.push({ x: b.x, y: b.y, z: b.z });
}

const nearGeometry = (w: World, s: Spot): boolean => w.query(s.x - 2, s.z - 2, s.x + 2, s.z + 2).some((b) => !b.pane && b.y1 > s.y + 0.4 && b.y0 < s.y + 2);

export interface ExploreOptions {
  seeds: Array<[number, number, number?]>;
  cap?: number;
  // Wall-clock budget in milliseconds, so a big map still ends.
  budgetMs?: number;
  yaws?: number;
  // Spots worth trying first: where something is likely to go wrong.
  urgent?: (s: Spot) => boolean;
  // Spots outside this are never searched from, so a search of one part of a big map can finish.
  within?: (s: Spot) => boolean;
}

// Every spot a body can end up standing on, trying every move from every spot already found, the likeliest places first.
export function explore(w: World, o: ExploreOptions): Spot[] {
  return search(w, o, false).spots;
}

// Every spot reachable inside `within`; `drained` says nothing was cut short.
export function exploreWithin(w: World, o: ExploreOptions & { within: (s: Spot) => boolean }): { spots: Spot[]; drained: boolean } {
  return search(w, o, false);
}

// Every raised spot (a ledge, a floor, a crate top) reachable from the seeds, without walking the open ground between them; `drained` says nothing was cut short.
export function exploreRaised(w: World, o: ExploreOptions): { spots: Spot[]; drained: boolean } {
  return search(w, o, true);
}

function search(w: World, o: ExploreOptions, raisedOnly: boolean): { spots: Spot[]; drained: boolean } {
  const cap = o.cap ?? 60000;
  const stop = Date.now() + (o.budgetMs ?? 40000);
  const seen = new Map<string, Spot>();
  const hot: Spot[] = [];
  const cold: Spot[] = [];
  const add = (s: Spot): void => {
    const k = key(s.x, s.y, s.z);
    if (seen.has(k) || o.within?.(s) === false) return;
    seen.set(k, s);
    (o.urgent?.(s) || s.y > 0.65 ? hot : cold).push(s);
  };
  for (const [x, z, y] of o.seeds) add({ x, y: y ?? 0, z });
  const n = o.yaws ?? 8;
  const yaws = Array.from({ length: n }, (_, i) => (i * 2 * Math.PI) / n);
  let tick = 0;
  const left = (): boolean => hot.length > 0 || (!raisedOnly && cold.length > 0);
  while (left() && seen.size < cap) {
    if ((tick++ & 15) === 0 && Date.now() > stop) break;
    const at = (hot.pop() ?? cold.pop()) as Spot;
    const found: Spot[] = [];
    const near = nearGeometry(w, at) || at.y > 0.65;
    for (const yaw of yaws) for (const mv of near ? MOVES : MOVES.slice(0, 1)) trial(w, at, yaw, mv, found);
    found.forEach(add);
  }
  return { spots: [...seen.values()], drained: !left() };
}

// Whether a body, from here, has a way to move at least a metre in a second: walking, crouched, or hopping.
export function canWalkAway(w: World, s: Spot): boolean {
  const tries: Array<(t: number) => Partial<MoveInput>> = [() => ({}), () => ({ crouch: true }), (t) => ({ jump: t % 24 === 1 })];
  for (const extra of tries) {
    for (let i = 0; i < 16; i++) {
      const b = newBody(s.x, s.y, s.z);
      for (let t = 0; t < 60; t++) stepBody(w, b, { fwd: 1, side: 0, yaw: (i * Math.PI) / 8, jump: false, sprint: true, crouch: false, ...extra(t) }, SIM_DT);
      if (Math.hypot(b.x - s.x, b.z - s.z) >= 1) return true;
    }
  }
  return false;
}

// A body standing 14 m up at each of these points would be inside something: a pane runs the whole way along the edge.
export function paneGaps(w: World, line: Array<[number, number]>): Array<[number, number]> {
  return line.filter(([x, z]) => !overlapping(w, x, 14, z, 1.8));
}

// Points every `step` metres along a rectangle's outline, `r` out from the centre on each axis.
export function outline(hx: number, hz: number, step = 1.5): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let u = -hx; u <= hx; u += step) out.push([u, -hz], [u, hz]);
  for (let u = -hz; u <= hz; u += step) out.push([-hx, u], [hx, u]);
  return out;
}

// A spread of spots, so that a check that walks every one stays quick.
export const sample = (spots: Spot[], n: number): Spot[] => spots.filter((_, i) => i % Math.max(1, Math.ceil(spots.length / n)) === 0);
