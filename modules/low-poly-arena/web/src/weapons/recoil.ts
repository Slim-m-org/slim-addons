// The kick of each shot as data: fire kept up climbs along the weapon's own pattern for its first shots, then scatters in a cone.
import type { WeaponDef } from '../combat.ts';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';

// Fire kept up past the pattern kicks this much more, at most, than the pattern's last step.
const CONE_UP = 0.35;
const CONE_SIDE = 1.6;

interface Shape { freq: number; phase: number; lean: number }

const shapes = new Map<string, Shape>();

// Each weapon's sideways wander is its own and never changes, so it can be learned; it is drawn from the name, not the list position.
function shapeOf(w: WeaponDef): Shape {
  const had = shapes.get(w.name);
  if (had) return had;
  let h = 2166136261;
  for (let i = 0; i < w.name.length; i++) h = Math.imul(h ^ w.name.charCodeAt(i), 16777619);
  const r = mulberry32(h >>> 0);
  const shape = { freq: 0.4 + r() * 0.3, phase: r() * Math.PI * 2, lean: (r() - 0.5) * 0.6 };
  shapes.set(w.name, shape);
  return shape;
}

export const patternLength = (w: WeaponDef): number => w.pattern ?? (w.auto ? 12 : 3);

// The pattern's step for shot `k` of a held trigger, in degrees (up, right), before handling and stance scale it.
export function patternStep(w: WeaponDef, k: number): [number, number] {
  const s = shapeOf(w);
  const up = Math.min(w.kick + w.climb * k, w.kick * 2);
  return [up, w.sway * (Math.sin(k * s.freq + s.phase) * 0.8 + s.lean)];
}

// The kick of shot `k`: the pattern while it lasts, then anywhere in a cone around where the pattern ended.
export function recoilStep(w: WeaponDef, k: number, rnd: () => number): [number, number] {
  const n = patternLength(w);
  if (k < n) return patternStep(w, k);
  const [up] = patternStep(w, n - 1);
  return [up * (1 + CONE_UP * (rnd() - 0.5) * 2), w.sway * CONE_SIDE * (rnd() - 0.5) * 2];
}

// The whole pattern as the view travels it, in degrees from where the first shot left: what the owner learns to pull against.
export function patternPath(w: WeaponDef): Array<[number, number]> {
  const out: Array<[number, number]> = [[0, 0]];
  let up = 0;
  let side = 0;
  for (let k = 0; k < patternLength(w) - 1; k++) {
    const [p, y] = patternStep(w, k);
    up += p;
    side += y;
    out.push([up, side]);
  }
  return out;
}

// How quickly the view settles once the shooting stops, per second.
export const recoverRate = (w: WeaponDef): number => w.recover ?? 7;

// Seconds without a shot after which the pattern starts over: the gun's own wait, then until the view has settled to a quarter.
export const patternPause = (w: WeaponDef): number => w.interval + Math.log(4) / recoverRate(w);
