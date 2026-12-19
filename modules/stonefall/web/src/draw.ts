import type { BoardBox } from './layout.ts';
import { RUBBLE_COLOR, RUBBLE_KIND, SHAPES, cellsOf, usePalette } from './pieces.ts';

export interface Theme {
  page: string;
  board: string;
  line: string;
  frame: string;
  text: string;
  dim: string;
  accent: string;
  danger: string;
  hud: string;
  light: boolean;
  font: string;
}

export function readTheme(): Theme {
  const light = document.documentElement.classList.contains('light');
  usePalette(light);
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  return {
    page: v('--surface-sunken', '#0f1113'),
    board: v('--surface', '#17191c'),
    line: v('--border', '#2e333a'),
    frame: v('--border-strong', '#6c757e'),
    text: v('--text', '#ecedef'),
    dim: v('--text-2', '#a7aeb6'),
    accent: v('--accent', '#58b4d8'),
    danger: v('--danger-border', '#c0524a'),
    hud: v('--hud', 'rgba(23,25,28,.86)'),
    light,
    font: v('--font', 'system-ui, sans-serif'),
  };
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// One tile: a rounded body, a lighter inset facet in the upper left and a darker lower edge.
export function drawCell(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, kind: number, alpha = 1): void {
  const gravel = kind === RUBBLE_KIND - 1 || kind === RUBBLE_KIND;
  const shape = gravel ? null : SHAPES[kind];
  const color = shape ? shape.color : RUBBLE_COLOR;
  ctx.globalAlpha = alpha;
  if (s < 7) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, s, s);
    ctx.globalAlpha = 1;
    return;
  }
  const g = Math.max(1, s * 0.05);
  ctx.fillStyle = color;
  roundRect(ctx, x + g, y + g, s - 2 * g, s - 2 * g, s * 0.2);
  ctx.fill();
  if (gravel) {
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    for (const [px, py, pr] of [[0.3, 0.34, 0.1], [0.64, 0.5, 0.13], [0.38, 0.7, 0.08]]) {
      ctx.beginPath();
      ctx.arc(x + s * px, y + s * py, s * pr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (shape) {
    ctx.fillStyle = shape.light;
    ctx.globalAlpha = alpha * 0.55;
    roundRect(ctx, x + s * 0.2, y + s * 0.2, s * 0.34, s * 0.34, s * 0.08);
    ctx.fill();
    ctx.globalAlpha = alpha;
  }
  if (shape && s >= 14) drawMark(ctx, kind, x + s / 2, y + s / 2, s * 0.13, shape.color);
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.fillRect(x + s * 0.18, y + s - g - Math.max(1, s * 0.09), s * 0.64, Math.max(1, s * 0.09));
  ctx.globalAlpha = 1;
}

// A small mark per shape, so colour is never the only way to tell them apart.
export function drawMark(ctx: CanvasRenderingContext2D, kind: number, cx: number, cy: number, r: number, body: string): void {
  ctx.fillStyle = markInk(body);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = Math.max(1, r * 0.5);
  ctx.beginPath();
  const m = kind % 9;
  if (m === 0) ctx.rect(cx - r * 1.4, cy - r * 0.3, r * 2.8, r * 0.6);
  else if (m === 1) ctx.arc(cx, cy, r * 0.7, 0, Math.PI * 2);
  else if (m === 2) {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
  } else if (m === 3) ctx.rect(cx - r * 0.3, cy - r, r * 0.6, r * 2);
  else if (m === 4) {
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.stroke();
    ctx.beginPath();
  } else if (m === 5) {
    ctx.moveTo(cx - r, cy + r);
    ctx.lineTo(cx + r, cy - r);
    ctx.stroke();
    ctx.beginPath();
  } else if (m === 6) {
    ctx.moveTo(cx - r, cy + r * 0.7);
    ctx.lineTo(cx, cy - r * 0.7);
    ctx.lineTo(cx + r, cy + r * 0.7);
    ctx.stroke();
    ctx.beginPath();
  } else if (m === 7) {
    ctx.moveTo(cx - r, cy - r * 0.6);
    ctx.lineTo(cx + r, cy - r * 0.6);
    ctx.moveTo(cx - r, cy + r * 0.6);
    ctx.lineTo(cx + r, cy + r * 0.6);
    ctx.stroke();
    ctx.beginPath();
  } else {
    ctx.arc(cx - r * 0.7, cy, r * 0.45, 0, Math.PI * 2);
    ctx.moveTo(cx + r * 1.15, cy);
    ctx.arc(cx + r * 0.7, cy, r * 0.45, 0, Math.PI * 2);
  }
  ctx.fill();
}

// Dark ink on a light tile, light ink on a dark one.
export function markInk(body: string): string {
  const n = Number.parseInt(body.slice(1), 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 140 ? 'rgba(0,0,0,.5)' : 'rgba(255,255,255,.62)';
}

export function drawKind(ctx: CanvasRenderingContext2D, kind: number, rot: number, x: number, y: number, s: number, alpha = 1): void {
  for (const [cx, cy] of cellsOf(kind, rot)) drawCell(ctx, x + cx * s, y + cy * s, s, kind, alpha);
}

// A piece centred in a box, for hold and the queue.
export function drawCentred(ctx: CanvasRenderingContext2D, kind: number, cx: number, cy: number, s: number, alpha = 1): void {
  const cells = cellsOf(kind, 0);
  const xs = cells.map((c) => c[0]);
  const ys = cells.map((c) => c[1]);
  const w = Math.max(...xs) - Math.min(...xs) + 1;
  const h = Math.max(...ys) - Math.min(...ys) + 1;
  const ox = cx - (w * s) / 2 - Math.min(...xs) * s;
  const oy = cy - (h * s) / 2 - Math.min(...ys) * s;
  for (const [px, py] of cells) drawCell(ctx, ox + px * s, oy + py * s, s, kind, alpha);
}

export function ghostCells(ctx: CanvasRenderingContext2D, kind: number, rot: number, x: number, y: number, s: number): void {
  ctx.strokeStyle = SHAPES[kind].color;
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.globalAlpha = 0.7;
  for (const [cx, cy] of cellsOf(kind, rot)) {
    roundRect(ctx, x + cx * s + s * 0.12, y + cy * s + s * 0.12, s * 0.76, s * 0.76, s * 0.18);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// The well: a plain field with faint cell lines, a frame with corner rivets, and a red edge when the stack gets high.
export function drawWell(ctx: CanvasRenderingContext2D, b: BoardBox, th: Theme, danger: number, dead: boolean): void {
  ctx.fillStyle = th.board;
  roundRect(ctx, b.x - 3, b.y - 3, b.w + 6, b.h + 6, 6);
  ctx.fill();
  if (b.cell >= 9) {
    ctx.strokeStyle = th.line;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < b.w / b.cell; x++) {
      ctx.moveTo(b.x + x * b.cell + 0.5, b.y);
      ctx.lineTo(b.x + x * b.cell + 0.5, b.y + b.h);
    }
    for (let y = 1; y < b.h / b.cell; y++) {
      ctx.moveTo(b.x, b.y + y * b.cell + 0.5);
      ctx.lineTo(b.x + b.w, b.y + y * b.cell + 0.5);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (danger > 0) {
    ctx.fillStyle = th.danger;
    ctx.globalAlpha = 0.07 * danger;
    ctx.fillRect(b.x, b.y, b.w, b.cell * 5);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = danger > 0 ? th.danger : th.frame;
  ctx.globalAlpha = dead ? 0.5 : 1;
  ctx.lineWidth = b.cell >= 9 ? 3 : 2;
  roundRect(ctx, b.x - 2, b.y - 2, b.w + 4, b.h + 4, 5);
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (b.cell >= 12) {
    ctx.fillStyle = danger > 0 ? th.danger : th.frame;
    for (const [rx, ry] of [[b.x - 4, b.y - 4], [b.x + b.w + 1, b.y - 4], [b.x - 4, b.y + b.h + 1], [b.x + b.w + 1, b.y + b.h + 1]]) ctx.fillRect(rx, ry, 3, 3);
  }
}

export interface TextStyle { size: number; color: string; th: Theme; align?: CanvasTextAlign; weight?: number; mono?: boolean }

export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, st: TextStyle): void {
  ctx.font = `${st.weight ?? 500} ${st.size}px ${st.mono ? 'ui-monospace, "IBM Plex Mono", monospace' : st.th.font}`;
  ctx.textAlign = st.align ?? 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = st.color;
  ctx.fillText(s, x, y);
}
