import { BLAST_R, COLORS, PICK_NAMES } from './consts.ts';
import { clamp } from '../../../../web-shared/src/util.ts';
import { EV_ANCHOR, EV_BLAST, EV_BUMP, EV_BUOY, EV_DASH, EV_DODGE, EV_HOP, EV_LAND, EV_LAUNCH, EV_PAD, EV_PICK, EV_ROCK, EV_SINK } from './sim.ts';
import type { Ev } from './sim.ts';

export interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; color: string;
  kind: 'spark' | 'drop' | 'foam' | 'star' | 'bubble';
  drag: number;
}
export interface Ripple { x: number; y: number; life: number; max: number; reach: number; color: string }
export interface FloatText { x: number; y: number; text: string; color: string; life: number; max: number; size: number }

export interface FeedLine { text: string; color: string; life: number }

export interface FxSink {
  sound(name: string, power: number, x: number): void;
}

const MAX_PARTICLES = 700;
const FEED_LIFE = 4;
const FEED_MAX = 3;
const PAIR_WINDOW = 1;

// Everything that is only for show: sparks, spray, ripples, shake and the squash of a boat that was hit.
export class Fx {
  particles: Particle[] = [];
  ripples: Ripple[] = [];
  texts: FloatText[] = [];
  feed: FeedLine[] = [];
  private recentSinks: { slot: number; by: number; life: number; text: string }[] = [];
  squash = new Float32Array(8);
  squashX = new Float32Array(8);
  squashY = new Float32Array(8);
  flash = 0;
  shake = 0;
  shakeScale = 1;
  // The camera is shoved along a hit and pulled in a little; both settle within a third of a second.
  punchX = 0;
  punchY = 0;
  zoom = 0;
  me = -1;
  private wake = new Float32Array(8);

  constructor(private readonly out: FxSink, private readonly nameOf: (slot: number) => string) {}

  private add(p: Particle): void {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push(p);
  }

  private burst(x: number, y: number, n: number, speed: number, color: string, kind: Particle['kind'], size: number, life: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.65);
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.6 + Math.random() * 0.5), max: life, size: size * (0.6 + Math.random() * 0.8), color, kind, drag: kind === 'drop' ? 0.6 : 2.4 });
    }
  }

  private ripple(x: number, y: number, reach: number, color = '#ffffff', max = 0.9): void {
    this.ripples.push({ x, y, life: max, max, reach, color });
  }

  private say(x: number, y: number, text: string, color: string, size = 1): void {
    this.texts.push({ x, y, text, color, life: 1.1, max: 1.1, size });
  }

  events(list: Ev[]): void {
    for (const e of list) {
      switch (e[0]) {
        case EV_BUMP: this.bump(e); break;
        case EV_HOP: this.hop(e[1], e[2] / 10, e[3] / 10); break;
        case EV_LAND: this.land(e[1], e[2] / 10, e[3] / 10, e[4] / 100); break;
        case EV_BLAST: this.blast(e[1], e[2] / 10, e[3] / 10); break;
        case EV_BUOY: this.saved(e[1], e[2] / 10, e[3] / 10, 'Saved'); break;
        case EV_ANCHOR: this.saved(e[1], e[2] / 10, e[3] / 10, 'Anchored'); break;
        case EV_DODGE: this.dodge(e[1], e[2] / 10, e[3] / 10); break;
        case EV_ROCK: this.rock(e[1] / 10, e[2] / 10, e[3] / 100, e[4]); break;
        case EV_DASH: this.dash(e[1], e[2] / 10, e[3] / 10); break;
        case EV_SINK: this.sink(e[1], e[2] / 10, e[3] / 10, e[4]); break;
        case EV_PICK: this.pick(e[1], e[2], e[3] / 10, e[4] / 10); break;
        case EV_PAD: this.ripple(e[2] / 10, e[3] / 10, 2.2, COLORS[e[1]] ?? '#fff'); this.out.sound('pad', 0.6, e[2] / 10); break;
        case EV_LAUNCH: this.launch(e[1], e[2] / 10, e[3] / 10); break;
        default:
      }
    }
  }

  private bump(e: Ev): void {
    const [x, y, power, a, b] = [e[1] / 10, e[2] / 10, e[3] / 100, e[4], e[5]];
    const nx = (e[7] ?? 0) / 100;
    const ny = (e[8] ?? 0) / 100;
    const n = Math.round(6 + power * 20);
    this.burst(x, y, n, 4 + power * 10, '#fff6c8', 'spark', 0.11, 0.45);
    this.burst(x, y, Math.round(n / 2), 3 + power * 5, COLORS[a] ?? '#fff', 'spark', 0.1, 0.5);
    this.burst(x, y, Math.round(4 + power * 16), 3 + power * 8, '#cfeeff', 'drop', 0.17, 0.75);
    this.burst(x, y, Math.round(2 + power * 5), 2 + power * 3, '#ffffff', 'foam', 0.3, 0.7);
    this.ripple(x, y, 1.2 + power * 2.2);
    if (power > 0.4) this.ripple(x, y, 0.8 + power * 1.4, '#ffffff', 0.5);
    if (power > 0.45) this.add({ x, y, vx: 0, vy: 0, life: 0.28, max: 0.28, size: 0.9 + power * 1.5, color: '#fff3a8', kind: 'star', drag: 0 });
    this.squash[a & 7] = Math.max(this.squash[a & 7], 0.35 + power * 0.65);
    this.squash[b & 7] = Math.max(this.squash[b & 7], 0.35 + power * 0.65);
    this.squashX[a & 7] = this.squashX[b & 7] = x;
    this.squashY[a & 7] = this.squashY[b & 7] = y;
    const mine = a === this.me || b === this.me;
    this.shake = Math.min(1, this.shake + power * (mine ? 0.7 : 0.4));
    this.kickCamera(nx, ny, power * (mine ? 1 : 0.4));
    this.out.sound('bump', power, x);
  }

  private kickCamera(nx: number, ny: number, power: number): void {
    if (this.shakeScale <= 0) return;
    this.punchX += nx * power * 16 * this.shakeScale;
    this.punchY += ny * power * 16 * this.shakeScale;
    this.zoom = Math.min(1, this.zoom + power * 0.8);
  }

  private hop(slot: number, x: number, y: number): void {
    this.burst(x, y, 8, 3, '#e8fbff', 'foam', 0.22, 0.45);
    this.ripple(x, y, 1.6, '#e8fbff', 0.5);
    this.squash[slot & 7] = Math.max(this.squash[slot & 7], 0.25);
    this.squashX[slot & 7] = x;
    this.squashY[slot & 7] = y + 1;
    this.out.sound('hop', 0.7, x);
  }

  private land(slot: number, x: number, y: number, power: number): void {
    this.burst(x, y, Math.round(10 + power * 14), 3 + power * 6, '#cfeeff', 'drop', 0.15, 0.6);
    this.burst(x, y, 6, 2.5, '#ffffff', 'foam', 0.3, 0.6);
    this.ripple(x, y, 2 + power * 1.6, '#ffffff', 0.55);
    if (power > 0.8) this.ripple(x, y, 3.2, '#ff9bc8', 0.5);
    if (slot === this.me) this.shake = Math.min(1, this.shake + 0.18);
    this.out.sound('land', power, x);
  }

  // Only your own words float up; everyone else's pickups and saves are shown by particles and sound.
  private mine(slot: number): boolean { return this.me < 0 || slot === this.me; }

  private dodge(slot: number, x: number, y: number): void {
    this.burst(x, y, 10, 5, '#ffffff', 'spark', 0.12, 0.45);
    this.ripple(x, y, 2.4, '#fff3a8', 0.5);
    if (this.mine(slot)) this.say(x, y - 2.8, 'Dodged', '#fff3a8', 1.25);
    this.out.sound('dodge', 0.8, x);
  }

  private blast(slot: number, x: number, y: number): void {
    this.ripple(x, y, BLAST_R, '#b99cff', 0.55);
    this.ripple(x, y, BLAST_R * 0.6, '#ffffff', 0.4);
    this.burst(x, y, 30, 12, '#d9c9ff', 'spark', 0.14, 0.5);
    this.burst(x, y, 16, 8, '#cfeeff', 'drop', 0.17, 0.7);
    this.shake = Math.min(1, this.shake + 0.55);
    if (this.mine(slot)) this.say(x, y - 2.6, 'Shockwave', COLORS[slot] ?? '#fff', 1.1);
    this.out.sound('blast', 1, x);
  }

  private saved(slot: number, x: number, y: number, text: string): void {
    this.burst(x, y, 18, 6, '#ffffff', 'spark', 0.12, 0.6);
    this.ripple(x, y, 3, '#ffffff', 0.7);
    if (this.mine(slot)) this.say(x, y - 2.6, text, COLORS[slot] ?? '#fff', 1.1);
    this.out.sound(text === 'Saved' ? 'buoy' : 'anchor', 0.8, x);
  }

  private rock(x: number, y: number, power: number, slot: number): void {
    this.burst(x, y, Math.round(5 + power * 10), 3 + power * 6, '#d8dde6', 'spark', 0.1, 0.4);
    this.ripple(x, y, 1 + power, '#ffffff', 0.4);
    this.squash[slot & 7] = Math.max(this.squash[slot & 7], 0.3 + power * 0.5);
    this.squashX[slot & 7] = x;
    this.squashY[slot & 7] = y;
    this.out.sound('rock', power, x);
  }

  private dash(slot: number, x: number, y: number): void {
    this.burst(x, y, 12, 5, '#d9f6ff', 'foam', 0.2, 0.5);
    this.ripple(x, y, 1.8, '#d9f6ff', 0.6);
    this.out.sound('dash', 0.7, x);
  }

  private sink(slot: number, x: number, y: number, by: number): void {
    this.burst(x, y, 34, 7, '#bfeaff', 'drop', 0.17, 0.9);
    this.burst(x, y, 10, 3, '#ffffff', 'foam', 0.35, 0.9);
    this.ripple(x, y, 3.4, '#ffffff', 1.1);
    this.ripple(x, y, 2.2, '#9adcff', 0.8);
    this.shake = Math.min(1, this.shake + 0.5);
    if (this.shakeScale > 0) this.flash = Math.max(this.flash, 0.18);
    const who = this.nameOf(slot);
    const pair = by >= 0 ? this.recentSinks.find((r) => r.life > 0 && r.slot === by && r.by === slot) : undefined;
    const text = pair ? `${this.nameOf(by)} and ${who} fell together` : by >= 0 ? `${this.nameOf(by)} knocked out ${who}` : `${who} fell in`;
    if (pair) this.feed = this.feed.filter((f) => f.text !== pair.text);
    this.recentSinks.push({ slot, by, life: PAIR_WINDOW, text });
    this.note(text, pair || by < 0 ? '#cfe9ff' : COLORS[by] ?? '#fff');
    this.out.sound('splash', 1, x);
  }

  private note(text: string, color: string): void {
    this.feed.push({ text, color, life: FEED_LIFE });
    if (this.feed.length > FEED_MAX) this.feed.shift();
  }

  private pick(slot: number, kind: number, x: number, y: number): void {
    this.burst(x, y, 16, 5, '#fff3a8', 'spark', 0.12, 0.6);
    this.ripple(x, y, 2, '#fff3a8', 0.7);
    if (this.mine(slot)) this.say(x, y - 2.6, PICK_NAMES[kind] ?? '', COLORS[slot] ?? '#fff3a8', 1.1);
    this.out.sound('pick', 0.7, x);
  }

  private launch(slot: number, x: number, y: number): void {
    this.burst(x, y, 14, 7, '#9dffb5', 'spark', 0.12, 0.5);
    this.ripple(x, y, 2.6, '#9dffb5', 0.6);
    this.add({ x, y, vx: 0, vy: 0, life: 0.3, max: 0.3, size: 1.4, color: '#9dffb5', kind: 'star', drag: 0 });
    this.out.sound('launch', 0.8, x);
    this.squash[slot & 7] = 0.8;
  }

  // The wake a moving boat leaves, spawned by the renderer for every boat it draws.
  trail(slot: number, x: number, y: number, vx: number, vy: number, dt: number): void {
    const speed = Math.hypot(vx, vy);
    if (speed < 2.5) return;
    this.wake[slot & 7] += dt * speed * 3.2;
    while (this.wake[slot & 7] > 1) {
      this.wake[slot & 7] -= 1;
      this.add({ x: x - vx * 0.05 + (Math.random() - 0.5) * 0.4, y: y - vy * 0.05 + (Math.random() - 0.5) * 0.4, vx: -vx * 0.04, vy: -vy * 0.04, life: 0.55, max: 0.55, size: 0.16 + Math.random() * 0.12, color: '#e8fbff', kind: 'foam', drag: 1.2 });
    }
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const f = Math.exp(-p.drag * dt);
      p.vx *= f;
      p.vy *= f;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.ripples) r.life -= dt;
    this.ripples = this.ripples.filter((r) => r.life > 0);
    for (const t of this.texts) { t.life -= dt; t.y -= dt * 0.7; }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const r of this.recentSinks) r.life -= dt;
    this.recentSinks = this.recentSinks.filter((r) => r.life > 0);
    for (const f of this.feed) f.life -= dt;
    this.feed = this.feed.filter((f) => f.life > 0);
    for (let i = 0; i < 8; i++) this.squash[i] = Math.max(0, this.squash[i] - dt * 3.2);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const settle = Math.exp(-dt * 13);
    this.punchX *= settle;
    this.punchY *= settle;
    this.zoom = Math.max(0, this.zoom - dt * 3.2);
    this.flash = Math.max(0, this.flash - dt * 0.9);
  }

  shakeOffset(t: number): [number, number] {
    const a = this.shake * this.shake * 11 * this.shakeScale;
    return [Math.sin(t * 91) * a, Math.cos(t * 83) * a];
  }

  clear(): void {
    this.particles = [];
    this.ripples = [];
    this.texts = [];
    this.feed = [];
    this.shake = 0;
    this.flash = 0;
    this.punchX = this.punchY = this.zoom = 0;
  }
}

export const lifeK = (p: { life: number; max: number }): number => clamp(p.life / p.max, 0, 1);
