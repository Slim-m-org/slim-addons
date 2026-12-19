// SPDX-License-Identifier: MIT
import { darken } from './color.ts';
import { type DC, line } from './draw-util.ts';
import type { Pt } from './geometry.ts';
import type { Shape } from './types.ts';

const WEBBED: ReadonlySet<Shape> = new Set(['duck', 'goose', 'swan', 'gull', 'tern', 'cormorant', 'pelican', 'flamingo', 'penguin']);

function foot(dc: DC, p: Pt, col: string): void {
  const { c, g } = dc;
  const lt = g.a.lt;
  const toes = lt * 3.4;
  c.strokeStyle = col;
  c.lineWidth = lt * 0.85;
  c.lineCap = 'round';
  if (WEBBED.has(g.look.shape)) {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(p.x - lt, p.y - lt * 0.3);
    c.lineTo(p.x + toes * 1.5, p.y + lt * 0.2);
    c.lineTo(p.x + toes * 0.9, p.y + lt * 1.4);
    c.lineTo(p.x - lt * 0.6, p.y + lt * 0.7);
    c.closePath();
    c.fill();
    return;
  }
  line(c, p, { x: p.x + toes, y: p.y + lt * 0.2 });
  line(c, p, { x: p.x + toes * 0.8, y: p.y + lt * 0.9 });
  line(c, p, { x: p.x - toes * 0.55, y: p.y + lt * 0.15 });
}

function leg(dc: DC, hip: Pt, ft: Pt, col: string): void {
  const { c, g } = dc;
  const lt = g.a.lt;
  c.strokeStyle = col;
  c.lineWidth = lt;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(hip.x, hip.y);
  const wade = g.a.lg > 40;
  if (wade) c.quadraticCurveTo((hip.x + ft.x) / 2 - lt * 1.4, (hip.y + ft.y) / 2, ft.x, ft.y);
  else c.lineTo(ft.x, ft.y);
  c.stroke();
  foot(dc, ft, col);
}

export function drawLegs(dc: DC, far: boolean): void {
  const { g } = dc;
  const col = g.look.legs?.c ?? '#6c5b4e';
  const idx = far ? 1 : 0;
  const c = far ? darken(col, 0.3) : col;
  const hip = { x: g.hip.x - (far ? 5 : 0), y: g.hip.y };
  if (g.pose === 'fly') {
    const len = g.legLen;
    const k = g.a.lg > 40 ? 1.1 : 0.55;
    const end = { x: hip.x - len * k, y: hip.y + len * 0.1 + (far ? 1.5 : 0) };
    dc.c.strokeStyle = c;
    dc.c.lineWidth = g.a.lt;
    dc.c.lineCap = 'round';
    line(dc.c, hip, end);
    return;
  }
  if (g.pose === 'cling') {
    const top = { x: g.trunk - 4, y: hip.y + idx * 4 };
    const ft = { x: g.trunk + 1, y: hip.y + 2 + idx * 4 };
    dc.c.strokeStyle = c;
    dc.c.lineWidth = g.a.lt;
    dc.c.lineCap = 'round';
    line(dc.c, top, ft);
    line(dc.c, ft, { x: ft.x + 1.5, y: ft.y - g.a.lt * 2 });
    line(dc.c, ft, { x: ft.x + 1.5, y: ft.y + g.a.lt * 1.4 });
    return;
  }
  leg(dc, hip, g.feet[idx], c);
}
