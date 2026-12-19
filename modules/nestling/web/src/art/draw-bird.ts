// SPDX-License-Identifier: MIT
import { darken } from './color.ts';
import { drawBody } from './draw-body.ts';
import { drawHead } from './draw-head.ts';
import { type DC } from './draw-util.ts';
import { drawLegs } from './draw-legs.ts';
import { drawTail } from './draw-tail.ts';
import { drawFlyWing, drawFoldedWing } from './draw-wing.ts';
import { geometry } from './geometry.ts';
import type { BirdLook } from './types.ts';

function drawGround(dc: DC): void {
  const { c, g } = dc;
  const y = g.feet[0].y + g.a.lt * 0.6;
  if (g.pose === 'perch') {
    c.strokeStyle = '#6f5640';
    c.lineWidth = g.a.lt * 2.2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(g.hip.x - g.a.bl * 0.95, y + 0.6);
    c.lineTo(g.hip.x + g.a.bl * 0.95, y - 0.4);
    c.stroke();
    return;
  }
  if (g.pose === 'cling') {
    const x = g.trunk;
    c.fillStyle = '#6f5640';
    c.fillRect(x, g.bounds.y0 - 6, 11, g.bounds.y1 - g.bounds.y0 + 12);
    c.fillStyle = darken('#6f5640', 0.22);
    c.fillRect(x + 7, g.bounds.y0 - 6, 4, g.bounds.y1 - g.bounds.y0 + 12);
    return;
  }
  c.fillStyle = 'rgba(20,16,12,0.13)';
  c.beginPath();
  c.ellipse(g.hip.x + g.a.bl * 0.1, y, g.a.bl * 0.95, Math.max(1.5, g.a.lt * 1.1), 0, 0, Math.PI * 2);
  c.fill();
}

function drawWater(dc: DC, wy: number): void {
  const { c, g } = dc;
  const w = g.a.bl * 1.45;
  c.save();
  c.fillStyle = 'rgba(60,120,150,0.30)';
  c.beginPath();
  c.ellipse(0, wy + 1, w, 3.4, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.7)';
  c.lineWidth = 0.9;
  c.lineCap = 'round';
  const wob = dc.t === undefined ? 0 : Math.sin(dc.t * 2) * 2;
  c.beginPath();
  c.moveTo(-w, wy + 0.5);
  c.quadraticCurveTo(-w * 0.5, wy - 1.2, -w * 0.15 + wob, wy + 0.5);
  c.moveTo(w * 0.2 + wob, wy + 0.6);
  c.quadraticCurveTo(w * 0.6, wy - 1.2, w, wy + 0.6);
  c.stroke();
  c.restore();
}

function drawPerched(dc: DC): void {
  const { c, g } = dc;
  drawLegs(dc, true);
  c.save();
  c.rotate(g.rot);
  drawTail(dc);
  drawBody(dc);
  drawFoldedWing(dc);
  drawHead(dc);
  c.restore();
  drawLegs(dc, false);
}

function drawSwimming(dc: DC): void {
  const { c, g } = dc;
  const wy = g.a.bh * 0.38;
  c.save();
  c.beginPath();
  c.rect(-200, -200, 400, 200 + wy);
  c.clip();
  c.rotate(g.rot);
  drawTail(dc);
  drawBody(dc);
  drawFoldedWing(dc);
  drawHead(dc);
  c.restore();
  drawWater(dc, wy);
}

function drawFlying(dc: DC): void {
  const { c, g } = dc;
  c.save();
  c.rotate(g.rot);
  drawFlyWing(dc, true);
  c.restore();
  drawLegs(dc, true);
  c.save();
  c.rotate(g.rot);
  drawTail(dc);
  drawBody(dc);
  drawHead(dc);
  c.restore();
  drawLegs(dc, false);
  c.save();
  c.rotate(g.rot);
  drawFlyWing(dc, false);
  c.restore();
}

export function drawBird(ctx: CanvasRenderingContext2D, look: BirdLook, x: number, y: number, size: number, t?: number): void {
  const g = geometry(look);
  const px = Math.abs(size);
  const k = (px / 100) * g.scale;
  const dc: DC = { c: ctx, g, t, fine: px >= 56 };
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size < 0 ? -k : k, k);
  ctx.translate(-g.cx, -g.cy);
  ctx.lineJoin = 'round';
  if (g.pose !== 'fly' && g.pose !== 'swim') drawGround(dc);
  const bob = t === undefined ? 0 : Math.sin(t * 2.4) * 0.35;
  ctx.translate(0, g.pose === 'fly' ? Math.sin((t ?? 0) * 9) * 1.2 : bob);
  if (g.pose === 'fly') drawFlying(dc);
  else if (g.pose === 'swim') drawSwimming(dc);
  else drawPerched(dc);
  ctx.restore();
}
