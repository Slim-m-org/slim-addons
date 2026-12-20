// Where everything sits on the screen: the camera, the side columns or header bands, and the touch buttons.
import { arcSpots, mainSpot, padScale, STICK_R, type Spot } from '../../../../web-shared/src/padlayout.ts';

export interface Rect { x: number; y: number; w: number; h: number }

export interface LayoutIn {
  w: number;
  h: number;
  touch: boolean;
  half: [number, number];
  reserve: { left: number; right: number; bottom: number };
  hud: boolean;
  rows: number;
}

export interface Layout {
  w: number;
  h: number;
  wide: boolean;
  rot: boolean;
  cam: { cx: number; cy: number; s: number };
  area: Rect;
  score: Rect;
  rowH: number;
  info: Rect;
  band: Rect;
  bars: Rect;
  barsRow: boolean;
  chips: Rect;
  buttons: Rect[];
  topbar: Rect;
  status: Rect | null;
}

// Two small buttons leave room for a thumb on each.
export const PAD_BUTTON = 64;
export const TOPBAR = { btn: 36, gap: 8, count: 4 };
const TOPBAR_W = TOPBAR.btn * TOPBAR.count + TOPBAR.gap * (TOPBAR.count - 1);
export const TOPBAR_TOP_PORTRAIT = 54;
const NONE: Rect = { x: 0, y: 0, w: 0, h: 0 };
const CHIPS_H = 58;
const BARS_STACK_H = 64;
const BARS_ROW_H = 36;

// The topbar CSS switches with the same widths, so these tests and the page agree.
export function topbarRect(w: number, h: number, touch = false): Rect {
  if (touch && w >= h * 1.2) return { x: w - 12 - TOPBAR_W, y: 8, w: TOPBAR_W, h: TOPBAR.btn };
  const shortWide = w >= 600 && h <= 560;
  if (w <= 900 && !shortWide) return { x: w - 8 - TOPBAR_W, y: TOPBAR_TOP_PORTRAIT, w: TOPBAR_W, h: TOPBAR.btn };
  return { x: w - 12 - TOPBAR_W, y: h - 12 - TOPBAR.btn, w: TOPBAR_W, h: TOPBAR.btn };
}

// Item, hop and dash, where the shared pad draws them.
export function touchButtons(w: number, h: number): Rect[] {
  const k = padScale(w, h);
  const at = (p: Spot): Rect => ({ x: w - (p.right + p.size / 2) * k, y: h - (p.bottom + p.size / 2) * k, w: p.size * k, h: p.size * k });
  const [hop, use] = arcSpots(0, 2, PAD_BUTTON);
  return [at(use), at(hop), at(mainSpot())];
}

// The right edge of the stick while it waits for a thumb.
const stickEdge = (w: number, h: number): number => (92 + STICK_R) * padScale(w, h);

export function overlaps(a: Rect, b: Rect, gap = 0): boolean {
  return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
}

const bottomOf = (r: Rect): number => r.y + r.h;

function fitScale(area: Rect, hx: number, hy: number): number {
  return Math.min((area.w * 0.985) / (2 * hx), (area.h * 0.985) / (2 * hy));
}

// How much of the limiting side of the screen the arena covers.
export function fillOf(l: Layout, half: [number, number]): number {
  const [hx, hy] = l.rot ? [half[1], half[0]] : half;
  return Math.max((2 * hx * l.cam.s) / l.w, (2 * hy * l.cam.s) / l.h);
}

function pickCamera(l: Layout, half: [number, number]): void {
  const plain = fitScale(l.area, half[0], half[1]);
  const upright = fitScale(l.area, half[1], half[0]);
  const wideArena = half[0] > half[1] * 1.2;
  const su = Math.max((2 * half[1] * upright) / l.w, (2 * half[0] * upright) / l.h);
  l.rot = !l.wide && wideArena && upright > plain * 1.2 && su >= 0.85;
  l.cam = { cx: l.area.x + l.area.w / 2, cy: l.area.y + l.area.h / 2, s: l.rot ? upright : plain };
}

function wideColumns(l: Layout, i: LayoutIn): void {
  const { w, h } = i;
  const side = Math.min(200, Math.max(w > 900 ? 190 : w < 700 ? 112 : 128, Math.round(w * 0.17)));
  const rightW = Math.max(side, 184, ...l.buttons.map((b) => Math.ceil(w - b.x) + 4));
  const padTop = Math.min(h, ...l.buttons.map((b) => b.y));
  const stackH = i.touch ? stickEdge(w, h) : BARS_STACK_H + CHIPS_H + 12;
  l.status = w > 900 ? { x: 12, y: h - 12 - 30, w: 170, h: 30 } : null;
  const statusH = l.status ? 36 : 0;
  l.rowH = Math.max(22, Math.min(30, Math.floor((h - 16 - (i.touch ? 0 : 44) - stackH - statusH - 8) / Math.max(1, i.rows))));
  l.score = { x: 8, y: 8, w: side - 12, h: l.rowH * i.rows };
  l.bars = { x: 8, y: h - 8 - statusH - BARS_STACK_H, w: side - 12, h: BARS_STACK_H };
  l.barsRow = false;
  l.chips = { x: 8, y: l.bars.y - 6 - CHIPS_H, w: side - 12, h: CHIPS_H };
  if (i.touch) {
    l.bars = NONE;
    l.chips = { x: w - rightW + 4, y: padTop - 6 - CHIPS_H, w: rightW - 12, h: CHIPS_H };
  }
  const infoRoom = (i.touch ? h - stackH : l.chips.y) - 4 - (bottomOf(l.score) + 6);
  l.info = { x: 8, y: bottomOf(l.score) + 6, w: side - 12, h: Math.max(0, Math.min(44, infoRoom)) };
  const bandTop = i.touch ? bottomOf(l.topbar) + 6 : 8;
  const limit = (i.touch ? l.chips.y : l.topbar.y) - 8;
  l.band = { x: w - rightW + 4, y: bandTop, w: rightW - 12, h: Math.max(0, limit - bandTop) };
  const left = i.hud ? side : 0;
  const right = i.hud ? rightW : 0;
  const x0 = left + i.reserve.left;
  l.area = { x: x0, y: 8, w: w - right - i.reserve.right - x0, h: h - 16 - i.reserve.bottom };
}

function portraitBands(l: Layout, i: LayoutIn): void {
  const { w, h } = i;
  l.score = { x: 6, y: 8, w: w - 12, h: 42 };
  l.rowH = 42;
  l.info = { x: 8, y: 56, w: l.topbar.x - 16, h: 34 };
  l.band = { x: 8, y: 94, w: w - 16, h: 42 };
  const room = Math.min(300, w - 16);
  l.barsRow = true;
  const bx = (w - room) / 2;
  l.bars = { x: bx, y: h - 14 - BARS_ROW_H, w: room, h: BARS_ROW_H };
  l.chips = { x: bx, y: l.bars.y - 6 - CHIPS_H, w: room, h: CHIPS_H };
  if (i.touch) {
    const x = stickEdge(w, h) + 6;
    l.bars = NONE;
    l.chips = { x, y: h - 10 - CHIPS_H, w: l.buttons[1].x - 6 - x, h: CHIPS_H };
  }
  l.status = null;
  const bottom = i.hud ? (i.touch ? Math.min(l.buttons[0].y, h - stickEdge(w, h)) : l.chips.y) - 4 : h - 8;
  const top = i.hud ? bottomOf(l.band) + 4 : bottomOf(l.topbar) + 6;
  l.area = { x: i.reserve.left, y: top, w: w - i.reserve.left - i.reserve.right, h: bottom - top - i.reserve.bottom };
}

export function computeLayout(i: LayoutIn): Layout {
  const { w, h } = i;
  const wide = w >= h * 1.2;
  const l: Layout = { w, h, wide, rot: false, cam: { cx: w / 2, cy: h / 2, s: 10 }, area: NONE, score: NONE, rowH: 30, info: NONE, band: NONE, bars: NONE, barsRow: false, chips: NONE, buttons: i.touch ? touchButtons(w, h) : [], topbar: topbarRect(w, h, i.touch), status: null };
  if (wide) wideColumns(l, i);
  else portraitBands(l, i);
  if (!i.touch) l.buttons = [];
  pickCamera(l, i.half);
  return l;
}

interface Tag { x: number; y: number; w: number; h: number; keep: boolean }

// Nudges name tags apart so two boats that touch still read as two names.
export function declutter(tags: Tag[], step: number): void {
  const placed: Tag[] = [];
  const order = [...tags].sort((a, b) => Number(b.keep) - Number(a.keep) || a.y - b.y);
  for (const t of order) {
    let tries = 0;
    while (placed.some((p) => overlaps(p, t)) && tries < 6) {
      t.y += step;
      tries++;
    }
    placed.push(t);
  }
}
