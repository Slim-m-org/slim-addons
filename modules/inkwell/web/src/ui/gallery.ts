import type { Item } from '../board.ts';
import { CANVAS_H, CANVAS_W } from '../consts.ts';
import { canOfferSave, savePicture, type SaveState } from '../bridge.ts';
import { pictureCanvas, type Renderer } from '../render.ts';
import { ICONS } from './dom.ts';
import { h, setText, svg } from '../../../../../web-shared/src/dom.ts';

export interface Shot { turn: number; word: string; by: string; items: Item[]; fills?: Renderer; thumb?: string; full?: string }

const INK = '#1b1d2e';
const BAND = 64;

export const thumbOf = (s: Shot): string => (s.thumb ??= pictureCanvas(s.items, 320, undefined, s.fills).toDataURL('image/png'));

function caption(ctx: CanvasRenderingContext2D, s: Shot, x: number, y: number, w: number, size: number): void {
  ctx.fillStyle = INK;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.fillText(s.word, x + size * 0.6, y + (BAND * size) / 52);
  ctx.textAlign = 'right';
  ctx.font = `${Math.round(size * 0.8)}px system-ui, sans-serif`;
  ctx.fillText(s.by, x + w - size * 0.6, y + (BAND * size) / 52);
}

// One drawing on its own sheet with its word and artist underneath.
export function singleCanvas(s: Shot): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = CANVAS_W;
  c.height = CANVAS_H + BAND;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(pictureCanvas(s.items, CANVAS_W, CANVAS_H, s.fills), 0, 0);
  caption(ctx, s, 0, CANVAS_H, CANVAS_W, 26);
  return c;
}

export const singleUrl = (s: Shot): string => (s.full ??= singleCanvas(s).toDataURL('image/png'));

const COLLAGE_W = 1200;
const COLLAGE_GAP = 12;
const COLLAGE_BAND = 78;

// Few drawings get big tiles; many get four to a row, so a word is still readable on a phone that scrolls the sheet.
export const collageCols = (n: number): number => (n <= 2 ? Math.max(1, n) : n <= 4 ? 2 : n <= 9 ? 3 : 4);

function fitted(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight: string): string {
  let px = size;
  ctx.font = `${weight} ${px}px system-ui, sans-serif`;
  while (px > size * 0.7 && ctx.measureText(text).width > maxW) {
    px -= 1;
    ctx.font = `${weight} ${px}px system-ui, sans-serif`;
  }
  let out = text;
  while (out.length > 1 && ctx.measureText(out).width > maxW) out = `${out.slice(0, -2)}...`;
  return out;
}

// Every drawing of the game on one sheet, in the order they were drawn, each with its word over the artist's name.
export function collageCanvas(shots: readonly Shot[]): HTMLCanvasElement {
  const n = shots.length;
  const cols = collageCols(n);
  const tileW = Math.floor((COLLAGE_W - (cols + 1) * COLLAGE_GAP) / cols);
  const tileH = Math.round((tileW * CANVAS_H) / CANVAS_W);
  const rows = Math.ceil(n / cols);
  const c = document.createElement('canvas');
  c.width = cols * tileW + (cols + 1) * COLLAGE_GAP;
  c.height = rows * (tileH + COLLAGE_BAND + COLLAGE_GAP) + COLLAGE_GAP;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  shots.forEach((s, i) => {
    const x = COLLAGE_GAP + (i % cols) * (tileW + COLLAGE_GAP);
    const y = COLLAGE_GAP + Math.floor(i / cols) * (tileH + COLLAGE_BAND + COLLAGE_GAP);
    ctx.drawImage(pictureCanvas(s.items, tileW, tileH, s.fills), x, y);
    ctx.strokeStyle = '#d4d6de';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, tileW - 1, tileH + COLLAGE_BAND - 1);
    ctx.fillStyle = INK;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const room = tileW - 24;
    ctx.fillText(fitted(ctx, s.word, room, 32, '600'), x + 12, y + tileH + 24);
    ctx.fillText(fitted(ctx, s.by, room, 24, '400'), x + 12, y + tileH + 56);
  });
  return c;
}

const SAVE_TEXT: Record<SaveState, string> = {
  asking: 'The app is asking where to save it.',
  saved: 'Saved.',
  cancelled: 'Not saved.',
  unavailable: 'The app could not save it.',
  old: 'No answer. The app may need an update; you can still press and hold the picture.',
};

const saveHint = (): string => (matchMedia('(pointer: coarse)').matches ? 'Press and hold the picture to save it.' : 'Right-click the picture to save or copy it.');

// A big view of one picture, because saving works on the image itself: this page may not start downloads.
export class Lightbox {
  readonly el = h('div', { class: 'ui-overlay lightbox' });
  private readonly img = h('img', { attrs: { alt: '' } });
  private readonly title = h('div', { class: 'lbtitle' });
  private readonly hint = h('div', { class: 'ui-muted' });
  private readonly save = h('button', { class: 'ui-btn ui-btn--primary', text: 'Save picture' });
  private url = '';
  private fileName = 'inkwell';
  private readonly prev = h('button', { class: 'ui-btn', text: 'Previous' });
  private readonly next = h('button', { class: 'ui-btn', text: 'Next' });
  private shots: readonly Shot[] = [];
  private at = 0;

  constructor() {
    const close = h('button', { class: 'ui-btn ui-btn--icon', title: 'Close', attrs: { 'aria-label': 'Close' }, on: { click: () => this.close() } }, svg(ICONS.close));
    this.prev.addEventListener('click', () => this.show(this.at - 1));
    this.next.addEventListener('click', () => this.show(this.at + 1));
    this.save.style.display = canOfferSave() ? '' : 'none';
    this.save.addEventListener('click', () => this.offer());
    this.el.append(h('div', { class: 'lbbox' }, h('div', { class: 'lbhead' }, this.title, close), h('div', { class: 'lbscroll' }, this.img), this.hint, h('div', { class: 'lbnav' }, this.prev, this.save, this.next)));
    this.el.addEventListener('pointerdown', (e) => e.target === this.el && this.close());
  }

  get isOpen(): boolean {
    return this.el.classList.contains('on');
  }

  close(): void {
    this.el.classList.remove('on');
    this.img.removeAttribute('src');
  }

  openShot(shots: readonly Shot[], at: number): void {
    this.shots = shots;
    this.show(at);
  }

  openCollage(shots: readonly Shot[]): void {
    this.shots = [];
    this.set(collageCanvas(shots).toDataURL('image/png'), 'Collage of every drawing', 'Collage');
    this.img.classList.add('collage');
    this.prev.style.display = this.next.style.display = 'none';
  }

  private show(i: number): void {
    const s = this.shots[i];
    if (!s) return;
    this.at = i;
    this.img.classList.remove('collage');
    this.set(singleUrl(s), `${s.word}, drawn by ${s.by}`, `${s.word} - ${s.by}`);
    this.prev.style.display = this.next.style.display = this.shots.length > 1 ? '' : 'none';
    this.prev.disabled = i === 0;
    this.next.disabled = i === this.shots.length - 1;
  }

  private offer(): void {
    setText(this.hint, 'Waiting for the app...');
    savePicture(this.fileName, this.url, (r: SaveState) => setText(this.hint, SAVE_TEXT[r] ?? saveHint()));
  }

  private set(url: string, alt: string, title: string): void {
    this.url = url;
    this.fileName = title.replaceAll(/[^\p{L}\p{N}]+/gu, '-').replaceAll(/^-|-$/g, '').toLowerCase() || 'inkwell';
    this.img.src = url;
    this.img.parentElement?.scrollTo(0, 0);
    this.img.alt = alt;
    setText(this.title, title);
    setText(this.hint, saveHint());
    this.el.classList.add('on');
  }
}
