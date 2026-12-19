// SPDX-License-Identifier: MIT
import { darken, lighten } from './color.ts';
import { type DC, markOf } from './draw-util.ts';
import { flapPhase } from './geometry.ts';

function foldedPath(dc: DC): Path2D {
  const { a } = dc.g;
  const sx = a.bl * 0.4;
  const sy = -a.bh * 0.15;
  const wl = a.wl * 0.86;
  const tipX = sx - wl;
  const p = new Path2D();
  p.moveTo(sx, sy - a.ww * 0.05);
  p.bezierCurveTo(sx - wl * 0.25, sy - a.ww * 0.62, sx - wl * 0.7, sy - a.ww * 0.5, tipX, sy + a.ww * 0.28);
  p.bezierCurveTo(sx - wl * 0.7, sy + a.ww * 0.62, sx - wl * 0.15, sy + a.ww * 0.75, sx + a.ww * 0.05, sy + a.ww * 0.3);
  p.quadraticCurveTo(sx + a.ww * 0.28, sy + a.ww * 0.1, sx, sy - a.ww * 0.05);
  p.closePath();
  return p;
}

export function drawFoldedWing(dc: DC): void {
  const { c, g } = dc;
  const { a, look } = g;
  const wl = a.wl * 0.86;
  const path = foldedPath(dc);
  const tipCol = look.wingtip ?? darken(look.wing, 0.35);
  const sx = a.bl * 0.4;
  const sy = -a.bh * 0.15;
  c.fillStyle = look.wing;
  c.fill(path);
  c.save();
  c.clip(path);
  c.fillStyle = tipCol;
  c.beginPath();
  c.moveTo(sx - wl * 0.52, sy - a.ww * 2);
  c.lineTo(sx - wl * 0.52, sy + a.ww * 2);
  c.lineTo(sx - wl * 1.2, sy + a.ww * 2);
  c.lineTo(sx - wl * 1.2, sy - a.ww * 2);
  c.fill();
  const bar = markOf(g, 'wingbar');
  if (bar) {
    c.strokeStyle = bar.c;
    c.lineWidth = a.ww * 0.13;
    for (const f of [0.2, 0.34]) {
      c.beginPath();
      c.moveTo(sx - wl * f, sy - a.ww);
      c.lineTo(sx - wl * (f - 0.04), sy + a.ww);
      c.stroke();
    }
  }
  const patch = markOf(g, 'patch');
  if (patch) {
    c.fillStyle = patch.c;
    c.beginPath();
    c.ellipse(sx - wl * 0.22, sy - a.ww * 0.05, wl * 0.23, a.ww * 0.44, 0, 0, Math.PI * 2);
    c.fill();
  }
  if (dc.fine) {
    c.strokeStyle = darken(look.wing, 0.35);
    c.globalAlpha = 0.5;
    c.lineWidth = Math.max(0.4, a.ww * 0.05);
    for (const k of [0.1, 0.3, 0.5]) {
      c.beginPath();
      c.moveTo(sx - wl * 0.3, sy + a.ww * k);
      c.lineTo(sx - wl * 0.95, sy + a.ww * (k * 0.55 + 0.15));
      c.stroke();
    }
  }
  c.restore();
  c.strokeStyle = darken(look.wing, 0.3);
  c.globalAlpha = 0.35;
  c.lineWidth = 0.5;
  c.stroke(path);
  c.globalAlpha = 1;
}

function flyShape(half: number, chord: number, fingers: number, sweep: number): Path2D {
  const p = new Path2D();
  const tipY = -sweep * chord * 1.1;
  p.moveTo(0, chord * 0.32);
  p.bezierCurveTo(half * 0.3, chord * 0.42, half * 0.8, chord * 0.2 + tipY * 0.5, half, tipY);
  const inner = { x: half * 0.38, y: -chord * 0.9 };
  const n = Math.max(2, fingers);
  let px = half;
  let py = tipY;
  for (let i = 1; i <= n; i++) {
    const s = i / n;
    const qx = half + (inner.x - half) * s;
    const qy = tipY + (inner.y - tipY) * s;
    p.quadraticCurveTo((px + qx) / 2 + chord * 0.1, (py + qy) / 2 - chord * 0.22, qx, qy);
    px = qx;
    py = qy;
  }
  p.quadraticCurveTo(half * 0.2, -chord * 0.85, 0, -chord * 0.62);
  p.closePath();
  return p;
}

export function drawFlyWing(dc: DC, far: boolean): void {
  const { c, g } = dc;
  const { a, look } = g;
  const f = flapPhase(dc.t, 'fly');
  const psi = -0.4 + f * 2.3 - (far ? 0.3 : 0);
  const th = -Math.PI / 2 + psi;
  const flat = Math.cos(psi);
  const sy = Math.sign(flat || 1) * Math.max(0.5, Math.abs(flat));
  const half = a.span * (far ? 0.54 : 0.6);
  const chord = a.chord * 1.3;
  const shape = flyShape(half, chord, a.fingers, a.sweep);
  const base = far ? darken(look.wing, 0.28) : look.wing;
  c.save();
  c.translate(g.shoulder.x + (far ? 3 : 0), g.shoulder.y);
  c.rotate(th);
  c.scale(1, sy);
  c.fillStyle = base;
  c.fill(shape);
  c.clip(shape);
  c.fillStyle = far ? darken(look.wingtip ?? look.wing, 0.3) : (look.wingtip ?? darken(look.wing, 0.35));
  c.fillRect(half * 0.6, -a.chord * 3, half, a.chord * 6);
  const patch = markOf(g, 'patch');
  if (patch && !far) {
    c.fillStyle = patch.c;
    c.fillRect(half * 0.28, -a.chord, half * 0.2, a.chord * 2);
  }
  const bar = markOf(g, 'wingbar');
  if (bar && !far) {
    c.fillStyle = bar.c;
    c.fillRect(half * 0.18, -a.chord * 0.2, half * 0.14, a.chord);
  }
  if (dc.fine) {
    c.strokeStyle = far ? darken(look.wing, 0.5) : lighten(darken(look.wing, 0.3), 0.0);
    c.globalAlpha = 0.5;
    c.lineWidth = Math.max(0.4, a.chord * 0.035);
    for (let i = 1; i <= 5; i++) {
      c.beginPath();
      c.moveTo(half * (0.2 + i * 0.14), -a.chord * 0.1);
      c.lineTo(half * (0.12 + i * 0.16), -a.chord * 0.8);
      c.stroke();
    }
  }
  c.restore();
}
