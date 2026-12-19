import { BRUSH_WIDTHS } from './consts.ts';
import { ELLIPSE, ELLIPSE_SOLID, FILL, isSolid, LINE, PEN, RECT, RECT_SOLID, type Item } from './board.ts';

function toSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function nearPath(pts: readonly number[], x: number, y: number, reach: number): boolean {
  if (pts.length < 4) return Math.hypot(x - pts[0], y - pts[1]) <= reach;
  for (let i = 0; i + 3 < pts.length; i += 2) if (toSegment(x, y, pts[i], pts[i + 1], pts[i + 2], pts[i + 3]) <= reach) return true;
  return false;
}

function ellipsePath(x1: number, y1: number, x2: number, y2: number): number[] {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rx = Math.abs(x2 - x1) / 2;
  const ry = Math.abs(y2 - y1) / 2;
  const out: number[] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    out.push(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
  }
  return out;
}

// Whether an eraser of this radius at (x, y) touches the drawing. A bucket fill is not touched here: it has no outline.
export function touches(it: Item, x: number, y: number, radius: number): boolean {
  if (it.kind === FILL) return false;
  const reach = radius + BRUSH_WIDTHS[it.width] / 2;
  const [x1, y1, x2, y2] = it.pts;
  if (it.kind === PEN) return nearPath(it.pts, x, y, reach);
  if (it.kind === LINE) return toSegment(x, y, x1, y1, x2, y2) <= reach;
  if (it.kind === RECT || it.kind === RECT_SOLID) {
    if (isSolid(it.kind) && x >= Math.min(x1, x2) - radius && x <= Math.max(x1, x2) + radius && y >= Math.min(y1, y2) - radius && y <= Math.max(y1, y2) + radius) return true;
    return nearPath([x1, y1, x2, y1, x2, y2, x1, y2, x1, y1], x, y, reach);
  }
  if (it.kind === ELLIPSE_SOLID) {
    const rx = Math.abs(x2 - x1) / 2 + radius;
    const ry = Math.abs(y2 - y1) / 2 + radius;
    const nx = (x - (x1 + x2) / 2) / Math.max(1, rx);
    const ny = (y - (y1 + y2) / 2) / Math.max(1, ry);
    if (nx * nx + ny * ny <= 1) return true;
  }
  return it.kind === ELLIPSE || it.kind === ELLIPSE_SOLID ? nearPath(ellipsePath(x1, y1, x2, y2), x, y, reach) : false;
}

// The ids an eraser pass over these points removes, topmost drawing first, without repeats.
export function erasedBy(items: readonly Item[], path: readonly number[], radius: number): number[] {
  const ids: number[] = [];
  for (let i = 0; i + 1 < path.length; i += 2) {
    for (let k = items.length - 1; k >= 0; k--) {
      if (!ids.includes(items[k].id) && touches(items[k], path[i], path[i + 1], radius)) ids.push(items[k].id);
    }
  }
  return ids;
}
