import { COLS, ROWS } from './consts.ts';
import { RUBBLE_KIND } from './pieces.ts';
import type { Cell } from './pieces.ts';

const WALL = 255;

// The stack: a rectangle of cells where 0 is empty, 1 to 9 a piece and 10 gravel.
export class Grid {
  readonly cells: Uint8Array;

  constructor(readonly w = COLS, readonly h = ROWS) {
    this.cells = new Uint8Array(w * h);
  }

  get(x: number, y: number): number {
    if (x < 0 || x >= this.w || y >= this.h || y < 0) return WALL;
    return this.cells[y * this.w + x];
  }

  solid(x: number, y: number): boolean { return this.get(x, y) !== 0; }

  fits(cells: readonly Cell[], ox: number, oy: number): boolean {
    for (const [cx, cy] of cells) if (this.solid(ox + cx, oy + cy)) return false;
    return true;
  }

  place(cells: readonly Cell[], ox: number, oy: number, kind: number): void {
    for (const [cx, cy] of cells) {
      const x = ox + cx;
      const y = oy + cy;
      if (x >= 0 && x < this.w && y >= 0 && y < this.h) this.cells[y * this.w + x] = kind + 1;
    }
  }

  // Rows with every column filled; columns in `skip` (an idle lane of a shared board) need not be.
  fullRows(skip?: ReadonlySet<number> | null): number[] {
    const out: number[] = [];
    for (let y = 0; y < this.h; y++) {
      let full = true;
      let any = false;
      for (let x = 0; x < this.w && full; x++) {
        const filled = this.cells[y * this.w + x] !== 0;
        any ||= filled;
        full = filled || (skip?.has(x) ?? false);
      }
      if (full && any) out.push(y);
    }
    return out;
  }

  clearRows(rows: readonly number[]): void {
    if (rows.length === 0) return;
    const gone = new Set(rows);
    let dest = this.h - 1;
    for (let y = this.h - 1; y >= 0; y--) {
      if (gone.has(y)) continue;
      if (dest !== y) this.cells.copyWithin(dest * this.w, y * this.w, (y + 1) * this.w);
      dest--;
    }
    this.cells.fill(0, 0, (dest + 1) * this.w);
  }

  // Pushes the stack up by one gravel row with a gap at `hole`. True when something was pushed off the top.
  addRubble(hole: number): boolean {
    let lost = false;
    for (let x = 0; x < this.w; x++) if (this.cells[x] !== 0) lost = true;
    this.cells.copyWithin(0, this.w);
    const base = (this.h - 1) * this.w;
    for (let x = 0; x < this.w; x++) this.cells[base + x] = x === hole ? 0 : RUBBLE_KIND;
    return lost;
  }

  top(): number {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.cells[y * this.w + x] !== 0) return y;
    return this.h;
  }

  isEmpty(): boolean { return this.top() === this.h; }

  clone(): Grid {
    const g = new Grid(this.w, this.h);
    g.cells.set(this.cells);
    return g;
  }
}

const GLYPHS = '.123456789g';

// One character per cell, a row per segment, empty rows from the top left out.
export function encodeGrid(g: Grid): string {
  const top = Math.min(g.top(), g.h);
  const rows: string[] = [];
  for (let y = top; y < g.h; y++) {
    let r = '';
    for (let x = 0; x < g.w; x++) r += GLYPHS[g.cells[y * g.w + x]] ?? '.';
    rows.push(r);
  }
  return rows.join('');
}

export function decodeGrid(into: Grid, text: string): boolean {
  if (text.length % into.w !== 0 || text.length > into.cells.length) return false;
  const rows = text.length / into.w;
  const next = new Uint8Array(into.cells.length);
  const start = (into.h - rows) * into.w;
  for (let i = 0; i < text.length; i++) {
    const v = GLYPHS.indexOf(text[i]);
    if (v < 0) return false;
    next[start + i] = v;
  }
  into.cells.set(next);
  return true;
}
