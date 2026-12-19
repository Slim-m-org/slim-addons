import { VISIBLE } from './consts.ts';

export interface Rect { x: number; y: number; w: number; h: number }
export interface BoardBox extends Rect { cell: number }

export type Shape = 'wide' | 'tall' | 'side';
export type PadKind = 'none' | 'bottom' | 'sides';

export interface Layout {
  shape: Shape;
  pad: PadKind;
  board: BoardBox;
  hold: Rect;
  holdCell: number;
  next: Rect;
  nextCell: number;
  meter: Rect;
  stats: Rect;
  minis: BoardBox[];
  // Where the touch buttons live, for the page to position its buttons by.
  padRect: Rect;
}

export interface LayoutIn { w: number; h: number; opponents: number; cols: number; touch: boolean }

const PAD = 10;
// The page's own buttons sit along the top edge.
const TOP = 46;
// Phones in portrait carry a taller header row so the buttons clear the board.
const TOP_TALL = 58;
// Two rows of touch buttons, 52 and 72 px, plus their padding and a safe-area allowance.
export const PAD_TALL = 168;
const GAP = 12;
const LABEL = 16;
const PANEL = 2.9;
const SLIM_PANEL = 2.3;
const METER = 0.4;
const RAIL = 156;

// Lays boards in a grid inside `area` as large as they go; returns the cell size and each board's box.
export function fitMinis(area: Rect, n: number, cols: number): { cell: number; per: number; boxes: BoardBox[] } {
  if (n <= 0 || area.w < 20 || area.h < 20) return { cell: 0, per: 1, boxes: [] };
  let best = { cell: 0, per: 1 };
  for (let per = 1; per <= n; per++) {
    const rows = Math.ceil(n / per);
    const cw = (area.w - (per - 1) * GAP) / (per * cols);
    const ch = (area.h - rows * LABEL - (rows - 1) * GAP) / (rows * VISIBLE);
    const cell = Math.floor(Math.min(cw, ch));
    if (cell > best.cell) best = { cell, per };
  }
  const cell = Math.max(2, best.cell);
  const rows = Math.ceil(n / best.per);
  const bw = cell * cols;
  const bh = cell * VISIBLE;
  const boxes: BoardBox[] = [];
  const top = area.y + Math.max(0, (area.h - rows * (bh + LABEL) - (rows - 1) * GAP) / 2);
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / best.per);
    const inRow = Math.min(best.per, n - r * best.per);
    const left = area.x + (area.w - (inRow * bw + (inRow - 1) * GAP)) / 2;
    boxes.push({ x: left + (i % best.per) * (bw + GAP), y: top + r * (bh + LABEL + GAP) + LABEL, w: bw, h: bh, cell });
  }
  return { cell, per: best.per, boxes };
}

// `slim` narrows the hold and next panels where width is short, as on a portrait phone.
function cluster(x: number, y: number, c: number, cols: number, slim = false): Pick<Layout, 'board' | 'hold' | 'next' | 'meter' | 'stats' | 'holdCell' | 'nextCell'> {
  const bw = cols * c;
  const panel = (slim ? SLIM_PANEL : PANEL) * c;
  const piece = slim ? 0.55 : 0.66;
  const meter = METER * c;
  const bx = x + panel + meter + GAP / 2;
  return {
    board: { x: bx, y, w: bw, h: VISIBLE * c, cell: c },
    meter: { x: bx - meter - 2, y, w: meter, h: VISIBLE * c },
    hold: { x: x, y, w: panel, h: panel * 0.95 },
    holdCell: c * piece,
    next: { x: bx + bw + GAP / 2, y, w: panel, h: panel * 4.6 },
    nextCell: c * piece,
    stats: { x: x, y: y + panel * 0.95 + GAP, w: panel, h: VISIBLE * c - panel * 0.95 - GAP },
  };
}

const clusterWidth = (c: number, cols: number, slim = false): number => (cols + 2 * (slim ? SLIM_PANEL : PANEL) + METER) * c + GAP;

export function computeLayout(i: LayoutIn): Layout {
  const landscape = i.w >= i.h * 1.05;
  const shape: Shape = i.w >= 900 && i.h >= 560 && landscape ? 'wide' : landscape ? 'side' : 'tall';
  if (shape === 'tall') return tall(i);
  return shape === 'wide' ? wide(i) : side(i);
}

function wide(i: LayoutIn): Layout {
  const n = i.opponents;
  const byH = (i.h - TOP - PAD) / VISIBLE;
  const share = n > 0 ? 0.56 : 0.9;
  const byW = (i.w * share - GAP) / (i.cols + 2 * PANEL + METER);
  const c = Math.floor(Math.max(8, Math.min(byH, byW)));
  const cw = clusterWidth(c, i.cols);
  const lift = i.touch ? 150 : 0;
  const mcols = Math.min(9, i.cols);
  if (n === 1) return wideDuo(i, c, cw, lift, mcols);
  const x = Math.round((i.w - cw) / 2);
  const y = TOP + Math.round((i.h - TOP - PAD - VISIBLE * c) / 2);
  const left: Rect = { x: PAD, y: TOP, w: x - 2 * PAD, h: i.h - TOP - PAD - lift };
  const right: Rect = { x: x + cw + PAD, y: TOP, w: i.w - (x + cw) - 2 * PAD, h: i.h - TOP - PAD - lift };
  return { shape: 'wide', pad: i.touch ? 'sides' : 'none', ...cluster(x, y, c, i.cols), minis: splitSides(left, right, n, mcols), padRect: { x: 0, y: 0, w: i.w, h: i.h } };
}

// One rival: the board and the rival sit together in the middle, so neither side is empty.
function wideDuo(i: LayoutIn, c: number, cw: number, lift: number, mcols: number): Layout {
  const cell = Math.max(4, Math.floor(Math.min(c, (i.h - TOP - PAD - LABEL - lift) / VISIBLE, (i.w - cw - 4 * PAD) / mcols)));
  const mw = cell * mcols;
  const x = Math.round((i.w - (cw + 2 * PAD + mw)) / 2);
  const y = TOP + Math.round((i.h - TOP - PAD - VISIBLE * c) / 2);
  const my = TOP + Math.round((i.h - TOP - PAD - lift - LABEL - VISIBLE * cell) / 2) + LABEL;
  const mini: BoardBox = { x: x + cw + 2 * PAD, y: my, w: mw, h: VISIBLE * cell, cell };
  return { shape: 'wide', pad: i.touch ? 'sides' : 'none', ...cluster(x, y, c, i.cols), minis: [mini], padRect: { x: 0, y: 0, w: i.w, h: i.h } };
}

// Rivals alternate left and right, in the same grid on both sides, so the two halves mirror each other.
function splitSides(left: Rect, right: Rect, n: number, cols: number): BoardBox[] {
  const nl = Math.ceil(n / 2);
  const nr = n - nl;
  const room = Math.min(left.w, right.w);
  let cell = Math.min(fitMinis(left, nl, cols).cell, nr > 0 ? fitMinis(right, nr, cols).cell : 99);
  let per = 1;
  let rows = nl;
  for (; cell >= 2; cell--) {
    per = Math.max(1, Math.floor((room + GAP) / (cell * cols + GAP)));
    rows = Math.ceil(nl / per);
    if (rows * (cell * VISIBLE + LABEL) + (rows - 1) * GAP <= left.h) break;
  }
  if (cell < 2) return [];
  const L = placeGrid(left, nl, cols, cell, per, rows);
  const R = placeGrid(right, nr, cols, cell, per, Math.ceil(nr / per));
  const out: BoardBox[] = [];
  for (let k = 0; k < n; k++) out.push(k % 2 === 0 ? L[Math.floor(k / 2)] : R[Math.floor(k / 2)]);
  return out;
}

// Rows of `per` boards from the top of a block that is centred in the area, so a side with fewer boards sits in the middle; a short last row is centred.
function placeGrid(area: Rect, n: number, cols: number, cell: number, per: number, rows: number): BoardBox[] {
  const bw = cell * cols;
  const bh = cell * VISIBLE;
  const top = area.y + Math.max(0, (area.h - rows * (bh + LABEL) - (rows - 1) * GAP) / 2);
  const out: BoardBox[] = [];
  for (let k = 0; k < n; k++) {
    const r = Math.floor(k / per);
    const inRow = Math.min(per, n - r * per);
    const left = area.x + (area.w - (inRow * bw + (inRow - 1) * GAP)) / 2;
    out.push({ x: left + (k % per) * (bw + GAP), y: top + r * (bh + LABEL + GAP) + LABEL, w: bw, h: bh, cell });
  }
  return out;
}

function tall(i: LayoutIn): Layout {
  const padH = i.touch ? PAD_TALL : 0;
  const minisH = i.opponents > 0 ? Math.round(Math.max(90, Math.min(190, i.h * 0.2))) : 0;
  const byW = (i.w - 2 * PAD - GAP) / (i.cols + 2 * SLIM_PANEL + METER);
  const byH = (i.h - padH - minisH - TOP_TALL - PAD - GAP) / VISIBLE;
  const c = Math.floor(Math.max(6, Math.min(byW, byH)));
  const cw = clusterWidth(c, i.cols, true);
  const x = Math.round((i.w - cw) / 2);
  const y = TOP_TALL;
  const me = cluster(x, y, c, i.cols, true);
  const free = i.h - padH - (y + VISIBLE * c) - 2 * GAP;
  const area: Rect = { x: PAD, y: y + VISIBLE * c + GAP, w: i.w - 2 * PAD, h: Math.max(0, free) };
  const fit = fitMinis(area, i.opponents, Math.min(9, i.cols));
  return { shape: 'tall', pad: padH > 0 ? 'bottom' : 'none', ...me, minis: fit.boxes, padRect: { x: 0, y: i.h - padH, w: i.w, h: padH } };
}

function side(i: LayoutIn): Layout {
  const rail = i.touch ? RAIL : 0;
  const minisW = i.opponents > 0 ? Math.min(i.w * 0.3, 260) : 0;
  const byH = (i.h - TOP - PAD) / VISIBLE;
  const byW = (i.w - 2 * rail - minisW - 2 * PAD) / (i.cols + 2 * PANEL + METER);
  const c = Math.floor(Math.max(6, Math.min(byH, byW)));
  const cw = clusterWidth(c, i.cols);
  const x = rail + Math.round((i.w - 2 * rail - minisW - cw) / 2) + PAD;
  const y = TOP + Math.round((i.h - TOP - PAD - VISIBLE * c) / 2);
  const me = cluster(x, y, c, i.cols);
  const left = x + cw + GAP;
  const lowerEdge = i.touch ? i.w - rail - GAP : i.w - PAD;
  const minis = flowMinis({ x: left, y: TOP, w: i.w - PAD - left, h: i.h - TOP - PAD }, { padTop: i.h - SIDE_PAD, lowRight: lowerEdge }, i.opponents, Math.min(9, i.cols));
  return { shape: 'side', pad: i.touch ? 'sides' : 'none', ...me, minis, padRect: { x: 0, y: 0, w: i.w, h: i.h } };
}

const SIDE_PAD = 164;

interface Notch { padTop: number; lowRight: number }

// Fills rows from the top as large as they go; rows that reach down beside the buttons use the narrower width.
function flowMinis(area: Rect, notch: Notch, n: number, cols: number): BoardBox[] {
  if (n <= 0 || area.w < 20 || area.h < 20) return [];
  for (let cell = Math.floor(area.w / cols); cell >= 2; cell--) {
    const rows = flowRows(area, notch, n, cols, cell);
    if (rows) return rows;
  }
  return [];
}

function flowRows(area: Rect, notch: Notch, n: number, cols: number, cell: number): BoardBox[] | null {
  const bw = cell * cols;
  const bh = cell * VISIBLE;
  const out: BoardBox[] = [];
  let y = area.y;
  while (out.length < n) {
    const right = y + LABEL + bh > notch.padTop ? notch.lowRight : area.x + area.w;
    const room = right - area.x;
    const per = Math.floor((room + GAP) / (bw + GAP));
    if (per < 1 || y + LABEL + bh > area.y + area.h) return null;
    const inRow = Math.min(per, n - out.length);
    const left = area.x + (room - (inRow * bw + (inRow - 1) * GAP)) / 2;
    for (let k = 0; k < inRow; k++) out.push({ x: left + k * (bw + GAP), y: y + LABEL, w: bw, h: bh, cell });
    y += LABEL + bh + GAP;
  }
  return out;
}
