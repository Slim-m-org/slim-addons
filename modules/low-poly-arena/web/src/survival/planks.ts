import { BOARDS, EDGE_X, EXIT_PAD, GAP_H, GAP_W, WALL_T, openingGap, type Opening } from './layout.ts';
import type { Box } from '../world.ts';

// The wall left standing under a window: players see why they cannot walk out, and foes climb over it.
export const SILL_H = 0.6;
export const PLANK_T = 0.07;

// One board across a window, in the window's own plane: `u` runs along the wall from the middle, `v` is the height of its centre, and `tilt` turns it, rising towards +u.
export interface Plank { slat: number; u: number; v: number; w: number; h: number; tilt: number; out: number }

type Shape = [v: number, h: number, tilt: number, u: number, w: number];
// Nailed up in a hurry: each way leaves the height of a standing foe's head and most of its chest in the open. The last in a list is the first to come off.
const WAYS: Shape[][] = [
  [[0.8, 0.2, 0.05, 0, 1.7], [1.13, 0.16, -0.06, -0.04, 1.62], [2.0, 0.2, 0.1, 0, 1.72], [1.43, 0.12, 0.03, 0.06, 1.6]],
  [[0.76, 0.18, -0.06, 0, 1.68], [2.06, 0.18, -0.07, 0.03, 1.64], [1.08, 0.2, 0.08, 0, 1.7], [1.42, 0.11, -0.1, 0, 1.66]],
  [[0.82, 0.16, 0.09, 0.02, 1.66], [1.16, 0.18, 0.02, 0, 1.7], [1.95, 0.14, -0.12, 0, 1.74], [2.2, 0.14, 0.06, -0.03, 1.62]],
];
// How many level pieces stand in for a tilted board where shots are tested.
const PIECES = 4;

export function planksOf(op: Opening): Plank[] {
  return WAYS[op.id % WAYS.length].slice(0, BOARDS).map(([v, h, tilt, u, w], slat) => ({ slat, u, v, w, h, tilt, out: slat % 2 === 0 ? 0.05 : -0.05 }));
}

// What stops a shot at a boarded window: the boards and nothing between them.
export function plankBoxes(op: Opening, gate: number, color: number): Box[] {
  const boxes: Box[] = [];
  for (const p of planksOf(op)) {
    const from = Math.max(-GAP_W / 2, p.u - p.w / 2);
    const to = Math.min(GAP_W / 2, p.u + p.w / 2);
    const len = (to - from) / PIECES;
    for (let i = 0; i < PIECES; i++) {
      const a = from + i * len;
      const mid = p.v + Math.tan(p.tilt) * (a + len / 2 - p.u);
      const y0 = mid - p.h / 2;
      const y1 = mid + p.h / 2;
      const face = p.out - PLANK_T / 2;
      const span = op.dx === 0
        ? { x0: op.x + a, x1: op.x + a + len, z0: op.z + face, z1: op.z + face + PLANK_T }
        : { x0: op.x + face, x1: op.x + face + PLANK_T, z0: op.z + a, z1: op.z + a + len };
      boxes.push({ ...span, y0, y1, color, gate, slat: p.slat, hidden: true });
    }
  }
  return boxes;
}

// The sill, and above it a pane that only bodies feel: nobody walks out of a window, whatever is left of its boards.
export function windowBoxes(op: Opening, color: number): Box[] {
  const g = openingGap(op);
  return [{ ...g, y0: 0, y1: SILL_H, color, people: true }, { ...g, y0: SILL_H, y1: GAP_H, color, hidden: true, open: true, pane: true, people: true }];
}

const PEN_H = 3;
export const PEN_SIDE = 3.6;
const PEN_SKY = 14;

// The yard outside the exit gate: the way out of town is as far as anybody gets.
export function exitPen(color: number): Box[] {
  const x0 = EDGE_X + WALL_T / 2;
  const x1 = EXIT_PAD.x + PEN_SIDE;
  const sides = [
    { x0, x1, z0: EXIT_PAD.z - PEN_SIDE - WALL_T, z1: EXIT_PAD.z - PEN_SIDE },
    { x0, x1, z0: EXIT_PAD.z + PEN_SIDE, z1: EXIT_PAD.z + PEN_SIDE + WALL_T },
    { x0: x1, x1: x1 + WALL_T, z0: EXIT_PAD.z - PEN_SIDE - WALL_T, z1: EXIT_PAD.z + PEN_SIDE + WALL_T },
  ];
  return sides.flatMap((r): Box[] => [{ ...r, y0: 0, y1: PEN_H, color }, { ...r, y0: PEN_H, y1: PEN_SKY, color, hidden: true, open: true, pane: true }]);
}
