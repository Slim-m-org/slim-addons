import * as C from './consts.ts';
import type { Engine } from './engine.ts';
import { cellsOf, distinctRotations } from './pieces.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

export interface Placement { rot: number; x: number; y: number; score: number; lines: number }

interface Profile { think: number; act: number; noise: number; blunder: number; hold: boolean; look: boolean; pool: number }

const PROFILES: Profile[] = [
  { think: 0.9, act: 0.25, noise: 2, blunder: 0.01, hold: false, look: false, pool: 2 },
  { think: 0.36, act: 0.11, noise: 1.2, blunder: 0.015, hold: true, look: false, pool: 2 },
  { think: 0.18, act: 0.07, noise: 0, blunder: 0, hold: true, look: true, pool: 1 },
];

// What one bot cares about: each is a multiplier on the base weights, drawn once per bot.
export interface Temper { height: number; holes: number; bump: number; clears: number; pace: number; slip: number; wobble: number }

export const NEUTRAL: Temper = { height: 1, holes: 1, bump: 1, clears: 1, pace: 1, slip: 0, wobble: 0 };

export function temperFrom(rand: () => number): Temper {
  const span = (lo: number, hi: number): number => lo + (hi - lo) * rand();
  return { height: span(0.4, 1.8), holes: span(0.6, 1.5), bump: span(0.2, 2.2), clears: span(0.6, 1.8), pace: span(0.85, 1.2), slip: span(0, 0.02), wobble: span(0.4, 2.4) };
}

// Scores a finished board: low and flat is good, holes and wells are not.
export function evalBoard(cells: Uint8Array, w: number, h: number, lines: number, t: Temper = NEUTRAL): number {
  const heights: number[] = [];
  let holes = 0;
  for (let x = 0; x < w; x++) {
    let top = h;
    for (let y = 0; y < h; y++) {
      if (cells[y * w + x] !== 0) {
        top = y;
        break;
      }
    }
    heights.push(h - top);
    for (let y = top + 1; y < h; y++) if (cells[y * w + x] === 0) holes++;
  }
  let bump = 0;
  for (let x = 1; x < w; x++) bump += Math.abs(heights[x] - heights[x - 1]);
  const total = heights.reduce((s, v) => s + v, 0);
  const tall = Math.max(...heights);
  const k = C.COLS / w;
  // A lane of a shared board never clears alone, so a deep gap at its edge is a row nobody completes.
  const wells = w < C.COLS ? 2 : 1;
  return k * (-0.52 * t.height * total - 0.62 * t.holes * holes - 0.2 * wells * t.bump * bump) + 0.9 * t.clears * lines * lines ** 0.5 - (tall > h - 8 ? (tall - (h - 8)) * 2.4 : 0);
}

interface Field { cells: Uint8Array; w: number; h: number }

// The columns a lane of a shared board covers, as a board of their own.
function laneField(g: Field, lo: number, hi: number): Field {
  const w = hi - lo;
  const cells = new Uint8Array(w * g.h);
  for (let y = 0; y < g.h; y++) cells.set(g.cells.subarray(y * g.w + lo, y * g.w + hi), y * w);
  return { cells, w, h: g.h };
}

function after(g: Field, kind: number, rot: number, x: number, y: number): { cells: Uint8Array; lines: number } {
  const cells = new Uint8Array(g.cells);
  for (const [cx, cy] of cellsOf(kind, rot)) cells[(y + cy) * g.w + x + cx] = kind + 1;
  let lines = 0;
  let dest = g.h - 1;
  for (let yy = g.h - 1; yy >= 0; yy--) {
    let full = true;
    for (let xx = 0; xx < g.w && full; xx++) full = cells[yy * g.w + xx] !== 0;
    if (full) {
      lines++;
      continue;
    }
    if (dest !== yy) cells.copyWithin(dest * g.w, yy * g.w, (yy + 1) * g.w);
    dest--;
  }
  if (lines > 0) cells.fill(0, 0, lines * g.w);
  return { cells, lines };
}

// Every place a piece can be hard dropped from the top, scored.
export function placements(engine: Engine, kind: number, from?: Uint8Array, t: Temper = NEUTRAL): Placement[] {
  const g = engine.grid;
  const saved = from ? new Uint8Array(g.cells) : null;
  if (from) g.cells.set(from);
  const out: Placement[] = [];
  for (const rot of distinctRotations(kind)) {
    const cells = cellsOf(kind, rot);
    const minX = Math.min(...cells.map((c) => c[0]));
    const maxX = Math.max(...cells.map((c) => c[0]));
    const lane = engine.opts.lane?.();
    const [lo, hi] = lane ? [lane.lo, lane.hi] : [0, g.w];
    for (let x = lo - minX; x + maxX < hi; x++) {
      let y = 0;
      if (!engine.fitsAt(kind, rot, x, y)) continue;
      while (engine.fitsAt(kind, rot, x, y + 1)) y++;
      const field = lane ? laneField(g, lo, hi) : g;
      const r = after(field, kind, rot, lane ? x - lo : x, y);
      out.push({ rot, x, y, lines: r.lines, score: evalBoard(r.cells, field.w, g.h, r.lines, t) });
    }
  }
  if (saved) g.cells.set(saved);
  return out;
}

function withLookahead(engine: Engine, first: Placement[], next: number, t: Temper): Placement[] {
  const best = [...first].sort((a, b) => b.score - a.score).slice(0, 6);
  const kind = engine.cur?.kind ?? 0;
  for (const p of best) {
    const r = after(engine.grid, kind, p.rot, p.x, p.y);
    const follow = placements(engine, next, r.cells, t);
    if (follow.length > 0) p.score += 0.6 * Math.max(...follow.map((f) => f.score));
  }
  return best;
}

const TURN_BY = [0, 1, 2, -1];
const STUCK_TRIES = 8;

interface Goal { rot: number; x: number; hold: boolean }

// Plays an engine at a chosen strength: thinks for a moment per piece, then turns, slides and drops with a human pace.
export class Bot {
  private goal: Goal | null = null;
  private wait: number;
  private placed = -1;
  private stuck = 0;
  private readonly p: Profile;
  readonly temper: Temper;

  constructor(readonly level: number, private readonly rand: () => number) {
    this.p = PROFILES[clamp(level, 0, 2)];
    this.temper = temperFrom(rand);
    this.wait = this.p.think * this.temper.pace * (0.5 + rand());
  }

  private choose(engine: Engine): Goal | null {
    const cur = engine.cur;
    if (!cur) return null;
    const next = engine.preview(1)[0];
    let list = placements(engine, cur.kind, undefined, this.temper);
    if (this.p.look && !engine.opts.lane) list = withLookahead(engine, list, next, this.temper);
    let holdPick: Goal | null = null;
    if (this.p.hold && !engine.holdUsed) holdPick = this.holdChoice(engine, list, next);
    if (holdPick) return holdPick;
    return this.pick(list, false);
  }

  private holdChoice(engine: Engine, list: Placement[], next: number): Goal | null {
    const other = engine.holdKind >= 0 ? engine.holdKind : next;
    const alt = placements(engine, other, undefined, this.temper);
    const bestHere = Math.max(...list.map((p) => p.score), -1e9);
    const bestAlt = Math.max(...alt.map((p) => p.score), -1e9);
    return bestAlt > bestHere + 0.8 ? this.pick(alt, true) : null;
  }

  private pick(list: Placement[], hold: boolean): Goal | null {
    if (list.length === 0) return null;
    const sorted = [...list].sort((a, b) => b.score - a.score);
    if (this.rand() < this.p.blunder + this.temper.slip) {
      const any = sorted[Math.floor(this.rand() * sorted.length)];
      return { rot: any.rot, x: any.x, hold };
    }
    const noisy = sorted.slice(0, Math.max(this.p.pool, 2)).map((p) => ({ p, s: p.score + (this.rand() - 0.5) * (this.p.noise + this.temper.wobble) }));
    noisy.sort((a, b) => b.s - a.s);
    return { rot: noisy[0].p.rot, x: noisy[0].p.x, hold };
  }

  update(engine: Engine, dt: number): void {
    if (!engine.alive || !engine.cur) return;
    if (engine.placed !== this.placed) {
      this.placed = engine.placed;
      this.stuck = 0;
      this.goal = null;
      this.wait = this.p.think * this.temper.pace * (0.6 + this.rand() * 0.8);
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    if (!this.goal) {
      this.goal = this.choose(engine);
      if (!this.goal) return;
      if (this.goal.hold) {
        engine.hold();
        this.goal.hold = false;
        this.goal = this.choose(engine);
        if (!this.goal) return;
      }
    }
    this.wait = this.p.act * this.temper.pace;
    this.act(engine, this.goal);
  }

  // A blocked move or turn (another player's stone is in the way) is waited out a moment before giving up and dropping.
  private blocked(engine: Engine): void {
    this.stuck++;
    if (this.stuck > STUCK_TRIES) engine.hardDrop();
  }

  private act(engine: Engine, goal: Goal): void {
    const cur = engine.cur;
    if (!cur) return;
    if (cur.rot !== goal.rot) {
      const turn = (goal.rot - cur.rot + 4) % 4;
      if (engine.rotate(TURN_BY[turn])) this.stuck = 0;
      else this.blocked(engine);
      return;
    }
    if (cur.x !== goal.x) {
      if (engine.moveX(Math.sign(goal.x - cur.x))) this.stuck = 0;
      else this.blocked(engine);
      return;
    }
    engine.hardDrop();
  }
}
