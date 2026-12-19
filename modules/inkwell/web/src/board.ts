import { BRUSH_COST, BRUSH_WIDTHS, CANVAS_H, CANVAS_W, FILL_COST, HISTORY_KEEP, INK_LEVELS, KIND_COUNT, MAX_ERASE_IDS, MAX_POINTS_PER_CHUNK, MAX_STROKES, PALETTE, SOLID_AREA_COST, type InkLevel } from './consts.ts';

export const PEN = 0;
export const LINE = 1;
export const RECT = 2;
export const ELLIPSE = 3;
export const FILL = 4;
export const RECT_SOLID = 5;
export const ELLIPSE_SOLID = 6;

export const isSolid = (kind: number): boolean => kind === RECT_SOLID || kind === ELLIPSE_SOLID;
export const isRect = (kind: number): boolean => kind === RECT || kind === RECT_SOLID;
export const isEllipse = (kind: number): boolean => kind === ELLIPSE || kind === ELLIPSE_SOLID;
// Shapes and fills arrive whole, in one piece.
export const isShape = (kind: number): boolean => kind !== PEN;

const POINTS_OF: Record<number, number> = { [LINE]: 4, [RECT]: 4, [ELLIPSE]: 4, [RECT_SOLID]: 4, [ELLIPSE_SOLID]: 4, [FILL]: 2 };

export interface Item {
  id: number;
  kind: number;
  // 24-bit RGB.
  color: number;
  width: number;
  // x,y pairs on the fixed canvas grid; two corners for a shape, one point for a fill.
  pts: number[];
  cost: number;
}

export interface Chunk {
  id: number;
  kind: number;
  color: number;
  width: number;
  // Index of the first point in this chunk, so a repeated or skipped piece is noticed.
  at: number;
  pts: number[];
}

export function segmentCost(x1: number, y1: number, x2: number, y2: number, width: number): number {
  return Math.hypot(x2 - x1, y2 - y1) * BRUSH_COST[width];
}

// The ink a whole shape or fill costs, before it is drawn.
export function shapeCost(kind: number, width: number, pts: readonly number[]): number {
  if (kind === FILL) return FILL_COST;
  const w = Math.abs(pts[2] - pts[0]);
  const h = Math.abs(pts[3] - pts[1]);
  const per = BRUSH_COST[width];
  if (kind === LINE) return Math.hypot(w, h) * per;
  const rect = isRect(kind);
  const outline = rect ? 2 * (w + h) : Math.PI * (3 * (w + h) / 2 - Math.sqrt((w * 3 / 2 + h / 2) * (w / 2 + h * 3 / 2)));
  const area = rect ? w * h : (Math.PI * w * h) / 4;
  return outline * per + (isSolid(kind) ? area * SOLID_AREA_COST : 0);
}

type Action =
  | { k: 'add'; item: Item }
  | { k: 'del'; items: Array<{ at: number; item: Item }> }
  | { k: 'cut'; gesture: number; before: Item[]; after: Item[] };

const DENSE_STEP = 6;
export const MAX_RUB_POINTS = 60;
export const MAX_RUB_RADIUS = 60;

function toSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

const nearDab = (path: readonly number[], reach: number, ax: number, ay: number, bx: number, by: number): boolean => {
  for (let i = 0; i + 1 < path.length; i += 2) if (toSegment(path[i], path[i + 1], ax, ay, bx, by) <= reach) return true;
  return false;
};

// The picture and the ink it uses. The drawer, the host and every watcher run the same rules, so they agree.
export class Board {
  items: Item[] = [];
  // Ink the sheet may hold; Infinity when the host turned the limit off.
  limit: number = INK_LEVELS.normal;
  // Bumped on every change, so a renderer knows when to redraw.
  version = 0;
  // Bumped whenever the sheet is wiped.
  epoch = 0;
  // What the last undo or redo moved; a late joiner holds no history of anything but plain additions.
  lastUndone: 'add' | 'del' | 'cut' | null = null;
  private history: Action[] = [];
  private future: Action[] = [];

  setInk(level: InkLevel): void {
    this.limit = INK_LEVELS[level];
  }

  get spent(): number {
    let n = 0;
    for (const it of this.items) n += it.cost;
    return n;
  }

  get inkLeft(): number {
    return Math.max(0, this.limit - this.spent);
  }

  get inkFraction(): number {
    return Number.isFinite(this.limit) ? this.inkLeft / this.limit : 1;
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  reset(): void {
    this.epoch++;
    this.items = [];
    this.history = [];
    this.future = [];
    this.version++;
  }

  last(): Item | undefined {
    return this.items[this.items.length - 1];
  }

  private record(a: Action): void {
    this.history.push(a);
    if (this.history.length > HISTORY_KEEP) this.history.shift();
    this.future = [];
  }

  // Applies a piece of an item. False when it was refused: out of ink, bad numbers, or out of order.
  // A replay is the host's own picture handed over, so it is never refused for ink.
  apply(c: Chunk, replay = false): boolean {
    if (!validChunk(c)) return false;
    let it = this.items.find((x) => x.id === c.id);
    if (!it) {
      if (c.at !== 0 || this.items.length >= MAX_STROKES || (!replay && this.inkLeft <= 0)) return false;
      // Even a dot costs a little, so dots cannot be spammed for free.
      const cost = c.kind === PEN ? 4 * BRUSH_COST[c.width] : shapeCost(c.kind, c.width, c.pts);
      if (!replay && c.kind !== PEN && cost > this.inkLeft) return false;
      it = { id: c.id, kind: c.kind, color: c.color, width: c.width, pts: [], cost };
      this.items.push(it);
      this.record({ k: 'add', item: it });
    }
    if (c.kind !== PEN) {
      if (it.pts.length === 0) it.pts = c.pts.slice();
      this.version++;
      return true;
    }
    const have = it.pts.length / 2;
    if (c.at > have) return false;
    const fresh = c.pts.slice((have - c.at) * 2);
    for (let i = 0; i < fresh.length; i += 2) {
      if (!replay && this.inkLeft <= 0) break;
      const n = it.pts.length;
      if (n >= 2) it.cost += segmentCost(it.pts[n - 2], it.pts[n - 1], fresh[i], fresh[i + 1], it.width);
      it.pts.push(fresh[i], fresh[i + 1]);
    }
    this.version++;
    return true;
  }

  // False as soon as one piece is refused, so the caller can ask for the picture again.
  applyAll(cs: readonly Chunk[], replay = false): boolean {
    let ok = true;
    for (const c of cs) ok = this.apply(c, replay) && ok;
    return ok;
  }

  undo(): boolean {
    const a = this.history.pop();
    if (!a) return false;
    this.lastUndone = a.k;
    this.reverse(a);
    this.future.push(a);
    this.version++;
    return true;
  }

  redo(): boolean {
    const a = this.future.pop();
    if (!a) return false;
    this.lastUndone = a.k;
    this.replayAction(a);
    this.history.push(a);
    this.version++;
    return true;
  }

  private reverse(a: Action): void {
    if (a.k === 'cut') this.items = a.before.slice();
    else if (a.k === 'add') this.items = this.items.filter((x) => x !== a.item);
    else for (const { at, item } of a.items) this.items.splice(Math.min(at, this.items.length), 0, item);
  }

  private replayAction(a: Action): void {
    if (a.k === 'cut') this.items = a.after.slice();
    else if (a.k === 'add') this.items.push(a.item);
    else {
      const gone = new Set(a.items.map((x) => x.item));
      this.items = this.items.filter((x) => !gone.has(x));
    }
  }

  // A rubber: cuts pen strokes where the circles at these points pass, and gives back the ink of the cut away part.
  // Passes of one gesture share an undo step.
  rub(gesture: number, radius: number, path: readonly number[]): boolean {
    if (!validRub(gesture, radius, path)) return false;
    const before = this.items.slice();
    let nextId = this.items.reduce((m, it) => Math.max(m, it.id), 0) + 1;
    const out: Item[] = [];
    let changed = false;
    for (const it of this.items) {
      const pieces = it.kind === PEN ? cutPen(it, radius, path) : null;
      if (!pieces) {
        out.push(it);
        continue;
      }
      changed = true;
      pieces.forEach((pts, i) => out.push({ ...it, id: i === 0 ? it.id : nextId++, pts, cost: pts.length >= 4 ? lineCost(pts, it.width) : 0 }));
    }
    if (!changed || out.length > MAX_STROKES) return false;
    this.items = out;
    const top = this.history[this.history.length - 1];
    if (top && top.k === 'cut' && top.gesture === gesture) top.after = out.slice();
    else this.record({ k: 'cut', gesture, before, after: out.slice() });
    this.version++;
    return true;
  }

  // Removes whole drawings by id, and gives their ink back.
  erase(ids: readonly number[]): boolean {
    if (ids.length > MAX_ERASE_IDS) return false;
    const want = new Set(ids);
    const hit = this.items.map((item, at) => ({ at, item })).filter((x) => want.has(x.item.id));
    if (!hit.length) return false;
    const a: Action = { k: 'del', items: hit };
    this.replayAction(a);
    this.record(a);
    this.version++;
    return true;
  }

  // Everything comes off the sheet, and Undo can bring it back.
  clear(): boolean {
    if (!this.items.length) return false;
    const a: Action = { k: 'del', items: this.items.map((item, at) => ({ at, item })) };
    this.replayAction(a);
    this.record(a);
    this.version++;
    return true;
  }

  // The whole picture as chunks that each fit one frame, for a player who arrives mid-turn.
  replay(): Chunk[] {
    const out: Chunk[] = [];
    for (const s of this.items) {
      for (let at = 0; at * 2 < s.pts.length || at === 0; at += MAX_POINTS_PER_CHUNK) {
        out.push({ id: s.id, kind: s.kind, color: s.color, width: s.width, at, pts: s.pts.slice(at * 2, (at + MAX_POINTS_PER_CHUNK) * 2) });
      }
    }
    return out;
  }
}

export function validRub(gesture: number, radius: number, path: readonly number[]): boolean {
  if (!Number.isInteger(gesture) || gesture < 0 || gesture > 1e6 || !Number.isInteger(radius) || radius < 1 || radius > MAX_RUB_RADIUS) return false;
  if (path.length < 2 || path.length % 2 !== 0 || path.length > MAX_RUB_POINTS * 2) return false;
  return path.every((v, i) => Number.isInteger(v) && v >= 0 && v <= (i % 2 ? CANVAS_H : CANVAS_W));
}

function lineCost(pts: readonly number[], width: number): number {
  let c = 0;
  for (let i = 0; i + 3 < pts.length; i += 2) c += segmentCost(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], width);
  return c;
}

// Long gaps between pen points are filled in so the rubber can cut inside them.
function densify(pts: readonly number[]): number[] {
  const out = [pts[0], pts[1]];
  for (let i = 2; i < pts.length; i += 2) {
    const dx = pts[i] - pts[i - 2];
    const dy = pts[i + 1] - pts[i - 1];
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / DENSE_STEP));
    for (let k = 1; k <= n; k++) out.push(Math.round(pts[i - 2] + (dx * k) / n), Math.round(pts[i - 1] + (dy * k) / n));
  }
  return out;
}

// The runs of a pen stroke the rubber leaves, or null when it does not reach the stroke at all.
function cutPen(it: Item, radius: number, path: readonly number[]): number[][] | null {
  const reach = radius + BRUSH_WIDTHS[it.width] / 2;
  const p = it.pts.length < 4 ? it.pts : densify(it.pts);
  if (p.length < 4) return nearDab(path, reach, p[0], p[1], p[0], p[1]) ? [] : null;
  const kept: boolean[] = [];
  for (let i = 0; i + 3 < p.length; i += 2) kept.push(!nearDab(path, reach, p[i], p[i + 1], p[i + 2], p[i + 3]));
  if (kept.every(Boolean)) return null;
  const runs: number[][] = [];
  let run: number[] = [];
  kept.forEach((ok, k) => {
    if (ok) {
      if (!run.length) run.push(p[k * 2], p[k * 2 + 1]);
      run.push(p[k * 2 + 2], p[k * 2 + 3]);
    } else if (run.length) {
      runs.push(run);
      run = [];
    }
  });
  if (run.length) runs.push(run);
  return runs;
}

export function validChunk(c: Chunk): boolean {
  if (!Number.isInteger(c.id) || c.id < 0 || c.id > 1e6) return false;
  if (!Number.isInteger(c.kind) || c.kind < 0 || c.kind >= KIND_COUNT) return false;
  if (!Number.isInteger(c.color) || c.color < 0 || c.color > 0xffffff) return false;
  if (!Number.isInteger(c.width) || c.width < 0 || c.width >= BRUSH_COST.length) return false;
  if (!Number.isInteger(c.at) || c.at < 0 || c.at > 1e5) return false;
  if (c.pts.length === 0 || c.pts.length % 2 !== 0 || c.pts.length > MAX_POINTS_PER_CHUNK * 2) return false;
  const exact = POINTS_OF[c.kind];
  if (exact !== undefined && (c.pts.length !== exact || c.at !== 0)) return false;
  for (let i = 0; i < c.pts.length; i += 2) {
    const x = c.pts[i];
    const y = c.pts[i + 1];
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > CANVAS_W || y < 0 || y > CANVAS_H) return false;
  }
  return true;
}

export const paletteColor = (i: number): number => PALETTE[i] ?? PALETTE[0];
