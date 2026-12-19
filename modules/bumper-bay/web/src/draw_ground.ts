import type { Cam } from './draw.ts';
import { pal } from './theme.ts';

function seeded(i: number): number {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

// The land around the pool: a flat ground with tufts and pebbles fixed to the world, so the screen is never empty black.
export function drawGround(g: CanvasRenderingContext2D, cam: Cam, w: number, h: number): void {
  const p = pal();
  g.fillStyle = p.ground;
  g.fillRect(0, 0, w, h);
  const cell = 4 * cam.s;
  const i0 = Math.floor(-cam.cx / cell);
  const i1 = Math.ceil((w - cam.cx) / cell);
  const j0 = Math.floor(-cam.cy / cell);
  const j1 = Math.ceil((h - cam.cy) / cell);
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const id = i * 7919 + j * 104729;
      const k = seeded(id + 3);
      const sx = cam.cx + (i + seeded(id + 1)) * cell;
      const sy = cam.cy + (j + seeded(id + 2)) * cell;
      if (k < 0.55) tuft(g, sx, sy, cam.s * (0.5 + k * 0.7), p.tuft);
      else pebble(g, sx, sy, cam.s * (0.25 + k * 0.3), p.pebble);
    }
  }
}

function tuft(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - r, y);
  g.lineTo(x - r * 0.45, y - r * 1.1);
  g.lineTo(x, y);
  g.lineTo(x + r * 0.2, y - r * 1.4);
  g.lineTo(x + r * 0.6, y);
  g.lineTo(x + r, y - r * 0.8);
  g.lineTo(x + r, y + r * 0.25);
  g.lineTo(x - r, y + r * 0.25);
  g.closePath();
  g.fill();
}

function pebble(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, r * 1.2, r * 0.8, 0.4, 0, Math.PI * 2);
  g.fill();
}
