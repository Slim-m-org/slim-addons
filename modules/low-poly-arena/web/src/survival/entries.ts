// Which windows and rooftops the foes come in by.
import type { Foe, Target } from './foeai.ts';
import { KIND_CRAWLER, ST_RISE, ST_TEAR, ST_WALK } from './foes.ts';
import { DOORS, NEAR_ENTRY, OPENINGS, VENTS, areaAt, areaOpen, type Opening } from './layout.ts';

export function openEntries(doors: number): number[] {
  const open = OPENINGS.filter((o) => areaOpen(o.area, doors)).map((o) => o.id);
  return open.length ? open : [0];
}

// Windows of the quarters somebody stands in, and the nearest one next door: a wave then comes at the players and not in a trickle from across the town.
export function liveEntries(doors: number, targets: Target[]): number[] {
  const all = openEntries(doors);
  if (!NEAR_ENTRY || targets.length === 0) return all;
  const live = new Set<number>();
  for (const t of targets) {
    const here = areaAt(t.x, t.z);
    const far = (o: Opening): number => Math.hypot(o.x - t.x, o.z - t.z);
    const next: Opening[] = [];
    for (const id of all) (OPENINGS[id].area === here ? live.add(id) : next.push(OPENINGS[id]));
    const best = next.sort((a, b) => far(a) - far(b))[0];
    if (best) live.add(best.id);
  }
  return [...live];
}

const outside = (f: Foe): boolean => f.kind !== KIND_CRAWLER && (f.state === ST_WALK || f.state === ST_TEAR || (f.state === ST_RISE && f.was === ST_WALK));

// The window with fewer foes already at it, out of two chosen at random, so that a wave is spread out.
export function quietEntry(ops: number[], foes: Foe[], rnd: () => number): number {
  const load = (op: number): number => foes.filter((f) => outside(f) && f.op === op).length;
  const a = ops[Math.floor(rnd() * ops.length)];
  const b = ops[Math.floor(rnd() * ops.length)];
  return load(a) <= load(b) ? a : b;
}

// With `nearEntry`, the roof nearest to somebody; otherwise any that is open.
export function ventEntry(doors: number, targets: Target[], rnd: () => number): number {
  const open = VENTS.filter((v) => areaOpen(v.area, doors));
  const near = NEAR_ENTRY && targets.length ? open.filter((v) => targets.some((t) => areaAt(t.x, t.z) === v.area)) : open;
  const pool = near.length ? near : open;
  return pool[Math.floor(rnd() * pool.length)].id;
}

// A foe that would be third in line at a window goes to a quieter one instead, so nobody stands in a queue.
export function spreadQueues(waiting: Foe[], ops: number[]): void {
  for (const f of waiting) {
    if (f.rank < 2 || f.state !== ST_WALK) continue;
    const load = (op: number): number => waiting.filter((o) => o.op === op).length;
    const best = ops.reduce((a, b) => (load(b) < load(a) ? b : a), ops[0]);
    if (load(best) + 1 < load(f.op)) {
      f.op = best;
      f.rank = load(best);
    }
  }
}

// A door between two quarters opens itself once both can be reached, which closes the ring.
export function openBetween(doors: number): number {
  let out = doors;
  for (const d of DOORS) if (d.between && d.between.every((a) => areaOpen(a, doors))) out |= 1 << d.id;
  return out;
}
