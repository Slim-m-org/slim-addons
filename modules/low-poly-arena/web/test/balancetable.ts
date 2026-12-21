// The balance table: every number comes from the weapon table and the same damage, falloff and pellet code the host runs.
import { cadence, damageAt, partMul, pelletDirs, shotGap, WEAPONS, type WeaponDef } from '../src/combat.ts';

const HP = 100;
export const BANDS = [5, 15, 30, 60] as const;

// The target as the hit box draws it, in metres from the ground: the head, the chest and the legs.
const HEAD = { y: 1.62, r: 0.155 };
const CHEST = { x: 0.23, y0: 0.86, y1: 1.47 };
const LEGS = { x: 0.19, y0: 0, y1: 0.86 };
const AIM = { body: 1.2, head: HEAD.y };
const SEEDS = 48;

const partAt = (x: number, y: number): 'head' | 'body' | 'limb' | null => {
  if (Math.hypot(x, y - HEAD.y) <= HEAD.r) return 'head';
  if (Math.abs(x) <= CHEST.x && y >= CHEST.y0 && y <= CHEST.y1) return 'body';
  if (Math.abs(x) <= LEGS.x && y >= LEGS.y0 && y < LEGS.y1) return 'limb';
  return null;
};

// What one pull does to a target `d` metres away, aimed at its chest or head: a bullet lands on the point, pellets fall where their pattern puts them.
export function perShot(wi: number, d: number, at: 'body' | 'head'): number {
  const w = WEAPONS[wi];
  if (d > w.range) return 0;
  if (w.pellets === 1) return damageAt(w, d) * partMul(w, at);
  let sum = 0;
  for (let s = 1; s <= SEEDS; s++) {
    for (const v of pelletDirs(0, 0, s * 7919, w)) {
      const x = (Math.atan2(-v[0], -v[2]) * d);
      const y = AIM[at] + Math.asin(v[1]) * d;
      const part = partAt(x, y);
      if (part) sum += damageAt(w, d) * partMul(w, part);
    }
  }
  return sum / SEEDS;
}

const gapAfter = (w: WeaponDef, n: number): number => shotGap(w, n + 1, w.burst ? w.burst - 1 - (n % w.burst) : 0);

export function shotsToKill(wi: number, d: number, at: 'body' | 'head'): number {
  const per = perShot(wi, d, at);
  return per < 0.5 ? Infinity : Math.ceil(HP / per - 1e-9);
}

// Seconds from the first shot to the kill with every shot landing, magazine changes included.
export function ttk(wi: number, d: number, at: 'body' | 'head'): number {
  const w = WEAPONS[wi];
  const shots = shotsToKill(wi, d, at);
  if (!Number.isFinite(shots)) return Infinity;
  let t = 0;
  for (let n = 0; n < shots - 1; n++) t += gapAfter(w, n);
  return t + w.reload * Math.floor((shots - 1) / w.mag);
}

// Damage a second over a held trigger, ignoring reloads.
export const dps = (wi: number, d: number): number => perShot(wi, d, 'body') / cadence(WEAPONS[wi]);

export const perMag = (wi: number, d: number): number => perShot(wi, d, 'body') * WEAPONS[wi].mag;

// The furthest distance at which the body kill takes at most half again as long as up close, and an aimed bullet still stays on a chest.
export function effectiveRange(wi: number): number {
  const w = WEAPONS[wi];
  const near = ttk(wi, 5, 'body');
  let best = 0;
  for (let d = 1; d <= w.range; d++) {
    const cone = Math.tan((w.spreadDeg * Math.PI) / 180) * d;
    if (ttk(wi, d, 'body') <= Math.max(near * 1.5, near + 0.05) && (w.pellets > 1 || cone <= CHEST.x)) best = d;
    else break;
  }
  return best;
}

const fmt = (s: number): string => (Number.isFinite(s) ? s.toFixed(2) : '-');

// The rows of the table in the weapon doc, one per weapon a player can hold.
export function tableRows(ids: readonly number[]): string[] {
  const head = `| Weapon | ${BANDS.map((d) => `${d} m body / head`).join(' | ')} | Damage a magazine (15 m) | Effective range |`;
  const rule = `|---|${BANDS.map(() => '---').join('|')}|---|---|`;
  const rows = ids.map((i) => `| ${WEAPONS[i].name} | ${BANDS.map((d) => `${fmt(ttk(i, d, 'body'))} / ${fmt(ttk(i, d, 'head'))}`).join(' | ')} | ${Math.round(perMag(i, 15))} | ${effectiveRange(i)} m |`);
  return [head, rule, ...rows];
}
