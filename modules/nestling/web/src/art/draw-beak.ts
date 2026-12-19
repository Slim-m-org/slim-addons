// SPDX-License-Identifier: MIT
import { darken } from './color.ts';
import type { BeakKind } from './types.ts';
import type { DC } from './draw-util.ts';

interface Spec { top1: number; top2: number; bot1: number; bot2: number; tipD: number; bend: number; hook: number; gape: number }

const S = (top1: number, top2: number, bot1: number, bot2: number, tipD: number, bend: number, hook = 0, gape = 0.08): Spec =>
  ({ top1, top2, bot1, bot2, tipD, bend, hook, gape });

const SPECS: Record<BeakKind, Spec> = {
  cone: S(0.95, 0.55, 0.95, 0.55, 0, 0.15),
  dagger: S(1, 0.7, 1, 0.7, 0.04, 0.12),
  fine: S(0.8, 0.45, 0.8, 0.45, 0, 0.15),
  hook: S(1, 0.85, 0.9, 0.55, 0, 0.5, 0.9),
  parrot: S(1.15, 1, 0.65, 0.4, 0, 0.8, 1.1),
  gull: S(1, 0.85, 1.1, 0.9, 0.05, 0.2, 0.4),
  spatula: S(0.92, 0.98, 0.92, 0.98, 0.7, 0.18),
  goose: S(1, 0.8, 0.95, 0.7, 0.34, 0.2),
  pouch: S(0.55, 0.4, 3.2, 2.2, 0, 0.3, 0.5, 0.0),
  chisel: S(1, 0.85, 1, 0.8, 0.4, 0.05),
  needle: S(0.9, 0.55, 0.9, 0.55, 0, 0.08),
  probe: S(0.9, 0.65, 0.9, 0.65, 0.05, 1.1),
  curved: S(1, 0.9, 0.9, 0.7, 0.05, 1.1, 0.4),
  spoon: S(0.4, 2.2, 0.4, 2.2, 0.9, 0.2),
  upturned: S(0.9, 0.55, 0.9, 0.55, 0, -1.4),
};

export function drawBeak(dc: DC, x0: number, y0: number): void {
  const { c, g } = dc;
  const look = g.look;
  const kind = look.beak.kind ?? g.a.beak;
  const s = SPECS[kind];
  const len = g.beakLen;
  const d = g.beakDepth;
  const tipY = s.bend * d * 0.5;
  const hookY = tipY + s.hook * d * 0.35;
  const hd = (s.tipD * d) / 2;
  const gapeY = s.gape * d;
  const gapeTip = tipY + (hookY - tipY) * 0.2;
  c.save();
  c.translate(x0, y0);
  const upper = new Path2D();
  upper.moveTo(-1, -d / 2);
  upper.bezierCurveTo(len * 0.35, -(d / 2) * s.top1, len * 0.75, -(d / 2) * s.top2 + tipY * 0.6, len, tipY - hd + (hookY - tipY));
  if (hd > 0.2) upper.quadraticCurveTo(len + hd * 0.6, tipY, len, gapeTip + 0);
  else upper.lineTo(len, gapeTip);
  upper.bezierCurveTo(len * 0.6, gapeY + tipY * 0.4, len * 0.3, gapeY, -1, gapeY);
  upper.closePath();
  const lower = new Path2D();
  lower.moveTo(-1, gapeY);
  lower.bezierCurveTo(len * 0.3, gapeY, len * 0.6, gapeY + tipY * 0.4, len, gapeTip);
  lower.bezierCurveTo(len * 0.75, (d / 2) * s.bot2 + tipY * 0.5, len * 0.35, (d / 2) * s.bot1, -1, d / 2);
  lower.closePath();
  const b = look.beak;
  c.fillStyle = b.c2 ?? darken(b.c, 0.12);
  c.fill(lower);
  c.fillStyle = b.c;
  c.fill(upper);
  if (b.tip) {
    c.save();
    c.clip(upper);
    c.fillStyle = b.tip;
    c.fillRect(len * 0.82, -d * 2, len, d * 4);
    c.restore();
  }
  c.strokeStyle = darken(b.c, 0.55);
  c.lineWidth = Math.max(0.35, d * 0.06);
  c.globalAlpha = 0.7;
  c.beginPath();
  c.moveTo(0, gapeY);
  c.bezierCurveTo(len * 0.3, gapeY, len * 0.6, gapeY + tipY * 0.4, len * 0.98, gapeTip);
  c.stroke();
  if (dc.fine && d > 5) {
    c.fillStyle = darken(b.c, 0.6);
    c.beginPath();
    c.ellipse(len * 0.2, -d * 0.22, d * 0.07, d * 0.045, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
