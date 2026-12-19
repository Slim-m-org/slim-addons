import * as C from './consts.ts';
import { drawCell, drawCentred, drawKind, drawWell, ghostCells, readTheme, roundRect, text } from './draw.ts';
import type { Theme } from './draw.ts';
import type { Fx } from './fx.ts';
import { Fx as FxClass } from './fx.ts';
import { Grid, decodeGrid } from './grid.ts';
import type { BoardBox, Layout } from './layout.ts';
import { SHAPES } from './pieces.ts';
import type { Piece } from './engine.ts';
import type { BoardMsg } from './wire.ts';

export interface MainModel {
  grid: Grid;
  cols: number;
  piece: Piece | null;
  fall: number;
  ghostY: number;
  hold: number;
  holdUsed: boolean;
  next: number[];
  pending: number;
  danger: boolean;
  alive: boolean;
  stats: Array<[string, string, string?]>;
  // Where a knocked out player finished, 0 while unknown.
  place: number;
  // Gravel on its way: rows, who sent it and when it lands.
  incoming: { n: number; from: string; when: string } | null;
  name: string;
  slot: number;
  others: Array<{ piece: Piece; slot: number; name: string }>;
  // Co-op only: who owns which lane of the shared board, left to right.
  lanes: Array<{ slot: number; name: string; mine: boolean }>;
  tag: string;
  // Replaces the placing text on a dead board, for a practice run.
  over?: string;
}

export interface MiniModel {
  id: string;
  name: string;
  slot: number;
  msg: BoardMsg | null;
  alive: boolean;
  place: number;
  away: boolean;
  bot: boolean;
  aimed: boolean;
  aimsAtMe: boolean;
  wins: number;
  score: number;
  // A short note at the right of the name, such as rows left in a race.
  tail: string;
}

export interface RenderModel {
  layout: Layout;
  main: MainModel | null;
  minis: MiniModel[];
  countdown: number;
  // Rivals with no board of their own on a small screen.
  more: number;
  ghost: boolean;
  t: number;
  dt: number;
}

const ease = (t: number): number => 1 - (1 - t) ** 3;
const SEAT = C.SEAT_COLORS;

// Draws the whole play field to one canvas: your quarry large, the others small.
export class Renderer {
  theme: Theme = readTheme();
  private readonly ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private shownX = 0;
  private lastPiece = -1;
  private readonly cache = new Map<string, { msg: BoardMsg; grid: Grid }>();

  constructor(readonly canvas: HTMLCanvasElement, private readonly fx: Fx) {
    this.ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  }

  get width(): number { return this.canvas.width / this.dpr; }
  get height(): number { return this.canvas.height / this.dpr; }

  resize(): void {
    this.dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = globalThis.innerWidth;
    const h = globalThis.innerHeight;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  retheme(): void { this.theme = readTheme(); }

  render(m: RenderModel): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = this.theme.page;
    ctx.fillRect(0, 0, this.width, this.height);
    for (const mini of m.minis) this.mini(mini, m);
    this.moreNote(m);
    if (m.main) this.main(m.main, m);
  }

  private main(a: MainModel, m: RenderModel): void {
    const ctx = this.ctx;
    const b = m.layout.board;
    const th = this.theme;
    const [ox, oy] = this.fx.offset();
    const danger = a.danger && a.alive ? 0.6 + 0.4 * Math.sin(m.t * 7) : 0;
    ctx.save();
    ctx.translate(ox, oy);
    this.panels(a, m);
    drawWell(ctx, b, th, danger, !a.alive);
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x - 1, b.y, b.w + 2, b.h + 1);
    ctx.clip();
    this.laneTint(a, b);
    this.stack(a.grid, b);
    this.sweeps(b);
    this.lanes(a, b);
    this.active(a, b, m);
    this.effects(b);
    ctx.restore();
    this.laneNames(a, b);
    if (danger > 0) this.nearlyFull(b);
    if (!a.alive && a.tag === '') this.knocked(b, a.place, a.over);
    if (m.countdown > 0) this.count(b, m.countdown);
    this.popups(b);
    ctx.restore();
  }

  // A faint colour down each player's lane, with a divider between lanes.
  private laneTint(a: MainModel, b: BoardBox): void {
    const n = a.lanes.length;
    if (n < 2) return;
    const ctx = this.ctx;
    const w = b.w / n;
    a.lanes.forEach((l, i) => {
      ctx.globalAlpha = l.mine ? 0.1 : 0.05;
      ctx.fillStyle = SEAT[l.slot % SEAT.length];
      ctx.fillRect(b.x + i * w, b.y, w, b.h);
      ctx.globalAlpha = 1;
      if (i > 0) {
        ctx.strokeStyle = this.theme.frame;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(b.x + i * w, b.y);
        ctx.lineTo(b.x + i * w, b.y + b.h);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });
  }

  // Each lane's colour and owner above the frame; yours says You.
  private laneNames(a: MainModel, b: BoardBox): void {
    const n = a.lanes.length;
    if (n < 2) return;
    const ctx = this.ctx;
    const w = b.w / n;
    a.lanes.forEach((l, i) => {
      ctx.fillStyle = SEAT[l.slot % SEAT.length];
      ctx.fillRect(b.x + i * w + 2, b.y - 7, w - 4, l.mine ? 5 : 3);
      const name = l.mine ? `${l.name} (you)` : l.name;
      text(ctx, fit(name, w - 8, 12), b.x + i * w + w / 2, b.y - 11, { size: 12, color: l.mine ? this.theme.text : this.theme.dim, th: this.theme, align: 'center', weight: l.mine ? 600 : 500 });
    });
  }

  // The red frame means the stack is close to the top.
  private nearlyFull(b: BoardBox): void {
    const ctx = this.ctx;
    const label = 'Nearly full';
    const size = Math.max(12, Math.min(16, b.cell * 0.7));
    ctx.font = `600 ${size}px ${this.theme.font}`;
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = this.theme.danger;
    roundRect(ctx, b.x + b.w / 2 - w / 2, b.y + 6, w, size + 8, 6);
    ctx.fill();
    text(ctx, label, b.x + b.w / 2, b.y + 6 + size + 1, { size, color: '#ffffff', th: this.theme, align: 'center', weight: 600 });
  }

  private rowOffset(y: number, b: BoardBox): number {
    let off = 0;
    const s = this.fx.sweeps[this.fx.sweeps.length - 1];
    if (s) {
      const n = s.rows.length;
      if (y >= n) {
        const o = s.kept[y - n];
        off -= (y - o) * b.cell * (1 - ease(Math.min(1, s.t / FxClass.SWEEP_S)));
      } else off -= n * b.cell * (1 - ease(Math.min(1, s.t / FxClass.SWEEP_S)));
    }
    if (this.fx.rise > 0 && this.fx.riseT < 1) off += this.fx.rise * b.cell * (1 - ease(this.fx.riseT));
    return off;
  }

  private stack(g: Grid, b: BoardBox): void {
    const ctx = this.ctx;
    for (let y = C.HIDDEN - 1; y < g.h; y++) {
      const py = b.y + (y - C.HIDDEN) * b.cell + this.rowOffset(y, b);
      for (let x = 0; x < g.w; x++) {
        const v = g.cells[y * g.w + x];
        if (v !== 0) drawCell(ctx, b.x + x * b.cell, py, b.cell, v - 1);
      }
    }
  }

  private sweeps(b: BoardBox): void {
    const ctx = this.ctx;
    for (const s of this.fx.sweeps) {
      const t = Math.min(1, s.t / FxClass.SWEEP_S);
      s.rows.forEach((y, i) => {
        const py = b.y + (y - C.HIDDEN) * b.cell;
        s.snap[i].forEach((k, x) => { if (k > 0) drawCell(ctx, b.x + x * b.cell, py, b.cell, k - 1, 1 - t); });
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.85 * (1 - t) ** 2;
        ctx.fillRect(b.x, py + (b.cell * t) / 2, b.w, b.cell * (1 - t));
        ctx.globalAlpha = 1;
      });
    }
  }

  private lanes(a: MainModel, b: BoardBox): void {
    const ctx = this.ctx;
    for (const o of a.others) {
      drawKind(ctx, o.piece.kind, o.piece.rot, b.x + o.piece.x * b.cell, b.y + (o.piece.y - C.HIDDEN) * b.cell, b.cell, 0.85);
      ctx.fillStyle = SEAT[o.slot % SEAT.length];
      const cx = b.x + (o.piece.x + 1.5) * b.cell;
      ctx.fillRect(cx - 3, b.y + (o.piece.y - C.HIDDEN) * b.cell - 6, 6, 3);
    }
  }

  private active(a: MainModel, b: BoardBox, m: RenderModel): void {
    const p = a.piece;
    if (!p || !a.alive) return;
    const ctx = this.ctx;
    if (this.lastPiece !== p.kind || Math.abs(this.shownX - p.x) > 4) this.shownX = p.x;
    this.lastPiece = p.kind;
    this.shownX += (p.x - this.shownX) * Math.min(1, m.dt * 38);
    if (Math.abs(this.shownX - p.x) < 0.02) this.shownX = p.x;
    if (m.ghost && a.ghostY > p.y) ghostCells(ctx, p.kind, p.rot, b.x + p.x * b.cell, b.y + (a.ghostY - C.HIDDEN) * b.cell, b.cell);
    drawKind(ctx, p.kind, p.rot, b.x + this.shownX * b.cell, b.y + (p.y - C.HIDDEN + a.fall) * b.cell, b.cell);
  }

  private effects(b: BoardBox): void {
    const ctx = this.ctx;
    for (const s of this.fx.streaks) {
      const k = 1 - s.t / 0.22;
      const x = b.x + s.x * b.cell;
      const y0 = b.y + (s.y0 - C.HIDDEN) * b.cell;
      const y1 = b.y + (s.y1 - C.HIDDEN) * b.cell;
      const grad = ctx.createLinearGradient(0, y0, 0, y1);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, SHAPES[s.kind].light);
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.45 * k;
      ctx.fillRect(x + b.cell * 0.18, y0, b.cell * 0.64, y1 - y0);
      ctx.globalAlpha = 1;
    }
    for (const g of this.fx.glows) {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.6 * (1 - g.t / FxClass.GLOW_S);
      for (const [x, y] of g.cells) {
        roundRect(ctx, b.x + x * b.cell + 1, b.y + (y - C.HIDDEN) * b.cell + 1, b.cell - 2, b.cell - 2, b.cell * 0.2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    for (const p of this.fx.sparks) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
      const s = p.size * b.cell;
      ctx.fillRect(b.x + p.x * b.cell - s / 2, b.y + (p.y - C.HIDDEN) * b.cell - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  private knocked(b: BoardBox, place: number, over?: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = this.theme.page;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.globalAlpha = 1;
    const size = Math.max(14, b.cell * 1.6);
    text(ctx, over ?? (place > 0 ? `You placed #${place}` : 'You are out'), b.x + b.w / 2, b.y + b.h * 0.45, { size, color: this.theme.text, th: this.theme, align: 'center', weight: 600 });
  }

  private count(b: BoardBox, left: number): void {
    const n = Math.ceil(left);
    const k = left - Math.floor(left);
    const size = b.cell * (3.2 + (1 - k) * 1.4);
    this.ctx.globalAlpha = 0.35 + 0.65 * k;
    text(this.ctx, String(n), b.x + b.w / 2, b.y + b.h * 0.42 + size * 0.35, { size, color: this.theme.text, th: this.theme, align: 'center', weight: 600, mono: true });
    this.ctx.globalAlpha = 1;
  }

  private popups(b: BoardBox): void {
    const th = this.theme;
    let row = 0;
    for (const p of [...this.fx.popups].reverse()) {
      const k = p.t / p.life;
      const rise = Math.min(1, p.t / 0.18);
      const y = b.y + b.h * 0.3 + row * b.cell * 2.3 - rise * b.cell * 0.6 - k * b.cell * 0.8;
      const color = { hot: th.accent, bad: th.danger, good: th.text }[p.tone];
      this.ctx.globalAlpha = Math.min(1, (1 - k) * 2.4);
      const size = Math.min(b.cell * (p.tone === 'hot' ? 1.8 : 1.45), b.w / Math.max(5, p.text.length * 0.62));
      text(this.ctx, p.text, b.x + b.w / 2, y, { size, color, th, align: 'center', weight: 600 });
      if (p.sub) text(this.ctx, p.sub, b.x + b.w / 2, y + size * 0.95, { size: Math.min(b.cell * 0.8, 15), color: th.dim, th, align: 'center' });
      this.ctx.globalAlpha = 1;
      row++;
    }
  }

  private panels(a: MainModel, m: RenderModel): void {
    const L = m.layout;
    const th = this.theme;
    const ctx = this.ctx;
    ctx.strokeStyle = th.line;
    ctx.fillStyle = th.board;
    ctx.lineWidth = 1;
    const label = Math.max(9, Math.min(12, L.board.cell * 0.46));
    if (a.alive && a.tag === '') this.holdAndNext(a, m, label);
    this.meter(a, m);
    this.stats(a, m, label);
  }

  private holdAndNext(a: MainModel, m: RenderModel, label: number): void {
    const L = m.layout;
    const th = this.theme;
    const ctx = this.ctx;
    ctx.strokeStyle = th.line;
    ctx.fillStyle = th.board;
    ctx.lineWidth = 1;
    for (const r of [L.hold, L.next]) {
      roundRect(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 6);
      ctx.fill();
      ctx.stroke();
    }
    text(ctx, 'Hold', L.hold.x + L.hold.w / 2, L.hold.y + label + 4, { size: label, color: th.dim, th, align: 'center' });
    if (a.hold >= 0) drawCentred(ctx, a.hold, L.hold.x + L.hold.w / 2, L.hold.y + L.hold.h * 0.6, L.holdCell, a.holdUsed ? 0.35 : 1);
    text(ctx, 'Next', L.next.x + L.next.w / 2, L.next.y + label + 4, { size: label, color: th.dim, th, align: 'center' });
    const slot = (L.next.h - label - 10) / 5;
    a.next.slice(0, 5).forEach((k, i) => drawCentred(ctx, k, L.next.x + L.next.w / 2, L.next.y + label + 10 + slot * (i + 0.5), L.nextCell * (i === 0 ? 1 : 0.86), i === 0 ? 1 : 0.9));
  }

  private meter(a: MainModel, m: RenderModel): void {
    const r = m.layout.meter;
    const ctx = this.ctx;
    const rows = Math.min(C.VISIBLE, a.pending);
    if (rows <= 0) return;
    const hot = rows >= 4;
    ctx.fillStyle = hot ? this.theme.danger : '#8a9199';
    const h = (rows / C.VISIBLE) * r.h;
    ctx.fillRect(r.x, r.y + r.h - h, r.w, h);
  }

  private stats(a: MainModel, m: RenderModel, label: number): void {
    const r = m.layout.stats;
    const th = this.theme;
    const val = Math.max(12, Math.min(18, m.layout.board.cell * 0.7));
    let y = r.y + label + 4;
    const rows: Array<[string, string, string?]> = a.incoming ? [...a.stats, ['Gravel', String(a.incoming.n), `from ${a.incoming.from}\n${a.incoming.when}`]] : a.stats;
    for (const [k, v, note] of rows) {
      text(this.ctx, k, r.x + 2, y, { size: label, color: k === 'Gravel' ? th.danger : th.dim, th });
      y += val + 2;
      text(this.ctx, v, r.x + 2, y, { size: val, color: k === 'Gravel' ? th.danger : th.text, th, mono: true, weight: 600 });
      for (const line of note?.split('\n') ?? []) {
        y += label + 3;
        text(this.ctx, fit(line, r.w - 2, label), r.x + 2, y, { size: label, color: th.dim, th });
      }
      y += val * 0.9 + 6;
      if (y > r.y + r.h) break;
    }
    if (a.tag) text(this.ctx, a.tag, r.x + 2, r.y + r.h - 2, { size: label, color: th.accent, th });
  }

  private measure(s: string, size: number): number {
    this.ctx.font = `500 ${size}px ${this.theme.font}`;
    return this.ctx.measureText(s).width;
  }

  private moreNote(m: RenderModel): void {
    const boxes = m.layout.minis;
    if (m.more <= 0 || boxes.length === 0) return;
    const bottom = Math.max(...boxes.map((b) => b.y + b.h));
    const first = boxes.reduce((a, b) => (b.x < a.x ? b : a), boxes[0]!);
    const top = Math.min(...boxes.map((b) => b.y));
    const y = m.layout.shape === 'tall' ? Math.min(this.height - 6, bottom + 15) : Math.max(14, top - 22);
    text(this.ctx, `+${m.more} more not shown`, first.x, y, { size: 12, color: this.theme.dim, th: this.theme });
  }

  private mini(a: MiniModel, m: RenderModel): void {
    const idx = m.minis.indexOf(a);
    const b = m.layout.minis[idx];
    if (!b) return;
    const ctx = this.ctx;
    const th = this.theme;
    const label = Math.max(9, Math.min(12, b.cell * 1.6 + 5));
    const g = this.gridOf(a);
    drawWell(ctx, b, th, 0, !a.alive);
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x, b.y, b.w, b.h);
    ctx.clip();
    for (let y = C.HIDDEN; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      const v = g.cells[y * g.w + x];
      if (v !== 0) drawCell(ctx, b.x + x * b.cell, b.y + (y - C.HIDDEN) * b.cell, b.cell, v - 1);
    }
    const p = a.msg?.p;
    if (p && a.alive) drawKind(ctx, p.kind, p.rot, b.x + p.x * b.cell, b.y + (p.y - C.HIDDEN) * b.cell, b.cell, 0.85);
    ctx.restore();
    this.miniMeter(a, b);
    if (!a.alive) {
      ctx.fillStyle = th.page;
      ctx.globalAlpha = 0.6;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.globalAlpha = 1;
      text(ctx, a.place > 0 ? `#${a.place}` : 'Out', b.x + b.w / 2, b.y + b.h / 2, { size: Math.max(11, b.cell * 2.4), color: th.text, th, align: 'center', weight: 600 });
    }
    if (a.aimed) {
      ctx.strokeStyle = th.accent;
      ctx.lineWidth = 2;
      roundRect(ctx, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 8);
      ctx.stroke();
    }
    const away = a.away ? ' (away)' : '';
    ctx.fillStyle = SEAT[a.slot % SEAT.length];
    ctx.fillRect(b.x, b.y - label - 1, 6, 6);
    const tail = a.tail && b.w >= 120 ? `${a.tail} left` : a.tail;
    const tailW = tail ? this.measure(tail, label) + 6 : 0;
    text(ctx, fit(a.name + away, b.w - 10 - tailW, label), b.x + 10, b.y - 4, { size: label, color: a.aimsAtMe ? th.danger : th.text, th });
    if (tail) text(ctx, tail, b.x + b.w, b.y - 4, { size: label, color: th.dim, th, align: 'right' });
  }

  private miniMeter(a: MiniModel, b: BoardBox): void {
    const rows = Math.min(C.VISIBLE, a.msg?.pn ?? 0);
    if (rows <= 0) return;
    this.ctx.fillStyle = rows >= 4 ? this.theme.danger : '#8a9199';
    const h = (rows / C.VISIBLE) * b.h;
    this.ctx.fillRect(b.x - 5, b.y + b.h - h, 2, h);
  }

  private gridOf(a: MiniModel): Grid {
    const hit = this.cache.get(a.id);
    if (hit && hit.msg === a.msg) return hit.grid;
    const grid = hit?.grid ?? new Grid();
    grid.cells.fill(0);
    if (a.msg) decodeGrid(grid, a.msg.g);
    this.cache.set(a.id, { msg: a.msg as BoardMsg, grid });
    return grid;
  }
}

function fit(s: string, width: number, size: number): string {
  const max = Math.max(3, Math.floor(width / (size * 0.56)));
  return s.length > max ? `${s.slice(0, max - 1)}.` : s;
}
