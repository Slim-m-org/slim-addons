import { CLEAR_NAMES } from './rubble.ts';
import type { EngineEvent } from './engine.ts';
import { SHAPES } from './pieces.ts';
import type { Sound } from './audio.ts';
import { HIDDEN } from './consts.ts';

export interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string }
export interface Popup { text: string; sub: string; t: number; life: number; tone: 'good' | 'hot' | 'bad' }
export interface Sweep { rows: number[]; snap: number[][]; kept: number[]; t: number }
export interface Glow { cells: Array<readonly [number, number]>; kind: number; t: number }
export interface Streak { x: number; y0: number; y1: number; kind: number; t: number }

export interface FxHooks { sound(name: Sound, n?: number, run?: number): void }

const SWEEP_S = 0.34;
const GLOW_S = 0.16;

// The moment-to-moment feedback on the player's own quarry. Coordinates are cells of the board, row 0 at the top of the grid.
export class Fx {
  sparks: Spark[] = [];
  popups: Popup[] = [];
  sweeps: Sweep[] = [];
  glows: Glow[] = [];
  streaks: Streak[] = [];
  shake = 0;
  shakeScale = 1;
  rise = 0;
  riseT = 1;
  dropT = 1;
  pulse = 0;
  private seed = 1;

  constructor(private readonly hooks: FxHooks, private readonly total: () => number) {}

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  clear(): void {
    this.sparks = [];
    this.popups = [];
    this.sweeps = [];
    this.glows = [];
    this.streaks = [];
    this.shake = 0;
    this.rise = 0;
  }

  events(list: EngineEvent[], mine: boolean): void {
    for (const e of list) {
      if (!mine) continue;
      this.one(e);
    }
  }

  private one(e: EngineEvent): void {
    const s = this.hooks.sound;
    switch (e.t) {
      case 'move': s.call(this.hooks, 'move'); break;
      case 'rot': s.call(this.hooks, 'rot'); break;
      case 'hold': s.call(this.hooks, 'hold'); break;
      case 'drop': this.dropped(e); break;
      case 'lock': this.locked(e); break;
      case 'clear': this.cleared(e); break;
      case 'rubble':
        this.rise = e.n;
        this.riseT = 0;
        this.shake = Math.max(this.shake, 3 + e.n * 0.8);
        s.call(this.hooks, 'rubble');
        break;
      case 'dead':
        this.shake = 9;
        s.call(this.hooks, 'dead');
        this.popups.push({ text: 'Knocked out', sub: '', t: 0, life: 2.4, tone: 'bad' });
        break;
      default:
    }
  }

  private dropped(e: Extract<EngineEvent, { t: 'drop' }>): void {
    if (!e.hard) return;
    this.hooks.sound('drop');
    this.shake = Math.max(this.shake, 1.5 + Math.min(e.dist, 14) * 0.18);
    this.dropT = 0;
    for (const [x, y] of e.cells) this.streaks.push({ x, y0: Math.max(HIDDEN - 2, y - e.dist), y1: y, kind: e.kind, t: 0 });
  }

  private locked(e: Extract<EngineEvent, { t: 'lock' }>): void {
    this.glows.push({ cells: e.cells, kind: e.kind, t: 0 });
    this.hooks.sound('lock');
  }

  private cleared(e: Extract<EngineEvent, { t: 'clear' }>): void {
    const kept: number[] = [];
    const gone = new Set(e.rows);
    const rows = this.total();
    for (let y = 0; y < rows; y++) if (!gone.has(y)) kept.push(y);
    this.sweeps.push({ rows: e.rows, snap: e.snap, kept, t: 0 });
    this.hooks.sound('clear', e.n, Math.max(0, e.combo));
    this.shake = Math.max(this.shake, 2 + e.n * 2.2);
    e.rows.forEach((y, i) => e.snap[i].forEach((k, x) => { if (k > 0) this.burst(x + 0.5, y + 0.5, k - 1); }));
    const name = CLEAR_NAMES[Math.min(e.n, CLEAR_NAMES.length - 1)];
    const extra = [e.combo >= 1 ? `Combo ${e.combo + 1}` : '', e.b2b ? 'Back to back' : '', e.perfect ? 'Clean sweep' : ''].filter(Boolean).join('  ');
    this.popups.push({ text: name, sub: extra, t: 0, life: 1.3, tone: e.n >= 4 || e.perfect ? 'hot' : 'good' });
  }

  private burst(x: number, y: number, kind: number): void {
    const color = SHAPES[kind]?.light ?? '#cfd4da';
    for (let i = 0; i < 3; i++) {
      const a = this.rand() * Math.PI * 2;
      const sp = 2 + this.rand() * 5;
      this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2, life: 0, max: 0.5 + this.rand() * 0.4, size: 0.12 + this.rand() * 0.14, color });
    }
  }

  update(dt: number): void {
    for (const p of this.sparks) {
      p.life += dt;
      p.vy += 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.sparks = this.sparks.filter((p) => p.life < p.max);
    for (const p of this.popups) p.t += dt;
    this.popups = this.popups.filter((p) => p.t < p.life);
    for (const s of this.sweeps) s.t += dt;
    this.sweeps = this.sweeps.filter((s) => s.t < SWEEP_S);
    for (const g of this.glows) g.t += dt;
    this.glows = this.glows.filter((g) => g.t < GLOW_S);
    for (const s of this.streaks) s.t += dt;
    this.streaks = this.streaks.filter((s) => s.t < 0.22);
    this.riseT = Math.min(1, this.riseT + dt / 0.28);
    this.dropT = Math.min(1, this.dropT + dt / 0.16);
    this.shake = Math.max(0, this.shake - dt * 22);
    this.pulse += dt;
  }

  // Pixels the board is nudged this frame.
  offset(): [number, number] {
    if (this.shake <= 0.05 || this.shakeScale <= 0) return [0, 0];
    const m = this.shake * this.shakeScale;
    return [Math.sin(this.pulse * 91) * m * 0.5, Math.cos(this.pulse * 73) * m];
  }

  static readonly SWEEP_S = SWEEP_S;
  static readonly GLOW_S = GLOW_S;
}
