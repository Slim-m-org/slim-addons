import type { Rect } from './layout.ts';
import { isLight } from './theme.ts';

export const FONT = '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export interface TextOpts { px: number; color: string; weight?: number; align?: CanvasTextAlign; alpha?: number; outline?: boolean }

function setFont(g: CanvasRenderingContext2D, px: number, weight: number): void {
  g.font = `${weight} ${px}px ${FONT}`;
}

export function textWidth(g: CanvasRenderingContext2D, text: string, px: number, weight = 700): number {
  g.save();
  setFont(g, px, weight);
  const w = g.measureText(text).width;
  g.restore();
  return w;
}

// Draws one line with its left, centre or right edge at x; text outlined so it reads on any ground.
export function drawText(g: CanvasRenderingContext2D, text: string, x: number, y: number, o: TextOpts): void {
  g.save();
  g.globalAlpha = o.alpha ?? 1;
  setFont(g, o.px, o.weight ?? 700);
  g.textAlign = o.align ?? 'left';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (o.outline !== false) {
    g.lineWidth = Math.max(2.5, o.px * 0.24);
    g.strokeStyle = isLight() ? 'rgba(255,255,255,0.85)' : 'rgba(4,14,12,0.8)';
    g.strokeText(text, x, y);
  }
  g.fillStyle = o.color;
  g.fillText(text, x, y);
  g.restore();
}

export function ellipsize(g: CanvasRenderingContext2D, text: string, maxW: number, px: number, weight = 700): string {
  if (textWidth(g, text, px, weight) <= maxW) return text;
  let out = text;
  while (out.length > 1 && textWidth(g, `${out}...`, px, weight) > maxW) out = out.slice(0, -1);
  return `${out}...`;
}

export function wrap(g: CanvasRenderingContext2D, text: string, maxW: number, px: number, weight = 700): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(g, next, px, weight) > maxW) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function edgeX(r: Rect, align: CanvasTextAlign): number {
  if (align === 'center') return r.x + r.w / 2;
  return align === 'right' ? r.x + r.w : r.x;
}

// Fits a block of lines into a rect from the top, dropping whatever would not fit; returns the next free y.
export function flow(g: CanvasRenderingContext2D, r: Rect, y: number, text: string, o: TextOpts): number {
  const lead = o.px * 1.28;
  const align = o.align ?? 'left';
  const x = edgeX(r, align);
  let cy = y;
  for (const line of wrap(g, text, r.w, o.px, o.weight ?? 700)) {
    if (cy + lead > r.y + r.h + 0.5) break;
    drawText(g, line, x, cy + lead / 2, o);
    cy += lead;
  }
  return cy;
}

// The largest size from px down to 11 at which the text fits the width.
export function fitPx(g: CanvasRenderingContext2D, text: string, maxW: number, px: number, weight = 700): number {
  let size = px;
  while (size > 11 && textWidth(g, text, size, weight) > maxW) size--;
  return size;
}
