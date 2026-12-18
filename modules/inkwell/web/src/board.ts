import { BRUSH_COST, CANVAS_H, CANVAS_W, COLORS, INK_MAX, MAX_POINTS_PER_CHUNK, MAX_STROKES, UNDO_REFUND } from './consts.ts';

export interface Stroke {
  id: number;
  color: number;
  width: number;
  // x,y pairs on the fixed canvas grid.
  pts: number[];
  cost: number;
}

export interface Chunk {
  id: number;
  color: number;
  width: number;
  // Index of the first point in this chunk, so a repeated or skipped piece is noticed.
  at: number;
  pts: number[];
}

export function segmentCost(x1: number, y1: number, x2: number, y2: number, width: number): number {
  return Math.hypot(x2 - x1, y2 - y1) * BRUSH_COST[width];
}

// The picture and the ink it cost. The drawer, the host and every watcher run the same rules, so they agree.
export class Board {
  strokes: Stroke[] = [];
  spent = 0;
  // Bumped on every change, so a renderer knows when to redraw.
  version = 0;

  get inkLeft(): number {
    return Math.max(0, INK_MAX - this.spent);
  }

  get inkFraction(): number {
    return this.inkLeft / INK_MAX;
  }

  reset(): void {
    this.strokes = [];
    this.spent = 0;
    this.version++;
  }

  last(): Stroke | undefined {
    return this.strokes[this.strokes.length - 1];
  }

  // Applies a piece of a stroke. False when it was refused: out of ink, bad numbers, or out of order.
  apply(c: Chunk): boolean {
    if (!validChunk(c)) return false;
    let s = this.strokes.find((x) => x.id === c.id);
    if (!s) {
      if (c.at !== 0 || this.strokes.length >= MAX_STROKES || this.inkLeft <= 0) return false;
      // Even a dot costs a little, so dots cannot be spammed for free.
      s = { id: c.id, color: c.color, width: c.width, pts: [], cost: 4 * BRUSH_COST[c.width] };
      this.spent += s.cost;
      this.strokes.push(s);
    }
    const have = s.pts.length / 2;
    if (c.at > have) return false;
    const skip = have - c.at;
    const fresh = c.pts.slice(skip * 2);
    for (let i = 0; i < fresh.length; i += 2) {
      if (this.inkLeft <= 0) break;
      const n = s.pts.length;
      if (n >= 2) {
        const cost = segmentCost(s.pts[n - 2], s.pts[n - 1], fresh[i], fresh[i + 1], s.width);
        s.cost += cost;
        this.spent += cost;
      }
      s.pts.push(fresh[i], fresh[i + 1]);
    }
    this.version++;
    return true;
  }

  undo(): boolean {
    const s = this.strokes.pop();
    if (!s) return false;
    this.spent = Math.max(0, this.spent - s.cost * UNDO_REFUND);
    this.version++;
    return true;
  }

  // The ink already used stays used.
  clear(): void {
    this.strokes = [];
    this.version++;
  }

  // The whole picture as chunks that each fit one frame, for a player who arrives mid-turn.
  replay(): Chunk[] {
    const out: Chunk[] = [];
    for (const s of this.strokes) {
      for (let at = 0; at * 2 < s.pts.length || at === 0; at += MAX_POINTS_PER_CHUNK) {
        out.push({ id: s.id, color: s.color, width: s.width, at, pts: s.pts.slice(at * 2, (at + MAX_POINTS_PER_CHUNK) * 2) });
      }
    }
    return out;
  }
}

export function validChunk(c: Chunk): boolean {
  if (!Number.isInteger(c.id) || c.id < 0 || c.id > 1e6) return false;
  if (!Number.isInteger(c.color) || c.color < 0 || c.color >= COLORS.length) return false;
  if (!Number.isInteger(c.width) || c.width < 0 || c.width >= BRUSH_COST.length) return false;
  if (!Number.isInteger(c.at) || c.at < 0 || c.at > 1e5) return false;
  if (c.pts.length === 0 || c.pts.length % 2 !== 0 || c.pts.length > MAX_POINTS_PER_CHUNK * 2) return false;
  for (let i = 0; i < c.pts.length; i += 2) {
    const x = c.pts[i];
    const y = c.pts[i + 1];
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > CANVAS_W || y < 0 || y > CANVAS_H) return false;
  }
  return true;
}
