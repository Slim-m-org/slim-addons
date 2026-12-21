// The balance table: every number comes from the weapon table and the same damage, falloff and pellet code the host runs.
import { cadence, damageAt, partMul, pelletDirs, reloadFor, WEAPONS } from '../src/combat.ts';
import { gapAfter, HP, wearing, wound } from './balance.ts';
import { AIM, CHEST, partAt, type Wear } from './target.ts';

export const BANDS = [5, 15, 30, 60] as const;
const SEEDS = 48;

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

// Shots to put down somebody wearing this, every one landing: the shop's own armour and the host's own rounding, wearing through included.
export function shotsToKill(wi: number, d: number, at: 'body' | 'head', wear: Wear = 'none'): number {
  const per = perShot(wi, d, at);
  if (per < 0.5) return Infinity;
  const kit = wearing(wear);
  let hp = HP;
  for (let n = 1; ; n++) {
    hp -= wound(kit, per, at === 'head');
    if (hp <= 0) return n;
  }
}

// Seconds from the first shot to the kill with every shot landing, magazine changes included.
export function ttk(wi: number, d: number, at: 'body' | 'head', wear: Wear = 'none'): number {
  const w = WEAPONS[wi];
  const shots = shotsToKill(wi, d, at, wear);
  if (!Number.isFinite(shots)) return Infinity;
  let t = 0;
  for (let n = 0; n < shots - 1; n++) t += (n + 1) % w.mag === 0 ? Math.max(reloadFor(w, 0), gapAfter(w, n % w.mag)) : gapAfter(w, n % w.mag);
  return t;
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

// The rows of the tables in the weapon doc, one per weapon a player can hold: first nobody armoured, then with what the 5v5 shop sells.
// Armour alone never helps the head and a helmet never helps the body, so these two numbers cover every kit.
export function tableRows(ids: readonly number[]): string[] {
  const row = (cells: string[]): string => `| ${cells.join(' | ')} |`;
  const rule = (n: number): string => `|${'---|'.repeat(n)}`;
  const both = (i: number, d: number, body: Wear, head: Wear): string => `${fmt(ttk(i, d, 'body', body))} / ${fmt(ttk(i, d, 'head', head))}`;
  return [
    row(['Weapon', ...BANDS.map((d) => `${d} m body / head`), 'Damage a magazine (15 m)', 'Effective range']),
    rule(BANDS.length + 3),
    ...ids.map((i) => row([WEAPONS[i].name, ...BANDS.map((d) => both(i, d, 'none', 'none')), `${Math.round(perMag(i, 15))}`, `${effectiveRange(i)} m`])),
    '',
    row(['Weapon', ...BANDS.map((d) => `${d} m armoured body / helmeted head`)]),
    rule(BANDS.length + 1),
    ...ids.map((i) => row([WEAPONS[i].name, ...BANDS.map((d) => both(i, d, 'armour', 'helmet'))])),
  ];
}
