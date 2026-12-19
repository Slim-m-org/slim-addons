// SPDX-License-Identifier: MIT
import { darken } from './color.ts';
import { drawBeak } from './draw-beak.ts';
import { type DC, markOf } from './draw-util.ts';

function headClip(dc: DC): Path2D {
  const hr = dc.g.a.hr;
  const p = new Path2D();
  p.ellipse(0, 0, hr * 1.04, hr, 0, 0, Math.PI * 2);
  return p;
}

function drawCrest(dc: DC): void {
  const { c, g } = dc;
  const cr = g.look.crest;
  if (!cr || cr.kind === 'none') return;
  const hr = g.a.hr;
  c.fillStyle = cr.c ?? g.look.head;
  c.beginPath();
  if (cr.kind === 'point') {
    c.moveTo(hr * 0.35, -hr * 0.8);
    c.quadraticCurveTo(-hr * 0.6, -hr * 2.1, -hr * 1.5, -hr * 1.55);
    c.quadraticCurveTo(-hr * 0.9, -hr * 0.9, -hr * 0.8, -hr * 0.2);
  } else if (cr.kind === 'tuft') {
    c.moveTo(hr * 0.15, -hr * 0.9);
    c.quadraticCurveTo(-hr * 0.2, -hr * 1.55, -hr * 0.65, -hr * 1.4);
    c.quadraticCurveTo(-hr * 0.5, -hr * 1.1, -hr * 0.9, -hr * 0.9);
    c.lineTo(-hr * 0.6, -hr * 0.3);
  } else if (cr.kind === 'plume') {
    c.moveTo(hr * 0.1, -hr * 0.95);
    c.quadraticCurveTo(-hr * 1.2, -hr * 1.5, -hr * 2.5, -hr * 0.7);
    c.quadraticCurveTo(-hr * 1.3, -hr * 0.95, -hr * 0.8, -hr * 0.25);
  } else if (cr.kind === 'ear') {
    c.moveTo(hr * 0.15, -hr * 0.85);
    c.lineTo(hr * 0.05, -hr * 1.75);
    c.lineTo(-hr * 0.55, -hr * 0.9);
  } else if (cr.kind === 'topknot') {
    c.moveTo(hr * 0.2, -hr * 0.9);
    c.quadraticCurveTo(hr * 0.3, -hr * 2, hr * 0.95, -hr * 1.7);
    c.quadraticCurveTo(hr * 0.5, -hr * 1.55, hr * 0.5, -hr * 0.8);
  } else if (cr.kind === 'fan') {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI * 0.5 - 0.9 + i * 0.45;
      c.moveTo(-hr * 0.1, -hr * 0.7);
      c.lineTo(Math.cos(a - 0.12) * hr * 1.9, -hr * 0.5 + Math.sin(a - 0.12) * hr * 1.9);
      c.lineTo(Math.cos(a + 0.12) * hr * 1.9, -hr * 0.5 + Math.sin(a + 0.12) * hr * 1.9);
    }
  } else {
    c.ellipse(-hr * 0.2, hr * 0.8, hr * 1.1, hr * 0.5, 0, 0, Math.PI * 2);
  }
  c.closePath();
  c.fill();
}

function drawHeadMarks(dc: DC): void {
  const { c, g } = dc;
  const hr = g.a.hr;
  const ey = -hr * 0.14;
  c.save();
  c.clip(headClip(dc));
  const fd = markOf(g, 'facedisc');
  if (fd) {
    c.fillStyle = fd.c;
    c.beginPath();
    c.ellipse(hr * 0.12, hr * 0.05, hr * 0.98, hr * 0.96, 0, 0, Math.PI * 2);
    c.fill();
    if (fd.c2) {
      c.strokeStyle = fd.c2;
      c.lineWidth = hr * 0.09;
      c.stroke();
    }
  }
  const cap = markOf(g, 'cap');
  if (cap) {
    const yb = hr * (-0.8 + 1.1 * (cap.h ?? 0.45));
    c.fillStyle = cap.c;
    c.beginPath();
    c.moveTo(-hr * 2, -hr * 2);
    c.lineTo(hr * 2, -hr * 2);
    c.lineTo(hr * 2, yb + hr * 0.15);
    c.quadraticCurveTo(0, yb - hr * 0.2, -hr * 2, yb + hr * 0.2);
    c.closePath();
    c.fill();
  }
  const cheek = markOf(g, 'cheek');
  if (cheek) {
    c.fillStyle = cheek.c;
    c.beginPath();
    c.ellipse(-hr * 0.12, hr * 0.38, hr * 0.5, hr * 0.32, 0, 0, Math.PI * 2);
    c.fill();
  }
  const lore = markOf(g, 'lore');
  if (lore) {
    c.fillStyle = lore.c;
    c.beginPath();
    c.ellipse(hr * 0.7, hr * 0.0, hr * 0.42, hr * 0.34, 0, 0, Math.PI * 2);
    c.fill();
  }
  const bib = markOf(g, 'bib');
  if (bib) {
    c.fillStyle = bib.c;
    c.beginPath();
    c.ellipse(hr * 0.35, hr * 0.92, hr * 0.62, hr * 0.5, 0, 0, Math.PI * 2);
    c.fill();
  }
  const mask = markOf(g, 'mask');
  if (mask) {
    c.fillStyle = mask.c;
    c.beginPath();
    c.ellipse(hr * 0.42, ey + hr * 0.02, hr * 0.9, hr * 0.3, 0, 0, Math.PI * 2);
    c.fill();
  }
  const eyeline = markOf(g, 'eyeline');
  if (eyeline) {
    c.strokeStyle = eyeline.c;
    c.lineWidth = hr * 0.17;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(hr * 0.95, hr * 0.06);
    c.lineTo(-hr * 0.8, ey - hr * 0.02);
    c.stroke();
  }
  const stripe = markOf(g, 'stripe');
  if (stripe) {
    c.strokeStyle = stripe.c;
    c.lineWidth = hr * 0.17;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(hr * 0.9, -hr * 0.34);
    c.quadraticCurveTo(hr * 0.1, -hr * 0.52, -hr * 0.9, -hr * 0.36);
    c.stroke();
  }
  c.restore();
}

function drawEye(dc: DC): void {
  const { c, g, t } = dc;
  const hr = g.a.hr;
  const r = hr * g.a.eyeR;
  const ex = hr * 0.4;
  const ey = -hr * 0.14;
  const ring = markOf(g, 'eyering');
  if (ring) {
    c.fillStyle = ring.c;
    c.beginPath();
    c.arc(ex, ey, r * 1.65, 0, Math.PI * 2);
    c.fill();
  }
  const blink = t !== undefined && t % 4.3 > 4.17;
  const col = g.look.eye ?? '#1d1612';
  if (blink) {
    c.strokeStyle = darken(g.look.head, 0.6);
    c.lineWidth = Math.max(0.5, r * 0.45);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(ex - r, ey);
    c.quadraticCurveTo(ex, ey + r * 0.5, ex + r, ey);
    c.stroke();
    return;
  }
  c.fillStyle = col;
  c.beginPath();
  c.arc(ex, ey, r, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#fffdf6';
  c.beginPath();
  c.arc(ex + r * 0.32, ey - r * 0.34, Math.max(0.5, r * 0.3), 0, Math.PI * 2);
  c.fill();
}

function drawNeckPatch(dc: DC): void {
  const { c, g } = dc;
  const col = markOf(g, 'collar');
  if (!col || g.a.nk >= 14) return;
  const hr = g.a.hr;
  c.fillStyle = col.c;
  c.beginPath();
  c.ellipse(-hr * 0.4, hr * 0.7, hr * 0.78, hr * 0.46, 0.25, 0, Math.PI * 2);
  c.fill();
}

export function drawHead(dc: DC): void {
  const { c, g, t } = dc;
  const hr = g.a.hr;
  c.save();
  c.translate(g.head.x, g.head.y);
  const look = t === undefined ? 0 : Math.sin(t * 1.3) * 0.045 + Math.sin(t * 0.37) * 0.03;
  c.rotate(g.headRot + look);
  const crestBehind = g.look.crest?.kind === 'ruff';
  if (crestBehind) drawCrest(dc);
  drawBeak(dc, hr * 0.8, hr * 0.06);
  c.fillStyle = g.look.head;
  c.beginPath();
  c.ellipse(0, 0, hr * 1.04, hr, 0, 0, Math.PI * 2);
  c.fill();
  if (!crestBehind) drawCrest(dc);
  drawHeadMarks(dc);
  drawNeckPatch(dc);
  drawEye(dc);
  c.restore();
}
