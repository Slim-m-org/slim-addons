import { FILL, isEllipse, isRect, isSolid, LINE, PEN, type Item } from './board.ts';
import { BRUSH_WIDTHS, CANVAS_H, CANVAS_W, PAPER } from './consts.ts';
import { floodMask } from './fill.ts';

export const css = (rgb: number): string => `#${rgb.toString(16).padStart(6, '0')}`;

export interface Drawable { kind: number; color: number; width: number; pts: readonly number[] }

function pen(ctx: CanvasRenderingContext2D, p: readonly number[]): void {
  if (p.length < 4) {
    ctx.beginPath();
    ctx.arc(p[0], p[1], ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length - 2; i += 2) ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
  ctx.lineTo(p[p.length - 2], p[p.length - 1]);
  ctx.stroke();
}

// Draws one pen stroke or shape; a bucket fill needs the picture under it, so the Renderer does those.
export function paintItem(ctx: CanvasRenderingContext2D, it: Drawable): void {
  const p = it.pts;
  ctx.strokeStyle = css(it.color);
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = BRUSH_WIDTHS[it.width] ?? 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (it.kind === PEN) return pen(ctx, p);
  if (p.length < 4) return;
  const [x1, y1, x2, y2] = p;
  ctx.beginPath();
  if (it.kind === LINE) {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  } else if (isRect(it.kind)) ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  else if (isEllipse(it.kind)) ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.max(0.5, Math.abs(x2 - x1) / 2), Math.max(0.5, Math.abs(y2 - y1) / 2), 0, 0, Math.PI * 2);
  if (isSolid(it.kind)) ctx.fill();
  ctx.stroke();
}

interface Layer { own: string; epoch: number; mask: Uint8Array; canvas: HTMLCanvasElement }

// A fill keeps the region it had when it was placed, so rubbing out an outline later does not let it flood the sheet.
export const fillStillHolds = (made: { own: string; epoch: number } | undefined, own: string, epoch: number): boolean => !!made && made.own === own && made.epoch === epoch;

const sheet = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

// Paints a list of drawings, and works out the bucket fills against what is under them on a fixed grid so every page agrees.
export class Renderer {
  private layers = new Map<number, Layer>();
  private frozenAt: number | null = null;

  // The same fills for another picture of this sheet, kept after the sheet moves on.
  snapshot(epoch: number): Renderer {
    const copy = new Renderer();
    copy.layers = new Map(this.layers);
    copy.frozenAt = epoch;
    return copy;
  }

  // The epoch changes whenever the sheet is wiped, so a fill never outlives its own picture.
  paint(ctx: CanvasRenderingContext2D, items: readonly Item[], epoch = 0): void {
    const live = new Set<number>();
    const at = this.frozenAt ?? epoch;
    items.forEach((it, i) => {
      if (it.kind !== FILL) return paintItem(ctx, it);
      live.add(it.id);
      ctx.drawImage(this.layer(items, i, at).canvas, 0, 0);
    });
    for (const id of this.layers.keys()) if (!live.has(id)) this.layers.delete(id);
  }

  // The topmost bucket fill that covers this point, for the eraser.
  fillAt(items: readonly Item[], x: number, y: number): number | null {
    for (let i = items.length - 1; i >= 0; i--) {
      const l = items[i].kind === FILL ? this.layers.get(items[i].id) : undefined;
      if (l && l.mask[Math.min(CANVAS_H - 1, y) * CANVAS_W + Math.min(CANVAS_W - 1, x)]) return items[i].id;
    }
    return null;
  }

  private layer(items: readonly Item[], at: number, epoch: number): Layer {
    const it = items[at];
    const own = `${it.pts.join(',')}|${it.color}`;
    const hit = this.layers.get(it.id);
    if (hit && fillStillHolds(hit, own, epoch)) return hit;
    const ref = sheet(CANVAS_W, CANVAS_H);
    const rctx = ref.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    rctx.fillStyle = css(PAPER);
    rctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    for (let j = 0; j < at; j++) {
      if (items[j].kind === FILL) rctx.drawImage(this.layer(items, j, epoch).canvas, 0, 0);
      else paintItem(rctx, items[j]);
    }
    const mask = floodMask(rctx.getImageData(0, 0, CANVAS_W, CANVAS_H).data, CANVAS_W, CANVAS_H, it.pts[0], it.pts[1]);
    const canvas = sheet(CANVAS_W, CANVAS_H);
    const cctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const img = cctx.createImageData(CANVAS_W, CANVAS_H);
    const r = (it.color >> 16) & 255;
    const g = (it.color >> 8) & 255;
    const b = it.color & 255;
    for (let k = 0; k < mask.length; k++) {
      if (!mask[k]) continue;
      img.data[k * 4] = r;
      img.data[k * 4 + 1] = g;
      img.data[k * 4 + 2] = b;
      img.data[k * 4 + 3] = 255;
    }
    cctx.putImageData(img, 0, 0);
    const made = { own, epoch, mask, canvas };
    this.layers.set(it.id, made);
    return made;
  }
}

// A finished picture as its own canvas, the same on every screen.
export function pictureCanvas(items: readonly Item[], w: number, h = Math.round((w * CANVAS_H) / CANVAS_W), fills = new Renderer()): HTMLCanvasElement {
  const c = sheet(w, h);
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.setTransform(w / CANVAS_W, 0, 0, h / CANVAS_H, 0, 0);
  ctx.fillStyle = css(PAPER);
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  fills.paint(ctx, items, -1);
  return c;
}

