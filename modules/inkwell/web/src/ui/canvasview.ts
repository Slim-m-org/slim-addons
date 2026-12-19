import { ELLIPSE, ELLIPSE_SOLID, FILL, LINE, MAX_RUB_POINTS, PEN, RECT, RECT_SOLID, type Board, type Chunk } from '../board.ts';
import { BRUSH_WIDTHS, CANVAS_H, CANVAS_W, MAX_ERASE_IDS, MAX_POINTS_PER_CHUNK, PAPER } from '../consts.ts';
import { erasedBy, touches } from '../hit.ts';
import { css, paintItem, Renderer } from '../render.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import { LAND, STACK } from './layout.ts';

export type Tool = 'pen' | 'eraser' | 'line' | 'rect' | 'ellipse' | 'fill';

export interface DrawHost {
  canDraw(): boolean;
  tool(): Tool;
  color(): number;
  width(): number;
  solid(): boolean;
  // False when the drawing was refused, for example because the ink ran out.
  send(c: Chunk): boolean;
  erase(ids: number[]): void;
  rub(gesture: number, radius: number, path: number[]): void;
  refused(at: [number, number] | null): void;
}

const FLUSH_MS = 60;
const MIN_STEP = 2.5;
const MIN_SHAPE = 4;
const ERASER_REACH = 10;

const SHAPE_KIND: Record<string, [number, number]> = { line: [LINE, LINE], rect: [RECT, RECT_SOLID], ellipse: [ELLIPSE, ELLIPSE_SOLID] };

const RUB_STEP = 6;
const FEED_MIN = 96;

interface Live { id: number; kind: number; color: number; width: number; sent: number; all: number[]; pending: number[] }

// The sheet: draws the board, and for the drawer turns pointer movement into strokes, shapes, fills and erasing.
export class CanvasView {
  readonly root = h('div', { class: 'canvaswrap' });
  readonly paper = h('div', { class: 'paper' });
  private readonly canvas = h('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly renderer = new Renderer();
  private scale = 1;
  private shown = -1;
  private ghostDirty = true;
  private lastRoom = 0;
  private pointer: [number, number] | null = null;
  private raf = 0;
  private nextId = 1;
  private live: Live | null = null;
  private erased = new Set<number>();
  private dabs: number[] = [];
  private lastDab: [number, number] | null = null;
  private hover: [number, number] | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private blocked = false;

  constructor(private readonly board: Board, private readonly host: DrawHost) {
    this.paper.append(this.canvas);
    this.root.append(this.paper);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d canvas');
    this.ctx = ctx;
    new ResizeObserver(() => this.fit()).observe(this.root);
    globalThis.addEventListener('resize', () => this.fit());
    this.paper.addEventListener('pointerdown', (e) => this.down(e));
    this.paper.addEventListener('pointermove', (e) => this.move(e));
    this.paper.addEventListener('pointerup', (e) => this.up(e));
    this.paper.addEventListener('pointercancel', (e) => this.up(e));
    this.paper.addEventListener('pointerleave', () => this.moveHover(null));
    this.paper.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // In the one-column layout the sheet takes what the other panels leave, never less than a thumbnail.
  private room(): number {
    const play = this.root.closest('.play') as HTMLElement | null;
    if (!play) return Infinity;
    const box = getComputedStyle(play);
    const gap = Number.parseFloat(box.rowGap) || 0;
    let used = (Number.parseFloat(box.paddingTop) || 0) + (Number.parseFloat(box.paddingBottom) || 0);
    let parts = 0;
    for (const c of play.children) {
      const el = c as HTMLElement;
      if (el.contains(this.root)) continue;
      if (el.classList.contains('chat') && getComputedStyle(el).display === 'none') continue;
      parts++;
      used += el.classList.contains('chat') ? Number.parseFloat(getComputedStyle(el).minHeight) || 0 : el.offsetHeight;
    }
    const tb = play.querySelector('.toolbar') as HTMLElement | null;
    const extra = tb && tb.offsetParent ? tb.offsetHeight + gap : 0;
    return play.clientHeight - used - gap * parts - extra;
  }

  // The drawer's guess feed needs two lines of room; without it the sheet keeps its size and guesses come as a note over its top edge.
  private decideFeed(): void {
    const play = this.root.closest('.play') as HTMLElement | null;
    if (!play) return;
    let fits = !matchMedia(STACK).matches && !matchMedia(LAND).matches;
    if (matchMedia(STACK).matches) {
      const chat = play.querySelector('.chat') as HTMLElement | null;
      const hidden = !chat || getComputedStyle(chat).display === 'none';
      const need = Number.parseFloat(getComputedStyle(chat ?? play).minHeight) || FEED_MIN;
      const gap = Number.parseFloat(getComputedStyle(play).rowGap) || 0;
      const roomWith = hidden ? this.room() - Math.max(need, FEED_MIN) - gap : this.room();
      fits = Math.min(this.root.clientWidth, (roomWith * CANVAS_W) / CANVAS_H) >= 0.6 * this.root.clientWidth;
    }
    play.classList.toggle('nofeed', !fits);
  }

  // Cheap to call on every update: it only resizes the sheet when the room around it changed.
  refit(): void {
    this.decideFeed();
    if (!matchMedia(STACK).matches) return;
    const room = Math.round(this.room());
    if (room !== this.lastRoom) this.fit();
  }

  fit(): void {
    const cw = this.root.clientWidth;
    const ch = this.root.clientHeight;
    if (cw < 10) return;
    this.decideFeed();
    const stacked = matchMedia(STACK).matches;
    this.lastRoom = Math.round(this.room());
    const w = stacked ? Math.max(100, Math.min(cw, (this.room() * CANVAS_W) / CANVAS_H)) : Math.max(100, Math.min(cw, (ch * CANVAS_W) / CANVAS_H));
    const hh = (w * CANVAS_H) / CANVAS_W;
    this.paper.style.width = `${Math.floor(w)}px`;
    this.paper.style.height = `${Math.floor(hh)}px`;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(hh * dpr);
    this.scale = this.canvas.width / CANVAS_W;
    this.shown = -1;
    this.schedule();
  }

  setDrawing(on: boolean): void {
    this.paper.classList.toggle('drawer', on);
    if (!on) {
      this.cancelLive();
      this.hover = null;
    }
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

  // The fills as they are now, for a picture that outlives this sheet.
  snapshotFills(): Renderer {
    return this.renderer.snapshot(this.board.epoch);
  }

  private redraw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.fillStyle = css(PAPER);
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    this.renderer.paint(ctx, this.board.items, this.board.epoch);
    this.ghost(ctx);
    this.shown = this.board.version;
    this.ghostDirty = false;
  }

  private ghost(ctx: CanvasRenderingContext2D): void {
    const l = this.live;
    if (l && l.kind === PEN && l.pending.length) {
      const from = l.all.length - l.pending.length;
      const lead = from >= 2 ? l.all.slice(from - 2, from) : [];
      paintItem(ctx, { kind: PEN, color: l.color, width: l.width, pts: [...lead, ...l.pending] });
    } else if (l && l.kind !== PEN && l.kind !== FILL && l.all.length >= 4) {
      ctx.globalAlpha = 0.75;
      paintItem(ctx, { kind: l.kind, color: l.color, width: l.width, pts: l.all });
      ctx.globalAlpha = 1;
    }
    if (this.hover && this.host.canDraw() && this.host.tool() === 'eraser') {
      ctx.strokeStyle = '#1b1d2e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.hover[0], this.hover[1], this.eraserRadius(), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private eraserRadius(): number {
    return ERASER_REACH + BRUSH_WIDTHS[this.host.width()] / 2;
  }

  private at(e: PointerEvent): [number, number] {
    const r = this.paper.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * CANVAS_W);
    const y = Math.round(((e.clientY - r.top) / r.height) * CANVAS_H);
    return [Math.min(CANVAS_W, Math.max(0, x)), Math.min(CANVAS_H, Math.max(0, y))];
  }

  private newId(): number {
    const id = Math.max(this.nextId, ...this.board.items.map((s) => s.id + 1));
    this.nextId = id + 1;
    return id;
  }

  // The latest guess as one whole line over the top edge of the sheet, never in the pen's way.
  note(text: string): void {
    for (const old of this.paper.querySelectorAll('.latest')) old.remove();
    const line = h('div', { class: 'latest', text });
    this.paper.append(line);
    setTimeout(() => line.remove(), 3500);
  }

  // A short note where the pen is, because a corner line and a click sound are easy to miss mid-stroke.
  flash(at: [number, number] | null, text: string): void {
    const note = h('div', { class: 'flash', text });
    const [x, y] = at ?? [CANVAS_W / 2, CANVAS_H / 2];
    note.style.left = `${(x / CANVAS_W) * 100}%`;
    note.style.top = `${(y / CANVAS_H) * 100}%`;
    this.paper.append(note);
    setTimeout(() => note.remove(), 1400);
  }

  private down(e: PointerEvent): void {
    if (!this.host.canDraw() || this.live || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    this.paper.setPointerCapture(e.pointerId);
    this.blocked = false;
    this.pointer = this.at(e);
    const [x, y] = this.at(e);
    const tool = this.host.tool();
    const color = this.host.color();
    const width = this.host.width();
    if (tool === 'fill') {
      if (!this.host.send({ id: this.newId(), kind: FILL, color, width, at: 0, pts: [x, y] })) this.host.refused(this.pointer);
      this.live = { id: -1, kind: FILL, color, width, sent: 0, all: [], pending: [] };
      return;
    }
    const kind = tool === 'pen' || tool === 'eraser' ? PEN : SHAPE_KIND[tool][this.host.solid() ? 1 : 0];
    this.live = { id: this.newId(), kind, color, width, sent: 0, all: [x, y], pending: [x, y] };
    this.erased = new Set();
    this.dabs = [];
    this.lastDab = null;
    if (tool === 'eraser') {
      this.eraseAlong([x, y]);
      this.timer = setInterval(() => this.flushRub(), FLUSH_MS);
    } else if (kind === PEN) this.timer = setInterval(() => this.flush(), FLUSH_MS);
    this.ghostDirty = true;
    this.schedule();
  }

  private moveHover(p: [number, number] | null): void {
    this.hover = p;
    this.ghostDirty = true;
    this.schedule();
  }

  private move(e: PointerEvent): void {
    const l = this.live;
    if (!l) {
      if (e.pointerType === 'mouse') this.moveHover(this.at(e));
      return;
    }
    this.pointer = this.at(e);
    if (this.blocked || l.kind === FILL) return;
    const tool = this.host.tool();
    if (tool === 'eraser') {
      const [x, y] = this.at(e);
      this.hover = [x, y];
      this.eraseAlong([x, y]);
    } else if (l.kind === PEN) this.extendPen(e, l);
    else this.stretch(e, l);
    this.ghostDirty = true;
    this.schedule();
  }

  private extendPen(e: PointerEvent, l: Live): void {
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const ev of events.length ? events : [e]) {
      const [x, y] = this.at(ev);
      const n = l.all.length;
      if (Math.hypot(x - l.all[n - 2], y - l.all[n - 1]) < MIN_STEP) continue;
      l.all.push(x, y);
      l.pending.push(x, y);
    }
    if (l.pending.length >= MAX_POINTS_PER_CHUNK * 2 - 4) this.flush();
  }

  // Shift squares a rectangle or ellipse and snaps a line to 45 degrees.
  private stretch(e: PointerEvent, l: Live): void {
    let [x, y] = this.at(e);
    const [sx, sy] = [l.all[0], l.all[1]];
    if (e.shiftKey) {
      const dx = x - sx;
      const dy = y - sy;
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      if (l.kind === LINE) {
        if (Math.abs(dx) > 2 * Math.abs(dy)) y = sy;
        else if (Math.abs(dy) > 2 * Math.abs(dx)) x = sx;
        else [x, y] = [sx + Math.sign(dx) * side, sy + Math.sign(dy) * side];
      } else [x, y] = [sx + Math.sign(dx || 1) * side, sy + Math.sign(dy || 1) * side];
      x = Math.min(CANVAS_W, Math.max(0, x));
      y = Math.min(CANVAS_H, Math.max(0, y));
    }
    l.all = [sx, sy, x, y];
  }

  // Pen strokes are cut where the rubber passes; shapes and fills go whole.
  private eraseAlong(p: [number, number]): void {
    const from = this.lastDab;
    this.lastDab = p;
    const steps = from ? Math.max(1, Math.ceil(Math.hypot(p[0] - from[0], p[1] - from[1]) / RUB_STEP)) : 1;
    for (let k = 1; k <= steps; k++) {
      const at: [number, number] = from ? [Math.round(from[0] + ((p[0] - from[0]) * k) / steps), Math.round(from[1] + ((p[1] - from[1]) * k) / steps)] : p;
      this.rubAt(at);
    }
  }

  private rubAt(p: [number, number]): void {
    const r = this.eraserRadius();
    const left = this.board.items.filter((it) => !this.erased.has(it.id));
    const hit = erasedBy(left.filter((it) => it.kind !== PEN && it.kind !== FILL), p, r);
    const onPen = left.some((it) => it.kind === PEN && touches(it, p[0], p[1], r));
    if (!hit.length && !onPen) {
      const fill = this.renderer.fillAt(left, p[0], p[1]);
      if (fill !== null) hit.push(fill);
    }
    for (const id of hit.slice(0, MAX_ERASE_IDS)) this.erased.add(id);
    if (hit.length) this.host.erase(hit.slice(0, MAX_ERASE_IDS));
    if (onPen) {
      this.dabs.push(p[0], p[1]);
      if (this.dabs.length >= MAX_RUB_POINTS * 2) this.flushRub();
    }
  }

  private flushRub(): void {
    const l = this.live;
    if (!l || !this.dabs.length) return;
    this.host.rub(l.id, this.eraserRadius(), this.dabs.slice(0, MAX_RUB_POINTS * 2));
    this.dabs = this.dabs.slice(MAX_RUB_POINTS * 2);
    this.ghostDirty = true;
    this.schedule();
  }

  private up(e: PointerEvent): void {
    const l = this.live;
    if (!l) return;
    if (this.paper.hasPointerCapture(e.pointerId)) this.paper.releasePointerCapture(e.pointerId);
    if (this.host.tool() === 'eraser') this.flushRub();
    else if (l.kind === PEN) this.flush();
    else if (l.kind !== PEN && l.kind !== FILL) this.finishShape(l);
    this.cancelLive();
  }

  private finishShape(l: Live): void {
    if (l.all.length < 4 || Math.hypot(l.all[2] - l.all[0], l.all[3] - l.all[1]) < MIN_SHAPE) return;
    if (!this.host.send({ id: l.id, kind: l.kind, color: l.color, width: l.width, at: 0, pts: l.all.slice(0, 4) })) this.host.refused(this.pointer);
  }

  private flush(): void {
    const l = this.live;
    if (!l || !l.pending.length || l.kind !== PEN) return;
    const pts = l.pending.slice(0, MAX_POINTS_PER_CHUNK * 2);
    const ok = this.host.send({ id: l.id, kind: PEN, color: l.color, width: l.width, at: l.sent, pts });
    if (!ok) {
      this.blocked = true;
      this.host.refused(this.pointer);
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
