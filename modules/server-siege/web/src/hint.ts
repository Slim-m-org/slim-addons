import { COLS, ROWS } from './consts.ts';
import { statsOf } from './content.ts';
import { coverage } from './bots.ts';
import { cellFree } from './levels.ts';
import type { Level } from './levels.ts';
import type { Frame } from './view.ts';

// A seat that has nothing built before the first wave is shown where the first tower pays off.
export const needsFirstTower = (f: Frame | null, slot: number): boolean => slot >= 0 && f !== null && f.wave === 0 && !f.towers.some((t) => t[1] === slot);

// The free square that sees the most road for the gamer, whose aura works wherever it stands; null when nothing sees any.
export function firstSpot(lv: Level, towers: Frame['towers']): [number, number] | null {
  const cov = coverage(lv, statsOf(0, 0, 0).range, false, false);
  let best: [number, number] | null = null;
  let bv = 0;
  for (let cy = 0; cy < ROWS; cy++) {
    for (let cx = 0; cx < COLS; cx++) {
      if (!cellFree(lv, cx, cy) || towers.some((t) => t[3] === cx && t[4] === cy)) continue;
      const v = cov[cy * COLS + cx];
      if (v > bv) { bv = v; best = [cx, cy]; }
    }
  }
  return best;
}

// A soft pulsing frame in the square's own units, drawn at the square's centre.
export function drawSpotHint(c: CanvasRenderingContext2D, t: number): void {
  const k = 0.5 + 0.5 * Math.sin(t * 4);
  c.lineJoin = 'round';
  c.setLineDash([0.16, 0.12]);
  c.strokeStyle = `rgba(255, 212, 94, ${0.55 + 0.45 * k})`;
  c.fillStyle = `rgba(255, 212, 94, ${0.1 + 0.14 * k})`;
  c.lineWidth = 0.07;
  c.beginPath();
  c.roundRect(-0.46, -0.46, 0.92, 0.92, 0.12);
  c.fill();
  c.stroke();
  c.setLineDash([]);
}
