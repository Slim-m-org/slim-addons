import { capOf, openRails, PALETTE, type Box } from '../world.ts';
import { merge, wallRun, type Gap, type Part, type Rect } from '../mapkit/parts.ts';

// Walls one storey high on the sides of a rectangle that are named by the edge they stand on; `base` is the floor the storey stands on, and gaps are measured from it.
// `top` marks the highest storey, whose wall tops get panes so nobody stands on them; a storey with a floor over it leaves them bare.
export interface StoreySpec { rect: Rect; base: number; h: number; color: number; t?: number; top?: boolean; sides: Partial<Record<'z0' | 'z1' | 'x0' | 'x1', Gap[]>> }

export const lift = (p: Part, dy: number): Part => ({ boxes: p.boxes.map((b) => ({ ...b, y0: b.y0 + dy, y1: b.y1 + dy })), ramps: p.ramps.map((r) => ({ ...r, yLo: r.yLo + dy, yHi: r.yHi + dy })) });

export function storey(s: StoreySpec): Part {
  const { rect: r, h, color } = s;
  const t = s.t ?? 0.3;
  const runs: Part[] = [];
  const side = (key: 'z0' | 'z1' | 'x0' | 'x1', fixed: number, from: number, to: number, alongX: boolean): void => {
    const gaps = s.sides[key];
    if (gaps) runs.push(lift(wallRun({ fixed, from, to, alongX, h, t, color, gaps, cap: s.top === true }), s.base));
  };
  side('z0', r.z0, r.x0, r.x1, true);
  side('z1', r.z1, r.x0, r.x1, true);
  side('x0', r.x0, r.z0, r.z1, false);
  side('x1', r.x1, r.z0, r.z1, false);
  return merge(...runs);
}

// A floor or roof slab whose top is at `y`, laid over several rectangles so a stairwell is left open.
export function slab(rects: readonly Rect[], y: number, thick: number, color: number, tag: string): Part {
  return { boxes: rects.map((r) => ({ ...r, y0: y - thick, y1: y, color, tag })), ramps: [] };
}

// A solid raised floor from the ground up: the embankment, a terrace, a loading dock.
export function bank(rects: readonly Rect[], y: number, color: number, tag = 'block'): Part {
  return { boxes: rects.map((r) => ({ ...r, y0: 0, y1: y, color, tag })), ramps: [] };
}

// A railing along one edge of a raised floor, drawn as bars so shots pass; `from..to` runs along the edge.
export function railing(fixed: number, from: number, to: number, alongX: boolean, y: number, h = 1.05, color: number = PALETTE.rail): Part {
  const w = 0.08;
  const box: Box = alongX ? { x0: from, x1: to, z0: fixed - w, z1: fixed + w, y0: y, y1: y + h, color } : { x0: fixed - w, x1: fixed + w, z0: from, z1: to, y0: y, y1: y + h, color };
  const boxes = [box];
  openRails(boxes, color);
  return { boxes: [...boxes.map((b) => ({ ...b, tag: 'rail' })), { ...capOf(box), tag: 'cap' }], ramps: [] };
}
