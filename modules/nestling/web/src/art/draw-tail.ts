// SPDX-License-Identifier: MIT
import { darken } from './color.ts';
import { type DC, markOf } from './draw-util.ts';
import type { TailTip } from './types.ts';

function tailShape(L: number, w0: number, tip: TailTip): Path2D {
  const p = new Path2D();
  const hw = w0 / 2;
  p.moveTo(-2, -hw * 0.8);
  if (tip === 'fork') {
    p.lineTo(L, -hw * 0.9);
    p.lineTo(L * 0.58, 0);
    p.lineTo(L, hw * 0.9);
  } else if (tip === 'notch') {
    p.lineTo(L, -hw);
    p.lineTo(L * 0.9, 0);
    p.lineTo(L, hw);
  } else if (tip === 'point') {
    p.lineTo(L * 0.7, -hw * 0.75);
    p.lineTo(L, 0);
    p.lineTo(L * 0.7, hw * 0.75);
  } else if (tip === 'fan') {
    p.quadraticCurveTo(L * 0.6, -hw * 1.2, L * 0.95, -hw * 1.7);
    p.quadraticCurveTo(L * 1.18, 0, L * 0.95, hw * 1.7);
    p.quadraticCurveTo(L * 0.6, hw * 1.2, -2, hw * 0.8);
  } else if (tip === 'round') {
    p.lineTo(L * 0.82, -hw * 1.02);
    p.quadraticCurveTo(L * 1.12, 0, L * 0.82, hw * 1.02);
  } else {
    p.lineTo(L, -hw * 1.05);
    p.lineTo(L, hw * 1.05);
  }
  p.lineTo(-2, hw * 0.8);
  p.closePath();
  return p;
}

export function drawTail(dc: DC): void {
  const { c, g } = dc;
  const tip = g.look.tail?.tip ?? g.a.tip;
  const col = g.look.tail?.c ?? darken(g.look.wing, 0.12);
  const L = g.tailLen;
  const w0 = g.a.tw * (g.look.pose === 'fly' ? 1.15 : 1);
  c.save();
  c.translate(g.tailBase.x, g.tailBase.y);
  c.rotate(Math.PI - g.tailAng);
  const shape = tailShape(L, w0, tip);
  c.fillStyle = col;
  c.fill(shape);
  c.save();
  c.clip(shape);
  const band = markOf(g, 'tailband');
  if (band) {
    c.fillStyle = band.c;
    c.fillRect(L * 0.62, -w0, L * 0.18, w0 * 2);
  }
  const tt = markOf(g, 'tailtip');
  if (tt) {
    c.fillStyle = tt.c;
    c.fillRect(L * 0.84, -w0, L, w0 * 2);
  }
  if (dc.fine) {
    c.strokeStyle = darken(col, 0.3);
    c.globalAlpha = 0.45;
    c.lineWidth = Math.max(0.35, w0 * 0.05);
    for (const k of [-0.4, 0, 0.4]) {
      c.beginPath();
      c.moveTo(L * 0.1, (w0 * k) / 2);
      c.lineTo(L * 0.97, (w0 * k * 1.15) / 2);
      c.stroke();
    }
  }
  c.restore();
  c.restore();
}
