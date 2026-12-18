import type { Board, Chunk, Stroke } from '../board.ts';
import { BRUSH_WIDTHS, CANVAS_H, CANVAS_W, COLORS, MAX_POINTS_PER_CHUNK } from '../consts.ts';
import { h } from './dom.ts';

export interface DrawHost {
  canDraw(): boolean;
  color(): number;
  width(): number;
  // False when the stroke was refused, for example because the ink ran out.
  send(c: Chunk): boolean;
  refused(): void;
}

const FLUSH_MS = 60;
const MIN_STEP = 2.5;
const PAPER = '#fbf6e6';

function paint(ctx: CanvasRenderingContext2D, s: { color: number; width: number; pts: number[] }): void {
  const p = s.pts;
  ctx.strokeStyle = COLORS[s.color] ?? COLORS[0];
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = BRUSH_WIDTHS[s.width] ?? 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (p.length < 4) {
    ctx.beginPath();
    ctx.arc(p[0], p[1], ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length - 2; i += 2) ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
  ctx.lineTo(p[p.length - 2], p[p.length - 1]);
  ctx.stroke();
}

// The sheet: draws the board, and for the drawer turns pointer movement into strokes.
export class CanvasView {
  readonly root = h('div', { class: 'canvaswrap' });
  readonly paper = h('div', { class: 'paper' });
  private readonly canvas = h('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private scale = 1;
  private shown = -1;
  private ghostDirty = true;
  private raf = 0;
  private nextId = 1;
  private live: { id: number; color: number; width: number; sent: number; all: number[]; pending: number[] } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private blocked = false;

  constructor(private readonly board: Board, private readonly host: DrawHost) {
    this.paper.append(this.canvas);
    this.root.append(this.paper);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d canvas');
    this.ctx = ctx;
    new ResizeObserver(() => this.fit()).observe(this.root);
    this.paper.addEventListener('pointerdown', (e) => this.down(e));
    this.paper.addEventListener('pointermove', (e) => this.move(e));
    this.paper.addEventListener('pointerup', (e) => this.up(e));
    this.paper.addEventListener('pointercancel', (e) => this.up(e));
    this.paper.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  fit(): void {
    const cw = this.root.clientWidth;
    const ch = this.root.clientHeight;
    if (cw < 10) return;
    const mobile = window.innerWidth <= 720;
    const w = mobile ? cw : Math.max(100, Math.min(cw, (ch * CANVAS_W) / CANVAS_H));
    const hh = (w * CANVAS_H) / CANVAS_W;
    this.paper.style.width = `${Math.floor(w)}px`;
    this.paper.style.height = `${Math.floor(hh)}px`;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(hh * dpr);
    this.scale = this.canvas.width / CANVAS_W;
    this.shown = -1;
    this.schedule();
  }

  // A small copy of the sheet as it is right now, for the results gallery.
  snapshot(w = 240): string {
    const hh = Math.round((w * CANVAS_H) / CANVAS_W);
    const c = h('canvas');
    c.width = w;
    c.height = hh;
    const x = c.getContext('2d');
    if (!x || this.canvas.width < 2) return '';
    x.drawImage(this.canvas, 0, 0, w, hh);
    return c.toDataURL('image/jpeg', 0.7);
  }

  setDrawing(on: boolean): void {
    this.paper.classList.toggle('drawer', on);
    if (!on) this.cancelLive();
  }

  schedule(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.redraw();
    });
  }

  // Cheap to call every frame: it only draws when the board or the ghost changed.
  update(): void {
    if (this.board.version !== this.shown || this.ghostDirty) this.schedule();
  }

  private redraw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    for (const s of this.board.strokes) paint(ctx, s as Stroke);
    const l = this.live;
    if (l && l.pending.length) {
      const from = l.all.length - l.pending.length;
      const lead = from >= 2 ? l.all.slice(from - 2, from) : [];
      paint(ctx, { color: l.color, width: l.width, pts: [...lead, ...l.pending] });
    }
    this.shown = this.board.version;
    this.ghostDirty = false;
  }

  private at(e: PointerEvent): [number, number] {
    const r = this.paper.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * CANVAS_W);
    const y = Math.round(((e.clientY - r.top) / r.height) * CANVAS_H);
    return [Math.min(CANVAS_W, Math.max(0, x)), Math.min(CANVAS_H, Math.max(0, y))];
  }

  private down(e: PointerEvent): void {
    if (!this.host.canDraw() || this.live || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    this.paper.setPointerCapture(e.pointerId);
    this.blocked = false;
    const id = Math.max(this.nextId, ...this.board.strokes.map((s) => s.id + 1));
    this.nextId = id + 1;
    const [x, y] = this.at(e);
    this.live = { id, color: this.host.color(), width: this.host.width(), sent: 0, all: [x, y], pending: [x, y] };
    this.ghostDirty = true;
    this.timer = setInterval(() => this.flush(), FLUSH_MS);
    this.schedule();
  }

  private move(e: PointerEvent): void {
    const l = this.live;
    if (!l || this.blocked) return;
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const ev of events.length ? events : [e]) {
      const [x, y] = this.at(ev);
      const n = l.all.length;
      if (Math.hypot(x - l.all[n - 2], y - l.all[n - 1]) < MIN_STEP) continue;
      l.all.push(x, y);
      l.pending.push(x, y);
    }
    this.ghostDirty = true;
    if (l.pending.length >= MAX_POINTS_PER_CHUNK * 2 - 4) this.flush();
    this.schedule();
  }

  private up(e: PointerEvent): void {
    if (!this.live) return;
    if (this.paper.hasPointerCapture(e.pointerId)) this.paper.releasePointerCapture(e.pointerId);
    this.flush();
    this.cancelLive();
  }

  private flush(): void {
    const l = this.live;
    if (!l || !l.pending.length) return;
    const pts = l.pending.slice(0, MAX_POINTS_PER_CHUNK * 2);
    const ok = this.host.send({ id: l.id, color: l.color, width: l.width, at: l.sent, pts });
    if (!ok) {
      this.blocked = true;
      this.host.refused();
      l.pending = [];
      return;
    }
    l.sent += pts.length / 2;
    l.pending = l.pending.slice(pts.length);
    this.ghostDirty = true;
    this.schedule();
  }

  private cancelLive(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.live = null;
    this.ghostDirty = true;
    this.schedule();
  }
}
