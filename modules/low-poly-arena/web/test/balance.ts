// Balance model for the weapons a player may choose. It is a judgement aid, not the game: a steady human with some aim wobble, firing the game's own recoil, spread, damage and reloads.
import { damageAt, kickScale, looseness, partMul, pelletDirs, reloadFor, shotGap, WEAPONS, type WeaponDef } from '../src/combat.ts';
import { absorb, ARMOR_MAX, freshKit, type Kit5 } from '../src/bomb/shop.ts';
import { patternLength, patternStep, recoilStep, recoverRate } from '../src/weapons/recoil.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { AIM, partAt, type Wear } from './target.ts';

export const HP = 100;
export const KIT = [0, 4, 5, 6, 1, 3, 7, 11, 12, 13, 14];
const DEG = 57.2958;
// The share of a pattern a player who knows it does not pull back; the cone past it is not theirs to pull.
const UNPULLED = 0.3;
const WALK = 5.6 * 0.6;

// The wait after the n-th shot (from 0) of a held trigger, burst and spool included.
export const gapAfter = (w: WeaponDef, n: number): number => shotGap(w, n + 1, w.burst ? w.burst - 1 - (n % w.burst) : 0);

export const wearing = (wear: Wear): Kit5 => ({ ...freshKit(0), armor: wear === 'none' ? 0 : ARMOR_MAX, helmet: wear === 'helmet' });

// What a hit takes off somebody in this kit, rounded as the host rounds it, and what it wears off the kit.
export const wound = (kit: Kit5, damage: number, head: boolean): number => Math.max(1, Math.round(absorb(kit, damage, head)));

function gauss(r: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}

// The view between shots, in degrees: what is left of the learned climb and of the scatter that nobody can learn.
class Kick {
  private up = 0;
  private side = 0;
  private at = 0;
  constructor(private readonly w: WeaponDef, private readonly aim: number, private readonly rnd: () => number) {}

  get off(): [number, number] { return [this.side, this.up]; }

  shot(gap: number): void {
    const k = this.at++;
    const n = patternLength(this.w);
    const [up, side] = recoilStep(this.w, k, this.rnd);
    const [climb, lean] = k < n ? [up, side] : [patternStep(this.w, n - 1)[0], 0];
    const steady = (1 - 0.3 * this.aim) * kickScale(this.w, k, gap);
    const ease = Math.exp(-(this.w.interval > 0.5 ? recoverRate(this.w) : 1.2) * gap);
    this.up = (this.up + (climb * UNPULLED + (up - climb)) * steady) * ease;
    this.side = (this.side + (lean * UNPULLED + (side - lean)) * steady) * ease;
  }

  reset(): void { this.up = this.side = this.at = 0; }
}

// Kills one after another with the magazine carried over, a moment apart; the seconds the median player needs.
function fight(wi: number, dist: number, moving: boolean, ads: boolean, o: { kills: number; trials: number; wear: Wear; wobble: number; pace: number }): number {
  const w = WEAPONS[wi];
  if (dist > w.range) return Infinity;
  const rnd = mulberry32(wi * 977 + Math.floor(dist));
  const aim = ads && w.zoom.length ? 1 : 0;
  const loose = looseness(w, aim, moving ? WALK : 0, true);
  const sd = (o.wobble / dist) * DEG;
  const all: number[] = [];
  for (let trial = 0; trial < o.trials; trial++) {
    const kick = new Kick(w, aim, rnd);
    let t = 0, mag = w.mag, n = 0, done = 0, waited = 0;
    while (done < o.kills && n < 900) {
      const kit = wearing(o.wear);
      const px = gauss(rnd) * sd, py = gauss(rnd) * sd;
      let hp = HP, pull = 0;
      if (done) t += 0.8;
      kick.reset();
      while (hp > 0 && n < 900) {
        if (mag === 0) { t += Math.max(0, reloadFor(w, 0) - waited); mag = w.mag; pull = 0; kick.reset(); }
        const [side, up] = kick.off;
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * loose;
        const bx = px + gauss(rnd) * sd * 0.5 + side + Math.cos(a) * r;
        const by = py + gauss(rnd) * sd * 0.5 + up + Math.sin(a) * r;
        let dmg = 0, head = false;
        for (const d of pelletDirs(0, 0, Math.floor(rnd() * 0xffffffff), w)) {
          const x = ((Math.atan2(-d[0], -d[2]) * DEG + bx) / DEG) * dist;
          const y = AIM.body + ((Math.asin(d[1]) * DEG + by) / DEG) * dist;
          const part = partAt(x, y);
          if (part) dmg += damageAt(w, dist) * partMul(w, part);
          head ||= part === 'head';
        }
        if (dmg > 0) hp -= wound(kit, dmg, head);
        mag--; n++;
        const inBurst = w.burst ? (pull + 1) % w.burst !== 0 : false;
        const gap = Math.max(gapAfter(w, pull++), inBurst ? 0 : o.pace);
        kick.shot(gap);
        waited = hp > 0 ? gap : 0;
        t += waited;
      }
      if (hp <= 0) done++;
    }
    all.push(done >= o.kills ? t : Infinity);
  }
  all.sort((x, y) => x - y);
  return all[Math.floor(all.length / 2)];
}

// Seconds a player may wait between pulls to let the view settle; they use whichever serves the gun and the range.
const PACES = [0, 0.25, 0.56];
const best = (run: (pace: number) => number): number => Math.min(...PACES.map(run));

// A player who aims fairly well at a chest: the aim wobbles by `wobble` metres at the target, and most of a learned pattern is pulled down.
export const sim = (wi: number, dist: number, moving: boolean, ads: boolean, trials = 2000, wear: Wear = 'none', wobble = 0.2): number => best((pace) => fight(wi, dist, moving, ads, { kills: 1, trials, wear, wobble, pace }));

// Four enemies one after another, a moment apart, with the magazine carried over.
export const chain = (wi: number, dist: number, moving: boolean, kills = 4, trials = 800): number => best((pace) => fight(wi, dist, moving, false, { kills, trials, wear: 'none', wobble: 0.2, pace }));
