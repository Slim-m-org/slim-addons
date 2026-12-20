import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { room } from './synth.ts';

export type Spot = [number, number, number];

// 20000 Hz in front of the listener, falling to a muffled 1800 Hz straight behind.
export function behindOpen(at: Spot, ear: Spot, fwd: Spot): number {
  const dx = at[0] - ear[0];
  const dy = at[1] - ear[1];
  const dz = at[2] - ear[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1.5) return 20000;
  const cos = (dx * fwd[0] + dy * fwd[1] + dz * fwd[2]) / len;
  return cos > 0 ? 20000 : 20000 * Math.pow(1800 / 20000, Math.min(1, -cos));
}

// The room each map answers with: a hard yard, a long forest, a plant room otherwise.
export function hallOf(rate: number, map: number): ReturnType<typeof room> {
  if (map === 2) return room(rate, 1.7, [[0.017, 0.6], [0.043, 0.42], [0.071, 0.3], [0.13, 0.18]], 0.16, mulberry32(7));
  if (map === 1) return room(rate, 2.6, [[0.11, 0.35], [0.24, 0.22], [0.41, 0.14]], 0.08, mulberry32(5));
  return room(rate, 1.3, [[0.021, 0.7], [0.038, 0.5], [0.061, 0.4], [0.094, 0.25]], 0.22, mulberry32(6));
}
