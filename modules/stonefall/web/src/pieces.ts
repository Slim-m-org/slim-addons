import { mulberry32, shuffle } from '../../../../web-shared/src/util.ts';

export type Cell = readonly [number, number];

export interface Shape { name: string; box: number; cells: Cell[]; color: string; light: string }

// Nine shapes: the fours, a three, and one of five. Colours are the dark page's; usePalette swaps them for light.
export const SHAPES: Shape[] = [
  { name: 'Bar', box: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]], color: '#d55e00', light: '#f0a070' },
  { name: 'Pip', box: 2, cells: [[0, 0], [0, 1], [1, 1]], color: '#8f7be8', light: '#c4b8f5' },
  { name: 'Block', box: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]], color: '#3a86d0', light: '#8dbbea' },
  { name: 'Tee', box: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]], color: '#ecd83e', light: '#f7ee93' },
  { name: 'Hook', box: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]], color: '#56b4e9', light: '#a3d6f3' },
  { name: 'Crook', box: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]], color: '#d17fae', light: '#e8b5d0' },
  { name: 'Step', box: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]], color: '#e8a020', light: '#f4cd7e' },
  { name: 'Zig', box: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]], color: '#1aa57c', light: '#7fd3b8' },
  { name: 'Bulb', box: 3, cells: [[0, 0], [1, 0], [0, 1], [1, 1], [1, 2]], color: '#e6e6e8', light: '#ffffff' },
];
export const KINDS = SHAPES.length;

const DARK_SET = SHAPES.map((x) => [x.color, x.light]);
const LIGHT_SET = [['#8a3a00', '#c27a4a'], ['#5f4cc4', '#9a8ce0'], ['#1f62a8', '#6fa0d6'], ['#a39a00', '#c9c03a'], ['#4aa8e0', '#8cc8ee'], ['#a8487c', '#d08bb0'], ['#b36d00', '#d9a04a'], ['#00785a', '#4cb596'], ['#2f343a', '#6a7077']];

// Dark and light pages each get colours that read against their own background; no shape keeps the colour other falling-block games give it.
export function usePalette(light: boolean): void {
  SHAPES.forEach((x, k) => {
    [x.color, x.light] = light ? LIGHT_SET[k] : DARK_SET[k];
  });
}
export const RUBBLE_KIND = 10;
export const RUBBLE_COLOR = '#7b838c';

function key(cells: Cell[]): string {
  const mx = Math.min(...cells.map((c) => c[0]));
  const my = Math.min(...cells.map((c) => c[1]));
  return cells.map(([x, y]) => `${x - mx},${y - my}`).sort((a, b) => a.localeCompare(b)).join(';');
}

function turn(cells: Cell[], box: number): Cell[] {
  return cells.map(([x, y]): Cell => [box - 1 - y, x]);
}

const TABLE: Cell[][][] = SHAPES.map((s) => {
  const out: Cell[][] = [s.cells];
  for (let i = 1; i < 4; i++) out.push(turn(out[i - 1], s.box));
  return out;
});

// Cells of piece `kind` after `rot` quarter turns clockwise.
export const cellsOf = (kind: number, rot: number): Cell[] => TABLE[kind][((rot % 4) + 4) % 4];

// The turns that look different, so a bot does not try a square four times.
export function distinctRotations(kind: number): number[] {
  const seen = new Set<string>();
  const out: number[] = [];
  for (let r = 0; r < 4; r++) {
    const k = key(cellsOf(kind, r));
    if (!seen.has(k)) {
      seen.add(k);
      out.push(r);
    }
  }
  return out;
}

// Where a turned piece is tried, nearest first, so a turn next to a wall or a stack never just fails.
export const KICKS: Cell[] = [
  [0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, -2], [-2, -1], [2, -1], [-1, -2], [1, -2], [-3, 0], [3, 0],
];

// Deals the same order to every page given the same seed: shuffled bags of all nine.
export class PieceSource {
  private readonly rand: () => number;
  private readonly queue: number[] = [];
  private taken = 0;

  constructor(seed: number) {
    this.rand = mulberry32(seed);
  }

  private fill(upTo: number): void {
    while (this.queue.length <= upTo) this.queue.push(...shuffle(Array.from({ length: KINDS }, (_, i) => i), this.rand));
  }

  peek(offset: number): number {
    this.fill(offset);
    return this.queue[offset];
  }

  next(): number {
    this.fill(0);
    this.taken++;
    return this.queue.shift() as number;
  }

  get count(): number { return this.taken; }
}
