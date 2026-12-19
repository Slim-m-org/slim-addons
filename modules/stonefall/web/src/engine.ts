import * as C from './consts.ts';
import { Grid, decodeGrid } from './grid.ts';
import { KICKS, PieceSource, cellsOf } from './pieces.ts';
import type { Cell } from './pieces.ts';
import { attackFor, cancel, scoreFor } from './rubble.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

export type EngineEvent =
  | { t: 'move' | 'rot' | 'hold' | 'warn' }
  | { t: 'spawn'; kind: number }
  | { t: 'drop'; dist: number; hard: boolean; cells: Cell[]; kind: number }
  | { t: 'lock'; kind: number; cells: Cell[] }
  | { t: 'clear'; rows: number[]; n: number; combo: number; b2b: boolean; perfect: boolean; attack: number; sent: number; score: number; snap: number[][] }
  | { t: 'rubble'; n: number }
  | { t: 'dead'; why: string };

export interface Piece { kind: number; rot: number; x: number; y: number }

export interface EngineOpts {
  seed: number;
  rubbleSeed?: number;
  level?: number;
  // The level follows the rows cleared (score and race); versus sets it from the clock.
  levelByLines?: boolean;
  grid?: Grid;
  // The column new pieces appear around; a shared board gives each player their own.
  spawnCenter?: number;
  // The columns a bot keeps to on a shared board.
  lane?: () => { lo: number; hi: number };
  // Columns of the shared board whose player is gone; rows need not fill them.
  idleCols?: () => ReadonlySet<number> | null;
  // Cells held by somebody else's falling piece on a shared board.
  blocked?: (x: number, y: number) => boolean;
}

interface Incoming { n: number; age: number; from: string }

// Rows per second at a level.
export const gravityAt = (level: number): number => Math.min(40, 1.1 * 1.21 ** level);

// Events that change what everybody else sees at once, as opposed to a piece sliding about.
export const isMajor = (e: EngineEvent): boolean => e.t === 'lock' || e.t === 'clear' || e.t === 'rubble' || e.t === 'dead';

// One player's quarry: the falling piece, hold, queue, lock delay, scoring and gravel. It never reads a clock or a key.
export class Engine {
  grid: Grid;
  cur: Piece | null = null;
  holdKind = -1;
  holdUsed = false;
  alive = true;
  level: number;
  lines = 0;
  score = 0;
  combo = -1;
  b2b = false;
  time = 0;
  placed = 0;
  sent = 0;
  soft = false;
  softRate = 20;
  readonly incoming: Incoming[] = [];
  events: EngineEvent[] = [];
  private readonly src: PieceSource;
  private readonly rubbleRand: () => number;
  private fall = 0;
  private lockT = 0;
  private resets = 0;
  private lowest = 0;
  readonly opts: EngineOpts;

  constructor(opts: EngineOpts) {
    this.opts = opts;
    this.grid = opts.grid ?? new Grid();
    this.src = new PieceSource(opts.seed);
    this.rubbleRand = mulberry32(opts.rubbleSeed ?? opts.seed ^ 0x9e3779b9);
    this.level = opts.level ?? 0;
    this.spawn(this.src.next());
  }

  private emit(e: EngineEvent): void { this.events.push(e); }

  drain(): EngineEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  cellsNow(p: Piece | null = this.cur): Cell[] { return p ? cellsOf(p.kind, p.rot) : []; }

  absolute(p: Piece | null = this.cur): Cell[] { return this.cellsNow(p).map(([x, y]): Cell => [p!.x + x, p!.y + y]); }

  private free(x: number, y: number): boolean {
    return !this.grid.solid(x, y) && !(this.opts.blocked?.(x, y) ?? false);
  }

  fitsAt(kind: number, rot: number, x: number, y: number): boolean {
    for (const [cx, cy] of cellsOf(kind, rot)) if (!this.free(x + cx, y + cy)) return false;
    return true;
  }

  private fits(dx: number, dy: number): boolean {
    const p = this.cur;
    return !!p && this.fitsAt(p.kind, p.rot, p.x + dx, p.y + dy);
  }

  preview(n = C.PREVIEW): number[] {
    return Array.from({ length: n }, (_, i) => this.src.peek(i));
  }

  private spawn(kind: number): void {
    const box = cellsOf(kind, 0).reduce((m, [x, y]) => Math.max(m, x, y), 0) + 1;
    const x = Math.floor((this.opts.spawnCenter ?? this.grid.w / 2) - box / 2);
    this.cur = { kind, rot: 0, x, y: 2 };
    this.fall = 0;
    this.lockT = 0;
    this.resets = 0;
    if (!this.fits(0, 0)) {
      this.cur.y = 1;
      if (!this.fits(0, 0)) {
        this.die('blockout');
        return;
      }
    }
    this.lowest = this.cur.y;
    this.emit({ t: 'spawn', kind });
    if (this.fits(0, 1)) this.cur.y++;
  }

  private die(why: string): void {
    if (!this.alive) return;
    this.alive = false;
    this.emit({ t: 'dead', why });
  }

  // How far through its next row the piece is, for drawing it between cells.
  get fallFrac(): number { return this.grounded || !this.alive ? 0 : Math.min(0.99, this.fall); }

  get grounded(): boolean { return !!this.cur && !this.fits(0, 1); }

  get gravity(): number { return gravityAt(this.level); }

  // After a move or turn: a grounded piece gets its lock timer back, a limited number of times.
  private adjusted(): void {
    const p = this.cur;
    if (!p) return;
    if (p.y > this.lowest) {
      this.lowest = p.y;
      this.resets = 0;
    }
    if (this.grounded && this.resets < C.MAX_LOCK_RESETS) {
      this.lockT = 0;
      this.resets++;
    } else if (!this.grounded) this.lockT = 0;
  }

  moveX(dir: number): boolean {
    if (!this.alive || !this.cur || !this.fits(dir, 0)) return false;
    this.cur.x += dir;
    this.adjusted();
    this.emit({ t: 'move' });
    return true;
  }

  // Turns by `dir` quarter turns (1 clockwise, -1 counter, 2 half), trying the nearest free spot so it is never stuck.
  rotate(dir: number): boolean {
    const p = this.cur;
    if (!this.alive || !p) return false;
    const rot = (((p.rot + dir) % 4) + 4) % 4;
    for (const [dx, dy] of KICKS) {
      if (!this.fitsAt(p.kind, rot, p.x + dx, p.y + dy)) continue;
      p.rot = rot;
      p.x += dx;
      p.y += dy;
      this.adjusted();
      this.emit({ t: 'rot' });
      return true;
    }
    return false;
  }

  ghostY(): number {
    const p = this.cur;
    if (!p) return 0;
    let y = p.y;
    while (this.fitsAt(p.kind, p.rot, p.x, y + 1)) y++;
    return y;
  }

  hardDrop(): void {
    const p = this.cur;
    if (!this.alive || !p) return;
    const y = this.ghostY();
    const dist = y - p.y;
    p.y = y;
    this.score += 2 * dist;
    this.emit({ t: 'drop', dist, hard: true, cells: this.absolute(), kind: p.kind });
    this.lockPiece();
  }

  hold(): boolean {
    const p = this.cur;
    if (!this.alive || !p || this.holdUsed) return false;
    const swap = this.holdKind;
    this.holdKind = p.kind;
    this.holdUsed = true;
    this.spawn(swap >= 0 ? swap : this.src.next());
    this.emit({ t: 'hold' });
    return true;
  }

  receive(n: number, from: string): void {
    if (this.alive && n > 0) this.incoming.push({ n, age: 0, from });
  }

  pending(): number { return this.incoming.reduce((s, r) => s + r.n, 0); }

  get danger(): boolean { return this.grid.top() <= C.HIDDEN + C.DANGER_ROWS - 1; }

  private levelNow(): number {
    return this.opts.levelByLines ? (this.opts.level ?? 0) + Math.floor(this.lines / 10) : this.level;
  }

  step(dt: number): void {
    if (!this.alive || !this.cur) return;
    this.time += dt;
    for (const r of this.incoming) r.age += dt;
    this.level = this.levelNow();
    const rate = this.soft ? Math.max(this.gravity, Math.min(60, this.gravity * this.softRate)) : this.gravity;
    this.fall += dt * rate;
    while (this.fall >= 1 && this.cur) {
      if (!this.fits(0, 1)) {
        this.fall = 0;
        break;
      }
      this.fall -= 1;
      this.cur.y++;
      if (this.soft) this.score += 1;
      this.adjusted();
    }
    if (this.cur && this.grounded) {
      this.lockT += dt;
      if (this.lockT >= C.LOCK_DELAY) this.lockPiece();
    }
  }

  private lockPiece(): void {
    const p = this.cur;
    if (!p) return;
    const cells = this.absolute();
    this.emit({ t: 'lock', kind: p.kind, cells });
    this.cur = null;
    this.placed++;
    if (cells.every(([, y]) => y < C.HIDDEN)) {
      this.die('lockout');
      return;
    }
    this.grid.place(cells, 0, 0, p.kind);
    const rows = this.grid.fullRows(this.opts.idleCols?.());
    if (rows.length > 0) this.cleared(rows);
    else this.combo = -1;
    if (rows.length === 0) this.takeRubble();
    if (!this.alive) return;
    this.holdUsed = false;
    this.spawn(this.src.next());
  }

  private cleared(rows: number[]): void {
    const snap = rows.map((y) => Array.from(this.grid.cells.subarray(y * this.grid.w, (y + 1) * this.grid.w)));
    this.grid.clearRows(rows);
    this.combo++;
    const perfect = this.grid.isEmpty();
    const info = { rows: rows.length, combo: this.combo, b2b: this.b2b, perfect };
    const attack = attackFor(info);
    const gain = scoreFor(info, this.level);
    this.b2b = rows.length >= 3;
    this.lines += rows.length;
    this.score += gain;
    const sent = cancel(this.incoming, attack);
    this.sent += sent;
    this.emit({ t: 'clear', rows, n: rows.length, combo: this.combo, b2b: info.b2b && rows.length >= 3, perfect, attack, sent, score: gain, snap });
  }

  private takeRubble(): void {
    let room = C.RUBBLE_CAP;
    let total = 0;
    while (room > 0 && this.incoming.length > 0 && this.incoming[0].age >= C.RUBBLE_DELAY) {
      const item = this.incoming[0];
      const take = Math.min(item.n, room);
      const hole = Math.floor(this.rubbleRand() * this.grid.w);
      for (let i = 0; i < take; i++) if (this.grid.addRubble(hole)) this.die('overflow');
      item.n -= take;
      room -= take;
      total += take;
      if (item.n <= 0) this.incoming.shift();
    }
    if (total > 0) this.emit({ t: 'rubble', n: total });
  }

  // Picks a run up from the last board it announced; the piece order starts over, the quarry does not.
  resume(b: { g: string; h: number; s: number; l: number; t: number; c: number; at: number }): void {
    if (b.g) decodeGrid(this.grid, b.g);
    this.holdKind = b.h;
    this.score = b.s;
    this.lines = b.l;
    this.time = b.t;
    this.combo = b.c;
    this.sent = b.at;
    this.level = this.levelNow();
    if (this.cur) this.settle();
  }

  // A shared board changed under the piece: step it up until it fits, or the quarry is lost.
  settle(): void {
    const p = this.cur;
    if (!p || !this.alive) return;
    let guard = 0;
    while (!this.fits(0, 0) && guard++ < 6) p.y--;
    if (!this.fits(0, 0)) this.die('buried');
  }
}
