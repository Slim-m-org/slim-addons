import type { Board } from '../board.ts';
import { BRUSH_WIDTHS, DEFAULT_WIDTH, PALETTE } from '../consts.ts';
import { css } from '../render.ts';
import { hslToRgb, rgbToHsl } from '../util.ts';
import type { Tool } from './canvasview.ts';
import { ICONS } from './dom.ts';
import { h, setText, svg, toggle } from '../../../../../web-shared/src/dom.ts';

export interface Brush { tool: Tool; color: number; width: number; solid: boolean; custom: number }

export const newBrush = (): Brush => ({ tool: 'pen', color: PALETTE[0], width: DEFAULT_WIDTH, solid: false, custom: 0xff7a1a });

interface ToolDef { id: Tool; icon: string; label: string; key: string }

const TOOLS: ToolDef[] = [
  { id: 'pen', icon: ICONS.pencil, label: 'Pen', key: 'B' },
  { id: 'eraser', icon: ICONS.eraser, label: 'Eraser, rubs out pen lines, removes shapes whole, and gives the ink back', key: 'E' },
  { id: 'line', icon: ICONS.line, label: 'Line', key: 'L' },
  { id: 'rect', icon: ICONS.square, label: 'Rectangle', key: 'R' },
  { id: 'ellipse', icon: ICONS.circle, label: 'Ellipse', key: 'O' },
  { id: 'fill', icon: ICONS.bucket, label: 'Fill an enclosed area', key: 'F' },
];

export interface ToolbarActions { undo(): void; redo(): void; clear(): void; changed(): void }

const CONFIRM_MS = 3000;

// Everything the drawer touches: tools, colours with one of their own, sizes, undo and redo, clear, and the ink.
export class Toolbar {
  readonly el = h('div', { class: 'ui-panel toolbar' });
  private readonly toolBtns = new Map<Tool, HTMLButtonElement>();
  private readonly sizeBtns: HTMLButtonElement[] = [];
  private readonly swatches: HTMLButtonElement[] = [];
  private readonly customBtn: HTMLButtonElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private readonly clearBtn: HTMLButtonElement;
  private readonly solidBtn: HTMLButtonElement;
  private readonly inkFill = h('i');
  private readonly inkBar = h('div', { class: 'ui-bar' }, this.inkFill);
  private readonly inkLabel = h('span');
  private readonly inkBox = h('div', { class: 'ink' }, h('div', { class: 'lab' }, this.inkLabel), this.inkBar);
  private readonly chip = h('i', { class: 'chip' });
  private readonly picker = h('div', { class: 'picker' });
  private clearTimer: ReturnType<typeof setTimeout> | null = null;
  private confirming = false;

  constructor(readonly brush: Brush, private readonly a: ToolbarActions) {
    const tools = h('div', { class: 'tools' });
    for (const t of TOOLS) {
      const b = h('button', { class: 'ui-btn ui-btn--icon tl', title: `${t.label} (${t.key})`, attrs: { 'aria-label': t.label }, on: { click: () => this.setTool(t.id) } }, svg(t.icon));
      this.toolBtns.set(t.id, b);
      tools.append(b);
    }
    this.undoBtn = this.action(ICONS.undo, 'Undo (Ctrl+Z)', () => a.undo());
    this.redoBtn = this.action(ICONS.redo, 'Redo (Ctrl+Shift+Z)', () => a.redo());
    this.clearBtn = this.action(ICONS.trash, 'Clear the sheet', () => this.askClear());
    const acts = h('div', { class: 'acts' }, this.undoBtn, this.redoBtn, this.clearBtn);
    globalThis.addEventListener('resize', () => this.placePicker());
    this.customBtn = h('button', { class: 'sw custom', title: 'Mix your own colour', attrs: { 'aria-label': 'Your own colour' }, on: { click: () => this.openPicker() } }, svg(ICONS.plus), this.chip);
    const grid = h('div', { class: 'swatches' });
    PALETTE.forEach((c, i) => {
      const b = h('button', { class: 'sw', title: `Colour ${i + 1}`, attrs: { 'aria-label': `Colour ${i + 1}` }, style: { background: css(c) }, on: { click: () => this.setColor(c) } });
      this.swatches.push(b);
      grid.append(b);
    });
    grid.append(this.customBtn);
    const sizes = h('div', { class: 'brushes' });
    BRUSH_WIDTHS.forEach((w, i) => {
      const dot = h('i', { style: { width: `${4 + i * 4}px`, height: `${4 + i * 4}px` } });
      const b = h('button', { class: 'br', title: `Size ${i + 1}`, attrs: { 'aria-label': `Brush size ${i + 1}` }, on: { click: () => this.setWidth(i) } }, dot);
      this.sizeBtns.push(b);
      sizes.append(b);
    });
    this.solidBtn = h('button', { class: 'ui-btn ui-btn--icon tl solid', title: 'Solid shapes (S)', attrs: { 'aria-label': 'Solid shapes' }, on: { click: () => this.toggleSolid() } });
    this.buildPicker();
    this.el.append(h('div', { class: 'row1' }, tools, this.solidBtn), grid, h('div', { class: 'row3' }, sizes, acts, this.inkBox), this.picker);
    this.refresh();
  }

  private action(icon: string, label: string, run: () => void): HTMLButtonElement {
    return h('button', { class: 'ui-btn ui-btn--icon tl', title: label, attrs: { 'aria-label': label }, on: { click: run } }, svg(icon));
  }

  setTool(t: Tool): void {
    this.brush.tool = t;
    this.refresh();
    this.a.changed();
  }

  setColor(rgb: number): void {
    this.brush.color = rgb;
    if (this.brush.tool === 'eraser') this.brush.tool = 'pen';
    this.refresh();
    this.a.changed();
  }

  setWidth(i: number): void {
    this.brush.width = i;
    this.refresh();
    this.a.changed();
  }

  stepWidth(by: number): void {
    this.setWidth(Math.max(0, Math.min(BRUSH_WIDTHS.length - 1, this.brush.width + by)));
  }

  pickSwatch(i: number): void {
    if (PALETTE[i] !== undefined) this.setColor(PALETTE[i]);
  }

  toggleSolid(): void {
    this.brush.solid = !this.brush.solid;
    this.refresh();
    this.a.changed();
  }

  private askClear(): void {
    if (!this.confirming) {
      this.confirming = true;
      this.refresh();
      this.clearTimer = setTimeout(() => this.stopConfirm(), CONFIRM_MS);
      return;
    }
    this.stopConfirm();
    this.a.clear();
  }

  private stopConfirm(): void {
    if (this.clearTimer) clearTimeout(this.clearTimer);
    this.clearTimer = null;
    this.confirming = false;
    this.refresh();
  }

  private buildPicker(): void {
    const [hue, sat, light] = rgbToHsl(this.brush.custom);
    const state = { hue, sat, light };
    const slider = (label: string, key: 'hue' | 'sat' | 'light', max: number): HTMLElement => {
      const input = h('input', { attrs: { type: 'range', min: '0', max: String(max), step: '1', 'aria-label': label } });
      input.value = String(state[key]);
      input.addEventListener('input', () => {
        state[key] = Number(input.value);
        this.brush.custom = hslToRgb(state.hue, state.sat, state.light);
        this.brush.color = this.brush.custom;
        if (this.brush.tool === 'eraser') this.brush.tool = 'pen';
        this.refresh();
        this.a.changed();
      });
      return h('label', { class: 'pk' }, h('span', { text: label }), input);
    };
    this.picker.append(slider('Hue', 'hue', 359), slider('Strength', 'sat', 100), slider('Lightness', 'light', 100),
      h('button', { class: 'ui-btn ui-btn--sm', text: 'Done', on: { click: () => this.picker.classList.remove('on') } }));
  }

  // Fixed to the screen and kept inside it, above the colour button when there is room and below it when not.
  private placePicker(): void {
    if (!this.picker.classList.contains('on')) return;
    const vv = globalThis.visualViewport;
    const vw = Math.min(globalThis.innerWidth, vv?.width ?? Infinity);
    const vh = Math.min(globalThis.innerHeight, vv?.height ?? Infinity);
    const m = 8;
    const width = Math.min(360, vw - 2 * m);
    const p = this.picker.style;
    p.width = `${width}px`;
    p.maxHeight = `${vh - 2 * m}px`;
    const b = this.customBtn.getBoundingClientRect();
    const own = this.picker.offsetHeight;
    p.left = `${Math.max(m, Math.min(b.left + b.width / 2 - width / 2, vw - width - m))}px`;
    const above = b.top - own - m;
    const top = above >= m ? above : Math.min(b.bottom + m, vh - own - m);
    p.top = `${Math.max(m, top)}px`;
  }

  private openPicker(): void {
    this.brush.color = this.brush.custom;
    if (this.brush.tool === 'eraser') this.brush.tool = 'pen';
    this.picker.classList.toggle('on');
    this.placePicker();
    this.refresh();
    this.a.changed();
  }

  // Redraws what is selected, and what can be undone, after any change.
  refresh(board?: Board, drawing = true): void {
    toggle(this.el, 'idle', !drawing);
    for (const [id, b] of this.toolBtns) toggle(b, 'on', this.brush.tool === id);
    this.sizeBtns.forEach((b, i) => toggle(b, 'on', this.brush.width === i));
    this.swatches.forEach((b, i) => toggle(b, 'on', PALETTE[i] === this.brush.color));
    const own = !PALETTE.some((c) => c === this.brush.color);
    this.chip.style.background = css(this.brush.custom);
    toggle(this.customBtn, 'on', own);
    this.solidBtn.replaceChildren(svg(this.brush.solid ? ICONS.solid : ICONS.outline));
    toggle(this.solidBtn, 'on', this.brush.solid);
    const shape = this.brush.tool === 'rect' || this.brush.tool === 'ellipse';
    this.solidBtn.disabled = !shape;
    this.clearBtn.replaceChildren(this.confirming ? h('b', { text: 'Clear?' }) : svg(ICONS.trash));
    toggle(this.clearBtn, 'danger', this.confirming);
    if (!drawing) this.picker.classList.remove('on');
    if (!board) return;
    this.undoBtn.disabled = !board.canUndo;
    this.redoBtn.disabled = !board.canRedo;
    this.clearBtn.disabled = board.items.length === 0;
    const unlimited = !Number.isFinite(board.limit);
    this.inkBox.style.display = unlimited ? 'none' : '';
    this.inkFill.style.width = `${Math.round(board.inkFraction * 100)}%`;
    toggle(this.inkBar, 'low', board.inkFraction < 0.2);
    toggle(this.inkLabel, 'dry', board.inkLeft <= 0);
    setText(this.inkLabel, board.inkLeft <= 0 ? 'Out of ink - erase or undo to get some back' : `Ink ${Math.round(board.inkFraction * 100)}%`);
  }
}
