// Where a shot lands on this page's screen, from what the page knows: the world, the drawn players and the night's foes.
import { raycastWorld, type WeaponDef } from './combat.ts';
import { rayEntity, type Stance } from './hitbox.ts';
import { dirFrom } from './util.ts';
import { swingTarget } from './meleehit.ts';
import type { World } from './world.ts';
import type { ViewEnt } from './interp.ts';

export interface Trace { d?: number[]; best: number; hitEnt: boolean; victim: number; shielded: boolean; wall: ReturnType<typeof raycastWorld> }

export interface TraceScene {
  world: World;
  views: readonly ViewEnt[];
  allied(a: number, b: number): boolean;
  stance(slot: number): Stance;
  // Distance to the nearest foe along the ray, if closer than the limit.
  foe(o: number[], d: number[], limit: number): number | null;
}

// Where a ray from `o` ends on this page's screen: the wall, somebody drawn there, or a foe.
export function traceRay(sc: TraceScene, o: number[], d: number[], range: number, shooter: number, skipPlayers = false): Trace {
  let best = range;
  const out: Trace = { best, hitEnt: false, victim: -1, shielded: false, wall: raycastWorld(sc.world, o[0], o[1], o[2], d[0], d[1], d[2], range) };
  if (out.wall) best = out.wall.t;
  for (const v of sc.views) {
    if (skipPlayers || !v.alive || v.slot === shooter || sc.allied(shooter, v.slot)) continue;
    const h = rayEntity(o[0], o[1], o[2], d[0], d[1], d[2], { ...v, ...sc.stance(v.slot) });
    if (h && h.t < best) {
      best = h.t;
      out.hitEnt = true;
      out.victim = v.slot;
      out.shielded = v.protect;
    }
  }
  const foe = sc.foe(o, d, best);
  if (foe !== null) {
    best = foe;
    out.hitEnt = true;
    out.victim = -1;
  }
  out.best = best;
  return out;
}

// A blow lands on the nearest body in its cone, the same pick the host makes.
export function swingTrace(sc: TraceScene, o: number[], yaw: number, w: WeaponDef, shooter: number): (Trace & { d: number[] }) | null {
  const cands = sc.views.filter((v) => v.alive && v.slot !== shooter && !sc.allied(shooter, v.slot)).map((v) => ({ who: v, pose: { ...v, ...sc.stance(v.slot) } }));
  const hit = swingTarget(sc.world, o, yaw, w, cands);
  if (!hit) return null;
  const at = hit.contact.at;
  const len = Math.hypot(at[0] - o[0], at[1] - o[1], at[2] - o[2]) || 1;
  return { d: [(at[0] - o[0]) / len, (at[1] - o[1]) / len, (at[2] - o[2]) / len], best: len, hitEnt: true, victim: hit.who.slot, shielded: hit.who.protect, wall: null };
}


// Where your own gun's muzzle is: ahead of it, off to the side at the hip and below it.
export function muzzleStart(o: number[], yaw: number, pitch: number, aim: number): number[] {
  const f = dirFrom(yaw, pitch);
  const side = 0.07 * (1 - aim);
  return [o[0] + f[0] * 0.8 + Math.cos(yaw) * side, o[1] + f[1] * 0.8 - 0.07, o[2] + f[2] * 0.8 - Math.sin(yaw) * side];
}

// Where your own tracer leaves: the muzzle at the hip, and the line of sight once the sights are up.
export function tracerStart(o: number[], yaw: number, pitch: number, aim: number): number[] {
  const f = dirFrom(yaw, pitch);
  const hip = 1 - aim;
  const m = muzzleStart(o, yaw, pitch, aim);
  const on = [o[0] + f[0] * 0.8, o[1] + f[1] * 0.8, o[2] + f[2] * 0.8];
  return m.map((v, i) => on[i] + (v - on[i]) * hip);
}
