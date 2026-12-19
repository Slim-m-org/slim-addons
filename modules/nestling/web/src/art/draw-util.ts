// SPDX-License-Identifier: MIT
import { bez, type Geo, type Pt } from './geometry.ts';
import type { Mark } from './types.ts';

export interface DC {
  c: CanvasRenderingContext2D;
  g: Geo;
  /** Seconds, or undefined for a still frame. */
  t: number | undefined;
  /** Detail level: feather lines and patterns are skipped when small. */
  fine: boolean;
}

export function markOf<K extends Mark['k']>(g: Geo, k: K): Extract<Mark, { k: K }> | undefined {
  return g.look.marks?.find((m): m is Extract<Mark, { k: K }> => m.k === k);
}

export function neckPath(g: Geo, t0 = 0, t1 = 1, steps = 12): Path2D {
  const left: Pt[] = [];
  const right: Pt[] = [];
  const a = g.a;
  for (let i = 0; i <= steps; i++) {
    const t = t0 + ((t1 - t0) * i) / steps;
    const p = bez(g.neck, t);
    const q = bez(g.neck, Math.min(1, t + 0.02));
    const o = bez(g.neck, Math.max(0, t - 0.02));
    const dx = q.x - o.x;
    const dy = q.y - o.y;
    const len = Math.hypot(dx, dy) || 1;
    const w = (a.nkw * (1 - 0.3 * t)) / 2;
    left.push({ x: p.x - (dy / len) * w, y: p.y + (dx / len) * w });
    right.push({ x: p.x + (dy / len) * w, y: p.y - (dx / len) * w });
  }
  const path = new Path2D();
  path.moveTo(left[0].x, left[0].y);
  for (const p of left) path.lineTo(p.x, p.y);
  for (let i = right.length - 1; i >= 0; i--) path.lineTo(right[i].x, right[i].y);
  path.closePath();
  return path;
}

export function bodyPath(g: Geo): Path2D {
  const p = new Path2D();
  p.ellipse(0, 0, g.a.bl, g.a.bh, 0, 0, Math.PI * 2);
  return p;
}

/** Top edge of the underparts at body x, in body space. */
export function bellyY(g: Geo, x: number): number {
  const b = g.look.bellyLine ?? 0.4;
  const u = Math.max(0, Math.min(1, (x + g.a.bl) / (2 * g.a.bl)));
  return -g.a.bh * (0.05 + 0.5 * b + (0.2 + 0.4 * b) * u * u);
}

export function bellyPath(g: Geo): Path2D {
  const p = new Path2D();
  const { bl, bh } = g.a;
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const x = bl * 1.15 - (bl * 2.3 * i) / n;
    if (i === 0) p.moveTo(x, bellyY(g, x));
    else p.lineTo(x, bellyY(g, x));
  }
  p.lineTo(-bl * 1.2, bh * 2);
  p.lineTo(bl * 1.2, bh * 2);
  p.closePath();
  return p;
}

export function line(c: CanvasRenderingContext2D, a: Pt, b: Pt): void {
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.stroke();
}
