// SPDX-License-Identifier: MIT
import { bellyPath, bellyY, bodyPath, type DC, markOf, neckPath } from './draw-util.ts';

function jit(i: number, j: number): number {
  const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function drawPattern(dc: DC): void {
  const { c, g } = dc;
  const pat = g.look.pattern;
  if (!pat || pat.kind === 'none' || !dc.fine) return;
  const { bl, bh } = g.a;
  const step = Math.max(3.4, bh * 0.3);
  c.save();
  c.clip(bodyPath(g));
  c.strokeStyle = pat.c;
  c.fillStyle = pat.c;
  c.lineWidth = Math.max(0.6, step * 0.2);
  c.lineCap = 'round';
  let row = 0;
  for (let y = -bh; y <= bh; y += step * 0.9, row++) {
    for (let x = -bl + (row % 2) * step * 0.5; x <= bl; x += step) {
      const jx = x + (jit(x, y) - 0.5) * step * 0.4;
      const jy = y + (jit(y, x) - 0.5) * step * 0.3;
      const under = jy > bellyY(g, jx);
      if (pat.where === 'back' && under) continue;
      if (pat.where === 'belly' && !under) continue;
      if (pat.where === 'breast' && (!under || jx < bl * 0.0)) continue;
      drawGlyph(dc, pat.kind, jx, jy, step);
    }
  }
  c.restore();
}

function drawGlyph(dc: DC, kind: string, x: number, y: number, s: number): void {
  const c = dc.c;
  if (kind === 'streaks') {
    c.beginPath();
    c.moveTo(x, y - s * 0.38);
    c.lineTo(x - s * 0.05, y + s * 0.38);
    c.stroke();
  } else if (kind === 'spots') {
    c.beginPath();
    c.ellipse(x, y, s * 0.2, s * 0.26, 0, 0, Math.PI * 2);
    c.fill();
  } else if (kind === 'bars') {
    c.beginPath();
    c.moveTo(x - s * 0.5, y);
    c.quadraticCurveTo(x, y + s * 0.18, x + s * 0.5, y);
    c.stroke();
  } else {
    c.beginPath();
    c.arc(x, y, s * 0.36, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
  }
}

function drawBodyMarks(dc: DC): void {
  const { c, g } = dc;
  const { bl, bh } = g.a;
  const E = (cx: number, cy: number, rx: number, ry: number, col: string): void => {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
  };
  const flank = markOf(g, 'flank');
  if (flank) E(-bl * 0.2, bh * 0.4, bl * 0.55, bh * 0.3, flank.c);
  const rump = markOf(g, 'rump');
  if (rump) E(-bl * 0.78, -bh * 0.42, bl * 0.3, bh * 0.4, rump.c);
  const bib = markOf(g, 'bib');
  if (bib) E(bl * 0.7, -bh * 0.1, bl * 0.28, bh * 0.45, bib.c);
  const breast = markOf(g, 'breast');
  if (breast) E(bl * 0.5, bh * 0.15, bl * 0.62, bh * 0.95, breast.c);
  const band = markOf(g, 'breastband');
  if (band) {
    c.fillStyle = band.c;
    c.fillRect(bl * 0.35, -bh * 2, bl * 0.22, bh * 4);
  }
  const ut = markOf(g, 'undertail');
  if (ut) E(-bl * 0.82, bh * 0.28, bl * 0.28, bh * 0.28, ut.c);
}

export function drawBody(dc: DC): void {
  const { c, g } = dc;
  const look = g.look;
  const body = bodyPath(g);
  const neck = neckPath(g);
  c.fillStyle = look.neck ?? look.head;
  c.fill(neck);
  c.fillStyle = look.back;
  c.fill(body);
  c.save();
  c.clip(body);
  c.fillStyle = look.belly;
  c.fill(bellyPath(g));
  drawPattern(dc);
  drawBodyMarks(dc);
  c.restore();
  const col = markOf(g, 'collar');
  if (col && g.a.nk >= 14) {
    c.save();
    c.clip(neckPath(g, 0, 1));
    c.fillStyle = col.c;
    c.fill(neckPath(g, 0.5, 0.64));
    c.restore();
  }
}
