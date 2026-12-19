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

const still = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// A dark-edged gold frame in the square's own units, drawn at its centre; dark so it reads on pale grass as well as on slate.
export function drawSpotHint(c: CanvasRenderingContext2D, t: number): void {
  const k = still() ? 1 : 0.5 + 0.5 * Math.sin(t * 4);
  c.lineJoin = 'round';
  c.fillStyle = `rgba(255, 196, 40, ${0.3 + 0.2 * k})`;
  c.beginPath();
  c.roundRect(-0.46, -0.46, 0.92, 0.92, 0.12);
  c.fill();
  for (const [color, width, dash] of [['#2b2a33', 0.2, []], ['#ffd45e', 0.1, [0.2, 0.12]]] as const) {
    c.setLineDash([...dash]);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  c.setLineDash([]);
}
