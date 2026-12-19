import { ENEMIES } from './content.ts';
import { EV_BAN, EV_BOOM, EV_BOSS, EV_BUILT, EV_COMBO, EV_DIE, EV_END, EV_FAIL, EV_GRILL, EV_GROAN, EV_HAMMER, EV_LAND, EV_LEAK, EV_LOB, EV_MINE, EV_PULSE, EV_SOLD, EV_SPLIT, EV_THROW, EV_UPGRADED, EV_WAVE, EV_ZAP } from './sim-types.ts';
import type { Ev } from './sim-types.ts';
import { whyText } from './host.ts';

export interface FxHooks { sound(name: string, x?: number): void; slot(): number; tower(id: number): { x: number; y: number } | undefined }

interface Shot { x0: number; y0: number; x1: number; y1: number; t: number; dur: number; variant: number }
interface Ring { x: number; y: number; r: number; t: number; dur: number; w: number; color: string }
interface Zap { pts: number[]; t: number }
interface Patch { x: number; y: number; r: number; t: number; dur: number; kind: 'plush' | 'fire'; variant: number }
interface Puff { x: number; y: number; vx: number; vy: number; t: number; dur: number; size: number; color: string }
interface Text { x: number; y: number; s: string; t: number; color: string; n: number }
interface Crack { x: number; y: number; r: number; t: number; seed: number }
interface Fling { type: number; x: number; y: number; dx: number; dy: number; t: number }
interface Slam { x: number; y: number; t: number; r: number }
export interface Banner { text: string; sub: string; t: number; boss: boolean }

const q = (n: number): number => n / 10;
// The gigachad winds up this long before the ground takes the hit.
const WINDUP = 0.25;
const PUFF_COLORS = ['#e8ecf0', '#c9d1da', '#e0b43a', '#d4553f'];

const KEEP = 400;

export class Fx {
  shots: Shot[] = [];
  rings: Ring[] = [];
  zaps: Zap[] = [];
  patches: Patch[] = [];
  puffs: Puff[] = [];
  texts: Text[] = [];
  slams: Slam[] = [];
  cracks: Crack[] = [];
  charges: Array<{ x: number; y: number; r: number; t: number }> = [];
  flings: Fling[] = [];
  private later: Array<{ t: number; fn: () => void }> = [];
  private lastPulse: { x: number; y: number } | null = null;
  mines = new Map<number, { x: number; y: number; t: number }>();
  acts = new Map<number, { t: number; power: number }>();
  banner: Banner | null = null;
  notice: { text: string; t: number; good?: boolean } | null = null;
  shake = 0;
  shakeScale = 1;
  flash = 0;
  private seed = 1;

  constructor(private readonly h: FxHooks) {}

  private rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  clear(): void {
    this.shots = []; this.rings = []; this.zaps = []; this.patches = []; this.puffs = []; this.texts = []; this.slams = []; this.cracks = []; this.charges = []; this.flings = []; this.later = [];
    this.mines.clear();
    this.acts.clear();
    this.banner = null;
    this.shake = 0;
  }

  // Numbers that land close together in time and place are added up, so a crowd dying leaves one number, not a smear.
  private text(x: number, y: number, s: string, color: string): void {
    const near = this.texts.find((t) => t.color === color && t.t < 0.45 && Math.hypot(t.x - x, t.y - y) < 1.1);
    if (near) {
      near.n += 1;
      near.s = color === '#e0b43a' ? `+${(Number(near.s.slice(1)) || 0) + (Number(s.slice(1)) || 0)}` : `${s} x${near.n}`;
      near.t = Math.min(near.t, 0.15);
      return;
    }
    this.texts.push({ x, y, s, t: 0, color, n: 1 });
    if (this.texts.length > 10) this.texts.shift();
  }

  private slamGround(x: number, y: number, rad: number, big: boolean): void {
    this.rings.push({ x, y, r: rad, t: 0, dur: 0.6, w: big ? 0.26 : 0.2, color: '#f1e7d0' });
    this.rings.push({ x, y, r: rad * 0.45, t: 0, dur: 0.3, w: 0.3, color: '#fff2c4' });
    this.rings.push({ x, y, r: rad * 0.7, t: -0.08, dur: 0.5, w: 0.08, color: '#e0b43a' });
    this.cracks.push({ x, y, r: rad, t: 0, seed: Math.floor(this.rnd() * 1000) });
    for (let i = 0; i < (big ? 22 : 12); i++) {
      const a = this.rnd() * Math.PI * 2;
      const v = (0.9 + this.rnd() * 1.5) * (big ? 1.4 : 1);
      this.puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2.2, t: 0, dur: 0.7 + this.rnd() * 0.4, size: (big ? 0.1 : 0.07) + this.rnd() * 0.09, color: i % 3 ? '#8a7a68' : '#5e5448' });
    }
    this.burst(x, y, big ? 14 : 8, '#e0b43a', 1.8);
    this.shake = Math.max(this.shake, big ? 16 : 10);
    this.h.sound(big ? 'quake' : 'flex', x);
  }

  private act(id: number, power = 1): void { this.acts.set(id, { t: 0, power }); }

  private burst(x: number, y: number, n: number, color: string, speed = 1.2, size = 0.07): void {
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * Math.PI * 2;
      const v = (0.3 + this.rnd()) * speed;
      this.puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.3, t: 0, dur: 0.45 + this.rnd() * 0.3, size: size * (0.6 + this.rnd()), color });
    }
  }

  events(list: Ev[]): void {
    for (const e of list) this.one(e);
    this.trim();
  }

  // Effects are only aged when a frame is drawn, so a page that is not drawing must not keep every one it was sent.
  private trim(): void {
    this.shots = this.shots.slice(-KEEP); this.rings = this.rings.slice(-KEEP); this.zaps = this.zaps.slice(-KEEP); this.patches = this.patches.slice(-KEEP);
    this.puffs = this.puffs.slice(-KEEP); this.texts = this.texts.slice(-KEEP); this.slams = this.slams.slice(-KEEP); this.cracks = this.cracks.slice(-KEEP);
    this.charges = this.charges.slice(-KEEP); this.flings = this.flings.slice(-KEEP); this.later = this.later.slice(-KEEP);
  }

  private one(e: Ev): void {
    const h = this.h;
    switch (e[0]) {
      case EV_LOB: {
        const t = h.tower(e[1]);
        if (!t) break;
        this.act(e[1]);
        this.shots.push({ x0: t.x, y0: t.y - 0.3, x1: q(e[2]), y1: q(e[3]), t: 0, dur: e[4] / 1000, variant: e[5] });
        h.sound('throw', t.x);
        break;
      }
      case EV_LAND:
        this.rings.push({ x: q(e[1]), y: q(e[2]), r: q(e[3]), t: 0, dur: 0.3, w: 0.05, color: '#f1e7d0' });
        this.burst(q(e[1]), q(e[2]), 6, '#f1e7d0', 0.9);
        if (e[5] > 0) this.patches.push({ x: q(e[1]), y: q(e[2]), r: Math.max(0.5, q(e[3])), t: 0, dur: e[5] / 1000, kind: 'plush', variant: e[4] });
        h.sound('thud', q(e[1]));
        break;
      case EV_PULSE: {
        const t = h.tower(e[1]);
        if (!t) break;
        this.lastPulse = { x: t.x, y: t.y };
        this.acts.set(e[1], { t: -WINDUP, power: 1 });
        const big = e[3] >= 3;
        const rad = q(e[2]);
        h.sound('flex', t.x);
        this.charges.push({ x: t.x, y: t.y, r: rad, t: 0 });
        this.later.push({ t: WINDUP, fn: () => this.slamGround(t.x, t.y, rad, big) });
        break;
      }
      case EV_THROW: {
        const from = this.lastPulse;
        const x = q(e[2]);
        const y = q(e[3]);
        const d = from ? Math.hypot(x - from.x, y - from.y) || 1 : 1;
        const dx = from ? (x - from.x) / d : 1;
        const dy = from ? (y - from.y) / d : 0;
        this.later.push({ t: WINDUP, fn: () => { this.flings.push({ type: e[1], x, y, dx, dy, t: 0 }); } });
        break;
      }
      case EV_ZAP: {
        const t = h.tower(e[1]);
        if (!t) break;
        this.act(e[1]);
        const pts = [t.x, t.y - 0.25];
        for (let i = 2; i + 1 < e.length; i += 2) pts.push(q(e[i]), q(e[i + 1]));
        this.zaps.push({ pts, t: 0 });
        h.sound('zap', t.x);
        break;
      }
      case EV_HAMMER: {
        const t = h.tower(e[1]);
        if (t) this.act(e[1]);
        this.slams.push({ x: q(e[2]), y: q(e[3]), t: 0, r: q(e[4]) });
        this.rings.push({ x: q(e[2]), y: q(e[3]), r: q(e[4]), t: 0, dur: 0.35, w: 0.07, color: '#8ec7e8' });
        this.shake = Math.max(this.shake, 2.5);
        h.sound('bonk', q(e[2]));
        break;
      }
      case EV_GROAN: {
        const t = h.tower(e[1]);
        if (!t) break;
        this.act(e[1]);
        this.rings.push({ x: t.x, y: t.y, r: q(e[2]), t: 0, dur: 0.5, w: 0.05, color: '#e0b43a' });
        h.sound('groan', t.x);
        break;
      }
      case EV_GRILL:
        this.patches.push({ x: q(e[2]), y: q(e[3]), r: q(e[4]), t: 0, dur: e[5] / 1000, kind: 'fire', variant: 0 });
        h.sound('whoosh', q(e[2]));
        break;
      case EV_MINE:
        this.mines.set(e[1], { x: q(e[2]), y: q(e[3]), t: 0 });
        h.sound('click', q(e[2]));
        break;
      case EV_BOOM:
        this.mines.delete(e[1]);
        this.rings.push({ x: q(e[2]), y: q(e[3]), r: q(e[4]), t: 0, dur: 0.3, w: 0.09, color: '#e0a63a' });
        this.burst(q(e[2]), q(e[3]), 12, '#d4553f', 1.6);
        this.shake = Math.max(this.shake, 3);
        h.sound('boom', q(e[2]));
        break;
      case EV_DIE: {
        const x = q(e[2]);
        const y = q(e[3]);
        const boss = ENEMIES[e[1]]?.boss;
        this.burst(x, y, boss ? 26 : 6, PUFF_COLORS[e[1] % PUFF_COLORS.length], boss ? 2 : 1);
        if (e[4] === h.slot() && e[5] > 0) this.text(x, y - 0.2, `+${e[5]}`, '#e0b43a');
        if (boss) { this.shake = Math.max(this.shake, 10); this.flash = 0.35; }
        h.sound(boss ? 'bossdie' : 'pop', x);
        break;
      }
      default:
        this.oneMisc(e);
    }
  }

  private oneMisc(e: Ev): void {
    const h = this.h;
    switch (e[0]) {
      case EV_BAN:
        this.text(q(e[1]), q(e[2]) - 0.3, 'BANNED', '#8ec7e8');
        break;
      case EV_COMBO:
        this.burst(q(e[1]), q(e[2]), 7, '#ffb347', 1.3);
        this.text(q(e[1]), q(e[2]) - 0.4, 'COMBO', '#ffb347');
        h.sound('click', q(e[1]));
        break;
      case EV_SPLIT:
        this.burst(q(e[1]), q(e[2]), 5, '#9bb7e0', 0.8);
        break;
      case EV_LEAK:
        this.flash = 0.25;
        this.texts.push({ x: q(e[2]), y: q(e[3]), s: `-${e[1]}`, t: 0, color: '#d4756b', n: 1 });
        this.shake = Math.max(this.shake, 3 + e[1] * 0.4);
        h.sound('leak');
        break;
      case EV_WAVE:
        this.banner = { text: `Wave ${e[1]}`, sub: '', t: 0, boss: false };
        h.sound('wave');
        break;
      case EV_BOSS:
        this.banner = { text: ENEMIES[e[1]].name, sub: ENEMIES[e[1]].note, t: 0, boss: true };
        h.sound('boss');
        break;
      case EV_BUILT:
        { const t = h.tower(e[1]); if (t) { this.burst(t.x, t.y + 0.2, 8, '#f1e7d0', 1); this.act(e[1], 0.5); } h.sound('build'); }
        break;
      case EV_UPGRADED:
        { const t = h.tower(e[1]); if (t) { this.burst(t.x, t.y, 10, '#e0b43a', 1.4); this.rings.push({ x: t.x, y: t.y, r: 0.7, t: 0, dur: 0.4, w: 0.05, color: '#e0b43a' }); } h.sound('upgrade'); }
        break;
      case EV_SOLD:
        this.burst(e[1] + 0.5, e[2] + 0.5, 8, '#e0b43a', 1);
        h.sound('sell');
        break;
      case EV_END:
        h.sound(e[1] ? 'win' : 'lose');
        break;
      case EV_FAIL:
        this.notice = { text: whyText(e[1]), t: 0 };
        h.sound('deny');
        break;
      default:
    }
  }

  update(dt: number): void {
    const age = <T extends { t: number; dur?: number }>(list: T[], max: (x: T) => number): T[] => {
      for (const x of list) x.t += dt;
      return list.filter((x) => x.t < max(x));
    };
    this.shots = age(this.shots, (s) => s.dur);
    this.rings = age(this.rings, (r) => r.dur);
    this.zaps = age(this.zaps, () => 0.18);
    this.patches = age(this.patches, (p) => p.dur);
    this.slams = age(this.slams, () => 0.3);
    this.cracks = age(this.cracks, () => 1.6);
    this.charges = age(this.charges, () => WINDUP);
    this.flings = age(this.flings, () => 0.6);
    for (const l of this.later) l.t -= dt;
    for (const l of this.later.filter((x) => x.t <= 0)) l.fn();
    this.later = this.later.filter((l) => l.t > 0);
    this.texts = age(this.texts, () => 0.9);
    for (const p of this.puffs) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 1.5 * dt; }
    this.puffs = this.puffs.filter((p) => p.t < p.dur);
    for (const m of this.mines.values()) m.t += dt;
    for (const a of this.acts.values()) a.t += dt;
    for (const [id, a] of this.acts) if (a.t > 0.8) this.acts.delete(id);
    if (this.banner) { this.banner.t += dt; if (this.banner.t > 2.4) this.banner = null; }
    if (this.notice) { this.notice.t += dt; if (this.notice.t > (this.notice.good ? 4 : 1.8)) this.notice = null; }
    this.shake = Math.max(0, this.shake - dt * 22);
    this.flash = Math.max(0, this.flash - dt);
  }

  actOf(id: number): number {
    const a = this.acts.get(id);
    if (!a) return 0;
    if (a.t < 0) return a.power * (1 - -a.t / WINDUP) * 0.9;
    return Math.max(0, (1 - a.t / 0.5) * a.power);
  }

  get shakePx(): number { return this.shake * this.shakeScale; }
}
