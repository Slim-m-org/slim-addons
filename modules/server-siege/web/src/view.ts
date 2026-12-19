import { ENEMIES } from './content.ts';
import { LEVELS, posAt } from './levels.ts';
import { flagsOf } from './sim.ts';
import type { Sim } from './sim.ts';
import type { Ev, Phase } from './sim-types.ts';
import { F_SLOW, F_STUN } from './sim-types.ts';
import type { Snap, StateMsg, TowerRow } from './wire.ts';

export interface EnemyView { id: number; type: number; route: number; x: number; y: number; hp: number; flags: number; s: number }

export interface Frame {
  ph: number;
  phase: Phase;
  wave: number;
  lives: number;
  buildT: number;
  spawned: number;
  speed: number;
  ready: number;
  money: number[];
  enemies: EnemyView[];
  towers: TowerRow[];
}

interface Seen { type: number; route: number; target: number; shown: number; hp: number; flags: number; v: number }

const TAU = 0.09;

const speedOf = (type: number, flags: number): number => ENEMIES[type].speed * ((flags & F_SLOW) !== 0 ? 0.6 : 1) * ((flags & F_STUN) !== 0 ? 0 : 1) * ((flags & 32) !== 0 ? 1.5 : 1);

// What a guest knows of the match: the last state, and enemies it walks forward between snapshots.
export class View {
  ep = 0;
  st: StateMsg | null = null;
  last: Snap | null = null;
  private open = false;
  private seen = new Map<number, Seen>();
  private at = 0;
  private lastFrame = 0;

  reset(): void {
    this.seen.clear();
    this.last = null;
  }

  // A new host starts its own count, so its first word is taken whatever epoch it carries.
  follow(): void { this.open = true; }

  private take(ep: number): void {
    if (this.open) { this.open = false; this.ep = ep; this.st = null; this.reset(); }
  }

  onState(s: StateMsg): void {
    this.take(s.ep);
    if (s.ep < this.ep) return;
    if (s.ep > this.ep) { this.ep = s.ep; this.reset(); }
    if (this.st && s.ep === this.st.ep && s.v < this.st.v) return;
    this.st = s;
  }

  onSnap(s: Snap, nowMs: number): Ev[] | null {
    this.take(s.ep);
    if (s.ep < this.ep) return null;
    if (s.ep > this.ep) { this.ep = s.ep; this.reset(); }
    if (this.last && s.n <= this.last.n) return null;
    this.last = s;
    this.at = nowMs;
    const next = new Map<number, Seen>();
    for (let i = 0; i < s.rows.length; i += 5) {
      const id = s.rows[i];
      const type = Math.floor(s.rows[i + 1] / 4);
      const target = s.rows[i + 2] / 10;
      const prev = this.seen.get(id);
      const flags = s.rows[i + 4];
      next.set(id, { type, route: s.rows[i + 1] % 4, target, shown: prev ? prev.shown : target, hp: s.rows[i + 3] / 100, flags, v: speedOf(type, flags) });
    }
    this.seen = next;
    return s.events;
  }

  frame(nowMs: number): Frame | null {
    const s = this.last;
    const st = this.st;
    if (!s || !st) return null;
    const lv = LEVELS[st.settings.level];
    const age = Math.min(0.4, Math.max(0, (nowMs - this.at) / 1000));
    const dt = Math.min(0.1, Math.max(0, (nowMs - this.lastFrame) / 1000));
    this.lastFrame = nowMs;
    const k = 1 - Math.exp(-dt / TAU);
    const enemies: EnemyView[] = [];
    for (const [id, e] of this.seen) {
      const want = e.target + e.v * s.speed * age;
      e.shown += (want - e.shown) * k;
      const r = e.route >= lv.routes.length ? lv.air : lv.routes[e.route];
      const p = posAt(r, e.shown);
      enemies.push({ id, type: e.type, route: e.route, x: p.x, y: p.y, hp: e.hp, flags: e.flags, s: e.shown });
    }
    return { ph: s.ph, phase: s.phase, wave: s.wave, lives: s.lives, buildT: Math.max(0, s.buildT - age), spawned: s.spawned, speed: s.speed, ready: s.ready, money: s.money, enemies, towers: st.towers };
  }
}

export function frameOfSim(s: Sim, ph: number, speed: number, ready: number): Frame {
  return {
    ph, phase: s.phase, wave: s.wave, lives: s.lives, buildT: s.buildT, spawned: s.spawned, speed, ready, money: s.players.map((p) => Math.floor(p.money)),
    enemies: s.enemies.map((e) => ({ id: e.id, type: e.type, route: e.route, x: e.x, y: e.y, hp: Math.max(0, e.hp / e.maxhp), flags: flagsOf(e), s: e.s })),
    towers: s.towerRows(),
  };
}
