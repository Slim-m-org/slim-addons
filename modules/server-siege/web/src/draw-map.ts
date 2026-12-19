import { COLS, ROWS } from './consts.ts';
import { INK, blob, jit, pen, poly, slab, stroke } from './draw-kit.ts';
import { LEVELS } from './levels.ts';
import type { Level } from './levels.ts';

const U = 48;

interface Theme { ground: string; ground2: string; path: string; pathEdge: string; spot: string; line: string }
const THEMES: Theme[] = [
  { ground: '#b6cc8a', ground2: '#a6bf7a', path: '#e6d3a4', pathEdge: '#b49a6a', spot: 'rgba(255,255,255,0.18)', line: '#7f9a56' },
  { ground: '#3a4655', ground2: '#334050', path: '#6b7482', pathEdge: '#252d38', spot: 'rgba(255,255,255,0.07)', line: '#4a586a' },
];

function tufts(c: CanvasRenderingContext2D, lv: Level, th: Theme): void {
  for (let i = 0; i < 90; i++) {
    const x = ((i * 53.7) % (COLS * U));
    const y = ((i * 91.3) % (ROWS * U));
    const cx = Math.floor(x / U);
    const cy = Math.floor(y / U);
    if (lv.path[cy * COLS + cx]) continue;
    c.strokeStyle = th.line;
    c.lineWidth = 2;
    c.beginPath();
    if (lv.id === 0) { c.moveTo(x, y); c.lineTo(x - 3, y - 7); c.moveTo(x, y); c.lineTo(x + 1, y - 9); c.moveTo(x, y); c.lineTo(x + 4, y - 6); }
    else { c.moveTo(x - 5, y); c.lineTo(x + 5, y); c.moveTo(x, y - 5); c.lineTo(x, y + 5); }
    c.stroke();
  }
}

function drawRoad(c: CanvasRenderingContext2D, lv: Level, th: Theme): void {
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const pass of [0, 1]) {
    for (const r of [...lv.routes]) {
      c.beginPath();
      r.pts.forEach((p, i) => (i === 0 ? c.moveTo(p.x * U, p.y * U) : c.lineTo(p.x * U, p.y * U)));
      c.strokeStyle = pass === 0 ? th.pathEdge : th.path;
      c.lineWidth = pass === 0 ? U * 0.92 : U * 0.78;
      c.stroke();
    }
  }
  c.strokeStyle = lv.id === 0 ? 'rgba(130,100,60,0.45)' : 'rgba(30,40,55,0.6)';
  c.lineWidth = 2;
  c.setLineDash([7, 9]);
  for (const r of lv.routes) {
    c.beginPath();
    r.pts.forEach((p, i) => (i === 0 ? c.moveTo(p.x * U, p.y * U) : c.lineTo(p.x * U, p.y * U)));
    c.stroke();
  }
  c.setLineDash([]);
}

function decor(c: CanvasRenderingContext2D, lv: Level): void {
  for (let cy = 0; cy < ROWS; cy++) {
    for (let cx = 0; cx < COLS; cx++) {
      if (lv.grid[cy][cx] === '.') continue;
      c.save();
      c.translate(cx * U + U / 2, cy * U + U / 2);
      c.scale(U, U);
      pen(c, 0.04);
      if (lv.id === 0) {
        c.fillStyle = 'rgba(30,25,40,0.2)';
        c.beginPath();
        c.ellipse(0.04, 0.32, 0.36, 0.1, 0, 0, 7);
        c.fill();
        slab(c, -0.06, 0.0, 0.12, 0.34, '#7a5a3a', cx + cy);
        blob(c, 0, -0.14, 0.36, 0.3, '#5f8f4a', cx * 7 + cy);
        blob(c, -0.12, -0.2, 0.18, 0.14, '#7ea85f', cx + 3, false);
      } else {
        slab(c, -0.3, -0.38, 0.6, 0.78, '#222a35', cx + cy);
        for (let k = 0; k < 4; k++) {
          slab(c, -0.24, -0.32 + k * 0.17, 0.48, 0.12, '#2f3a49', cx * 3 + k);
          blob(c, 0.16, -0.26 + k * 0.17, 0.025, 0.025, (cx + k) % 2 ? '#6fd08c' : '#e0a63a', k, false);
        }
      }
      c.restore();
    }
  }
}

function gates(c: CanvasRenderingContext2D, lv: Level): void {
  for (const r of lv.routes) {
    const a = r.pts[0];
    const b = r.pts[r.pts.length - 1];
    c.save();
    c.translate(Math.max(0.5, a.x + 0.5) * U, a.y * U);
    c.scale(U, U);
    pen(c, 0.045);
    poly(c, [-0.18, 0.42, -0.18, -0.2, 0, -0.42, 0.18, -0.2, 0.18, 0.42], '#4a4660');
    blob(c, 0, 0.1, 0.1, 0.2, '#1d1a2a', 1, false);
    c.restore();
    c.save();
    c.translate((b.x - 0.5) * U, b.y * U);
    c.scale(U, U);
    pen(c, 0.045);
    slab(c, -0.2, -0.38, 0.4, 0.78, '#d8dde3', 2);
    for (let k = 0; k < 3; k++) { slab(c, -0.14, -0.3 + k * 0.24, 0.28, 0.16, '#aab2bb', 3 + k); blob(c, 0.08, -0.22 + k * 0.24, 0.025, 0.025, '#3fa45b', k, false); }
    c.restore();
  }
}

function wet(c: CanvasRenderingContext2D, lv: Level): void {
  for (const z of lv.slows) {
    for (let cx = z.x0; cx <= z.x1; cx++) {
      for (let cy = z.y0; cy <= z.y1; cy++) {
        c.save();
        c.translate(cx * U + U / 2, cy * U + U / 2);
        c.scale(U, U);
        pen(c, 0.03);
        blob(c, 0, 0, 0.34, 0.26, 'rgba(110,170,220,0.7)', cx * 5 + cy);
        stroke(c, [-0.14, -0.02, -0.06, 0.04, 0.02, -0.02, 0.1, 0.04], 0.03, '#eaf6ff');
        c.restore();
      }
    }
  }
}

function junction(c: CanvasRenderingContext2D, lv: Level): void {
  if (lv.routes.length < 2) return;
  c.save();
  c.translate(3.5 * U, 4.5 * U);
  c.scale(U, U);
  pen(c, 0.04);
  blob(c, 0, 0, 0.3, 0.3, '#d8a73a', 3);
  stroke(c, [0, -0.2, 0, 0.2], 0.05);
  poly(c, [0, -0.24, -0.08, -0.14, 0.08, -0.14], INK);
  poly(c, [0, 0.24, -0.08, 0.14, 0.08, 0.14], INK);
  c.restore();
}

const cache = new Map<number, HTMLCanvasElement>();

export function background(id: number): HTMLCanvasElement {
  const hit = cache.get(id);
  if (hit) return hit;
  const lv = LEVELS[id];
  const th = THEMES[id];
  const cv = document.createElement('canvas');
  cv.width = COLS * U;
  cv.height = ROWS * U;
  const c = cv.getContext('2d')!;
  c.fillStyle = th.ground;
  c.fillRect(0, 0, cv.width, cv.height);
  for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) if ((cx + cy) % 2 === 0) { c.fillStyle = th.ground2; c.fillRect(cx * U, cy * U, U, U); }
  tufts(c, lv, th);
  drawRoad(c, lv, th);
  wet(c, lv);
  junction(c, lv);
  for (let cy = 0; cy < ROWS; cy++) {
    for (let cx = 0; cx < COLS; cx++) {
      if (lv.grid[cy][cx] !== '.' || lv.path[cy * COLS + cx]) continue;
      c.fillStyle = th.spot;
      const j = jit(cx * 13 + cy, 1, 2);
      c.beginPath();
      c.roundRect(cx * U + 5 + j, cy * U + 5 - j, U - 10, U - 10, 9);
      c.fill();
    }
  }
  decor(c, lv);
  gates(c, lv);
  cache.set(id, cv);
  return cv;
}

export const MAP_UNIT = U;
