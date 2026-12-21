// Balance model for the weapons a player may choose. It is a judgement aid, not the game: a steady human with some aim wobble.
import { WEAPONS, damageAt, looseness, pelletDirs, shotGap } from '../src/combat.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

const HP = 100;
export const KIT = [0, 4, 5, 6, 1, 3, 7, 11, 12, 13, 14];
const perShot = (w: typeof WEAPONS[number], d: number): number => damageAt(w, d) * w.pellets;

// The wait after the n-th shot (from 0) of a held trigger, burst and spool included.
const gapAfter = (w: typeof WEAPONS[number], n: number): number => shotGap(w, n + 1, w.burst ? w.burst - 1 - (n % w.burst) : 0);

// Every shot hits the chest: the weapon's own numbers, with nothing else in the way.
export function ideal(wi: number, head: boolean, d = 10): number {
  const w = WEAPONS[wi];
  const per = head ? damageAt(w, d) * w.headMul * w.pellets : perShot(w, d);
  const shots = Math.ceil(HP / per);
  let t = 0;
  for (let n = 0; n < shots - 1; n++) t += gapAfter(w, n);
  return t + w.reload * Math.floor((shots - 1) / w.mag);
}

// Where each pellet of one shot lands, in degrees off the aim, from the same pattern the host uses.
function pattern(w: typeof WEAPONS[number], rnd: () => number): Array<[number, number]> {
  const seed = Math.floor(rnd() * 0xffffffff);
  return pelletDirs(0, 0, seed, w).map((d) => [(Math.atan2(-d[0], -d[2]) * 180) / Math.PI, (Math.asin(d[1]) * 180) / Math.PI]);
}

function gauss(r: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}

// A player who aims fairly well: the aim wobbles by `wobble` metres at the target, recoil is mostly pulled down.
export function sim(wi: number, dist: number, moving: boolean, ads: boolean, trials = 4000, wobble = 0.2): number {
  const w = WEAPONS[wi];
  const rnd = mulberry32(wi * 977 + Math.floor(dist));
  if (dist > w.range) return Infinity;
  const aim = ads && w.zoom.length ? 1 : 0;
  const loose = looseness(w, aim, moving ? 5.6 * 0.6 : 0, true);
  const deg = (m: number): number => (m / dist) * 57.3;
  const hw = deg(0.3), hh = deg(0.85);
  const sd = deg(wobble);
  const ts: number[] = [];
  for (let k = 0; k < trials; k++) {
    let hp = HP, t = 0, mag = w.mag, climb = 0, burst = 0, n = 0;
    const px = gauss(rnd) * sd, py = gauss(rnd) * sd;
    while (hp > 0 && n < 600) {
      if (mag === 0) { t += w.reload; mag = w.mag; burst = 0; climb = 0; }
      // The shot leaves before its own kick lifts the view.
      const resid = climb * 0.3;
      climb = climb * Math.exp(-1.2 * w.interval) + Math.min(w.kick + w.climb * burst, w.kick * 2) * (1 - 0.3 * aim);
      const sway = w.sway * 0.3 * Math.sin(burst * 0.55 + 0.4);
      let dmg = 0;
      const base = (): [number, number] => {
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * loose;
        return [px + gauss(rnd) * sd * 0.5 + sway + Math.cos(a) * r, py + gauss(rnd) * sd * 0.5 + resid + Math.sin(a) * r];
      };
      const [bx, by] = base();
      for (const [px2, py2] of pattern(w, rnd)) {
        if (Math.abs(bx + px2) < hw && Math.abs(by + py2) < hh) dmg += damageAt(w, dist);
      }
      hp -= dmg; mag--; burst++; n++;
      if (hp > 0) t += gapAfter(w, n - 1);
    }
    ts.push(hp > 0 ? Infinity : t);
  }
  ts.sort((a, b) => a - b);
  return ts[Math.floor(ts.length / 2)];
}

// Four enemies one after another, a second apart, with the magazine carried over.
export function chain(wi: number, dist: number, moving: boolean, kills = 4, trials = 1500): number {
  const w = WEAPONS[wi];
  const rnd = mulberry32(wi * 31 + 5);
  if (dist > w.range) return Infinity;
  const loose = looseness(w, 0, moving ? 5.6 * 0.6 : 0, true);
  const deg = (m: number): number => (m / dist) * 57.3;
  const hw = deg(0.3), hh = deg(0.85), sd = deg(0.2);
  const all: number[] = [];
  for (let k = 0; k < trials; k++) {
    let t = 0, mag = w.mag, climb = 0, burst = 0, done = 0, n = 0;
    while (done < kills && n < 2000) {
      let hp = HP;
      const px = gauss(rnd) * sd, py = gauss(rnd) * sd;
      t += done ? 0.8 : 0;
      burst = 0; climb = 0;
      while (hp > 0 && n < 2000) {
        if (mag === 0) { t += w.reload; mag = w.mag; burst = 0; climb = 0; }
        const resid = climb * 0.3, sway = w.sway * 0.3 * Math.sin(burst * 0.55 + 0.4);
        climb = climb * Math.exp(-1.2 * w.interval) + Math.min(w.kick + w.climb * burst, w.kick * 2);
        const a0 = rnd() * Math.PI * 2, r0 = Math.sqrt(rnd()) * loose;
        const bx = px + gauss(rnd) * sd * 0.5 + sway + Math.cos(a0) * r0, by = py + gauss(rnd) * sd * 0.5 + resid + Math.sin(a0) * r0;
        for (const [px2, py2] of pattern(w, rnd)) {
          if (Math.abs(bx + px2) < hw && Math.abs(by + py2) < hh) hp -= damageAt(w, dist);
        }
        mag--; burst++; n++;
        if (hp > 0) t += gapAfter(w, burst - 1);
      }
      if (hp <= 0) done++;
    }
    all.push(done >= kills ? t : Infinity);
  }
  all.sort((a, b) => a - b);
  return all[Math.floor(all.length / 2)];
}
