// Seeded duels against one bot: it stands still and sees a person who sidesteps in the open, and what is measured is how long they live.
import { BOTS_ALONE, SIM_DT, STAND_H } from '../src/consts.ts';
import { lineOfSight, WEAPONS } from '../src/combat.ts';
import { Host } from '../src/host.ts';
import { worldOf } from '../src/maps.ts';
import { overlapping } from '../src/physics.ts';
import { PINE_REV } from '../src/wire.ts';
import type { World } from '../src/world.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

export interface Duel { map: number; level: number; speed: number; from: number; to: number; secs: number; trials: number }
// Seconds from being seen to death, or Infinity; how many shots the bot fired and which of them hit; and when its scope first gave it away.
export interface Sighting { died: number; hits: boolean[]; glint: number }

const SIDESTEP = 1.5;

function facing(world: World, rnd: () => number, from: number, to: number): { p: number[]; q: number[] } {
  const ground = (x: number, z: number): number => world.terrain?.height(x, z) ?? 0;
  const half = (world.terrain ? 85 : 25) * 2;
  const spot = (): number[] => { const [x, z] = [(rnd() - 0.5) * half, (rnd() - 0.5) * half]; return [x, ground(x, z), z]; };
  for (;;) {
    const [p, q] = [spot(), spot()];
    const d = Math.hypot(p[0] - q[0], p[2] - q[2]);
    if (d < from || d > to || overlapping(world, p[0], p[1], p[2], STAND_H) || overlapping(world, q[0], q[1], q[2], STAND_H)) continue;
    if ([-SIDESTEP, 0, SIDESTEP].every((o) => lineOfSight(world, q[0], q[1] + 1.6, q[2], p[0] + o, ground(p[0] + o, p[2]) + 1.2, p[2]))) return { p, q };
  }
}

export function sightings(o: Duel): Sighting[] {
  const world = worldOf(o.map);
  const ground = (x: number, z: number): number => world.terrain?.height(x, z) ?? 0;
  const places = mulberry32(99);
  return Array.from({ length: o.trials }, (_, k) => {
    const h = new Host(world, { rnd: mulberry32(1000 + k), bots: BOTS_ALONE, level: o.level });
    h.stress = false;
    const a = h.addHuman('a', 'Ada')!;
    const say = (n: number, x: number, z: number, f: number): void => void h.handleState('a', { n, p: [Math.round(x * 100), Math.round(ground(x, z) * 100), Math.round(z * 100), 0, 0], f, w: world.loadout[0], rc: a.rc, sh: [], pr: PINE_REV });
    say(1, 0, 0, 64);
    h.step(SIM_DT);
    const b = [...h.ents.values()].find((e) => e.kind === 1)!;
    for (const e of [...h.ents.values()]) if (e.kind === 1 && e !== b) h.ents.delete(e.slot);
    const { p, q } = facing(world, places, o.from, o.to);
    b.yaw = b.brain!.yaw = Math.atan2(-(p[0] - q[0]), -(p[2] - q[2]));
    Object.assign(a, { hp: 100, alive: true, waiting: false, protectUntil: 0 });
    b.protectUntil = Infinity;
    const out: Sighting = { died: Infinity, hits: [], glint: Infinity };
    let x = p[0];
    let dir = 1;
    for (let i = 0; i * SIM_DT < o.secs && a.alive; i++) {
      x += dir * o.speed * SIM_DT;
      if (Math.abs(x - p[0]) > SIDESTEP) dir = -Math.sign(x - p[0]);
      say(i + 2, x, p[2], 4);
      Object.assign(a.body, { x, y: ground(x, p[2]), z: p[2] });
      Object.assign(b.body, { x: q[0], y: q[1], z: q[2] });
      const [hp, fired] = [a.hp, Math.max(...WEAPONS.map((_, w) => b.lastFire[w]))];
      h.step(SIM_DT);
      if (b.scoped && out.glint === Infinity) out.glint = i * SIM_DT;
      if (Math.max(...WEAPONS.map((_, w) => b.lastFire[w])) !== fired) out.hits.push(a.hp < hp);
      if (!a.alive) out.died = i * SIM_DT;
    }
    return out;
  });
}

export const deadWithin = (s: readonly Sighting[], secs: number): number => s.filter((v) => v.died <= secs).length / s.length;
