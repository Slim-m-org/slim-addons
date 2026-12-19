// SPDX-License-Identifier: MIT
import { type Box, cloud, rng, ridge, sky } from './habitat-util.ts';
import type { HabitatKind } from './types.ts';

function tree(c: CanvasRenderingContext2D, x: number, base: number, h: number, w: number, col: string, round: boolean): void {
  c.fillStyle = col;
  c.beginPath();
  if (round) {
    c.ellipse(x, base - h * 0.62, w * 0.5, h * 0.4, 0, 0, Math.PI * 2);
    c.ellipse(x - w * 0.22, base - h * 0.42, w * 0.34, h * 0.3, 0, 0, Math.PI * 2);
    c.ellipse(x + w * 0.24, base - h * 0.44, w * 0.32, h * 0.28, 0, 0, Math.PI * 2);
  } else {
    c.moveTo(x, base - h);
    c.lineTo(x + w * 0.5, base - h * 0.15);
    c.lineTo(x - w * 0.5, base - h * 0.15);
  }
  c.fill();
  c.fillRect(x - w * 0.04, base - h * 0.3, w * 0.08, h * 0.3);
}

function forest(c: CanvasRenderingContext2D, b: Box, t: number): void {
  const r = rng(11);
  sky(c, b, '#cfe3d2', '#eef2d8');
  for (let i = 0; i < 9; i++) tree(c, b.x + (i + r() * 0.5) * (b.w / 8), b.y + b.h * 0.66, b.h * (0.45 + r() * 0.15), b.w * 0.16, '#a9c7a2', i % 2 === 0);
  for (let i = 0; i < 7; i++) tree(c, b.x + (i + r() * 0.6) * (b.w / 6.5), b.y + b.h * 0.76, b.h * (0.55 + r() * 0.18), b.w * 0.2, '#6f9d72', i % 3 === 0);
  c.fillStyle = 'rgba(255,248,214,0.22)';
  for (const k of [0.18, 0.46, 0.74]) {
    c.beginPath();
    c.moveTo(b.x + b.w * k, b.y);
    c.lineTo(b.x + b.w * (k + 0.07), b.y);
    c.lineTo(b.x + b.w * (k - 0.06), b.y + b.h);
    c.lineTo(b.x + b.w * (k - 0.13), b.y + b.h);
    c.fill();
  }
  c.fillStyle = '#4c7a56';
  c.fillRect(b.x, b.y + b.h * 0.84, b.w, b.h * 0.16);
  for (const [k, wd] of [[0.06, 0.05], [0.93, 0.06]] as const) {
    c.fillStyle = '#5b4636';
    c.fillRect(b.x + b.w * (k - wd / 2), b.y, b.w * wd, b.h);
    c.fillStyle = '#463627';
    c.fillRect(b.x + b.w * (k + wd * 0.1), b.y, b.w * wd * 0.4, b.h);
  }
  c.fillStyle = '#3d6a48';
  for (let i = 0; i < 26; i++) c.fillRect(b.x + r() * b.w, b.y + b.h * (0.86 + r() * 0.12), b.w * 0.012, b.h * 0.012);
  const leaf = ['#d9a441', '#c4663a', '#e2c15a'];
  for (let i = 0; i < 7; i++) {
    const ph = r() * 6;
    const lx = b.x + ((r() + t * 0.02 * (1 + i * 0.1)) % 1) * b.w;
    const ly = b.y + ((r() * 0.7 + t * 0.05) % 1) * b.h * 0.85;
    c.fillStyle = leaf[i % 3];
    c.beginPath();
    c.ellipse(lx + Math.sin(t * 1.5 + ph) * 3, ly, b.w * 0.012, b.w * 0.007, ph, 0, Math.PI * 2);
    c.fill();
  }
}

function wetland(c: CanvasRenderingContext2D, b: Box, t: number): void {
  const r = rng(23);
  sky(c, b, '#dbe9ec', '#f3efdc');
  cloud(c, b.x + b.w * (0.25 + 0.02 * Math.sin(t * 0.3)), b.y + b.h * 0.16, b.w * 0.1, '#ffffff');
  ridge(c, b, 0.52, 0.04, 5, '#9fb9a4');
  const wy = b.y + b.h * 0.56;
  c.fillStyle = '#8fb4bd';
  c.fillRect(b.x, wy, b.w, b.h * 0.44);
  c.strokeStyle = 'rgba(255,255,255,0.55)';
  c.lineWidth = Math.max(1, b.h * 0.006);
  for (let i = 0; i < 9; i++) {
    const yy = wy + b.h * (0.04 + i * 0.045);
    const xx = b.x + b.w * r() * 0.8 + Math.sin(t + i) * 3;
    c.beginPath();
    c.moveTo(xx, yy);
    c.lineTo(xx + b.w * 0.14, yy);
    c.stroke();
  }
  c.fillStyle = '#6f9a5c';
  for (const [k, yy] of [[0.35, 0.78], [0.62, 0.7], [0.8, 0.86]] as const) {
    c.beginPath();
    c.ellipse(b.x + b.w * k, b.y + b.h * yy, b.w * 0.05, b.h * 0.018, 0, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i < 26; i++) {
    const side = i % 2 === 0;
    const x0 = b.x + (side ? r() * 0.22 : 0.78 + r() * 0.22) * b.w;
    const hgt = b.h * (0.34 + r() * 0.3);
    const sway = Math.sin(t * 1.2 + i) * b.w * 0.006;
    c.strokeStyle = i % 3 ? '#7c9a52' : '#a1a85a';
    c.lineWidth = Math.max(1.2, b.w * 0.005);
    c.beginPath();
    c.moveTo(x0, b.y + b.h);
    c.quadraticCurveTo(x0 + sway, b.y + b.h - hgt * 0.6, x0 + sway * 2 + (side ? 6 : -6), b.y + b.h - hgt);
    c.stroke();
    if (i % 5 === 0) {
      c.fillStyle = '#6a4a32';
      c.fillRect(x0 + sway * 2 - b.w * 0.006 + (side ? 6 : -6), b.y + b.h - hgt - b.h * 0.07, b.w * 0.012, b.h * 0.08);
    }
  }
}

function grassland(c: CanvasRenderingContext2D, b: Box, t: number): void {
  const r = rng(37);
  sky(c, b, '#cfe0ee', '#f4eddd');
  cloud(c, b.x + b.w * (0.3 + 0.03 * Math.sin(t * 0.25)), b.y + b.h * 0.2, b.w * 0.13, '#ffffff');
  cloud(c, b.x + b.w * 0.74, b.y + b.h * 0.12, b.w * 0.08, '#fdfcf8');
  ridge(c, b, 0.6, 0.07, 3, '#b6c49a');
  ridge(c, b, 0.7, 0.06, 8, '#97ad6f');
  ridge(c, b, 0.82, 0.05, 13, '#7e9a57');
  for (let i = 0; i < 18; i++) {
    c.fillStyle = i % 3 ? '#e0c43c' : '#a07ab0';
    c.beginPath();
    c.arc(b.x + r() * b.w, b.y + b.h * (0.72 + r() * 0.2), b.w * 0.006, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = '#5d7e3e';
  c.lineWidth = Math.max(1, b.w * 0.004);
  for (let i = 0; i < 60; i++) {
    const gx = b.x + r() * b.w;
    const gy = b.y + b.h * (0.86 + r() * 0.14);
    const sway = Math.sin(t * 1.6 + i * 0.7) * b.w * 0.006;
    c.beginPath();
    c.moveTo(gx, gy);
    c.quadraticCurveTo(gx + sway * 0.4, gy - b.h * 0.04, gx + sway, gy - b.h * 0.08);
    c.stroke();
  }
}

function coast(c: CanvasRenderingContext2D, b: Box, t: number): void {
  const r = rng(41);
  sky(c, b, '#d4e6f0', '#f6f0e2');
  cloud(c, b.x + b.w * (0.62 + 0.03 * Math.sin(t * 0.3)), b.y + b.h * 0.15, b.w * 0.11, '#ffffff');
  const sy = b.y + b.h * 0.5;
  c.fillStyle = '#6fa3b8';
  c.fillRect(b.x, sy, b.w, b.h * 0.3);
  c.fillStyle = '#5d92aa';
  c.fillRect(b.x, sy + b.h * 0.13, b.w, b.h * 0.17);
  c.strokeStyle = 'rgba(255,255,255,0.7)';
  c.lineWidth = Math.max(1, b.h * 0.007);
  for (let i = 0; i < 12; i++) {
    const yy = sy + b.h * (0.03 + r() * 0.24);
    const xx = b.x + ((r() + t * 0.01 * (1 + i * 0.05)) % 1) * b.w;
    c.beginPath();
    c.moveTo(xx, yy);
    c.quadraticCurveTo(xx + b.w * 0.03, yy - b.h * 0.012, xx + b.w * 0.06, yy);
    c.stroke();
  }
  c.fillStyle = '#e6d6aa';
  c.beginPath();
  c.moveTo(b.x, b.y + b.h * 0.86);
  c.quadraticCurveTo(b.x + b.w * 0.5, b.y + b.h * 0.76, b.x + b.w, b.y + b.h * 0.84);
  c.lineTo(b.x + b.w, b.y + b.h);
  c.lineTo(b.x, b.y + b.h);
  c.fill();
  c.fillStyle = '#7d8590';
  c.beginPath();
  c.moveTo(b.x, b.y + b.h * 0.2);
  c.lineTo(b.x + b.w * 0.16, b.y + b.h * 0.26);
  c.lineTo(b.x + b.w * 0.24, b.y + b.h * 0.62);
  c.lineTo(b.x + b.w * 0.32, b.y + b.h * 0.9);
  c.lineTo(b.x, b.y + b.h);
  c.fill();
  c.fillStyle = '#5e656f';
  c.beginPath();
  c.moveTo(b.x + b.w * 0.16, b.y + b.h * 0.26);
  c.lineTo(b.x + b.w * 0.24, b.y + b.h * 0.62);
  c.lineTo(b.x + b.w * 0.2, b.y + b.h * 0.4);
  c.fill();
  c.save();
  c.beginPath();
  c.moveTo(b.x, b.y + b.h * 0.2);
  c.lineTo(b.x + b.w * 0.16, b.y + b.h * 0.26);
  c.lineTo(b.x + b.w * 0.24, b.y + b.h * 0.62);
  c.lineTo(b.x, b.y + b.h);
  c.clip();
  c.fillStyle = '#7fa05a';
  c.fillRect(b.x, b.y + b.h * 0.2, b.w * 0.2, b.h * 0.07);
  c.restore();
  c.fillStyle = '#9a8f80';
  for (const [k, s] of [[0.82, 0.05], [0.9, 0.035]] as const) {
    c.beginPath();
    c.ellipse(b.x + b.w * k, b.y + b.h * 0.9, b.w * s, b.h * 0.035, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.beginPath();
  c.moveTo(b.x + b.w * 0.3, sy + b.h * 0.3);
  for (let i = 0; i <= 10; i++) c.lineTo(b.x + b.w * (0.3 + i * 0.07), sy + b.h * (0.3 + Math.sin(i * 1.6 + t) * 0.008));
  c.lineTo(b.x + b.w, sy + b.h * 0.33);
  c.lineTo(b.x + b.w * 0.3, sy + b.h * 0.33);
  c.fill();
}

function snowCaps(c: CanvasRenderingContext2D, b: Box, pts: Array<[number, number]>): void {
  c.save();
  c.beginPath();
  c.moveTo(b.x, b.y + b.h);
  for (const [px, py] of pts) c.lineTo(px, py);
  c.lineTo(b.x + b.w, b.y + b.h);
  c.closePath();
  c.clip();
  c.fillStyle = '#f6f8fb';
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i];
    if (py > pts[i - 1][1] || py > pts[i + 1][1] || py > b.y + b.h * 0.42) continue;
    const drop = b.h * 0.12;
    c.beginPath();
    c.moveTo(px - b.w * 0.09, py + drop * 1.6);
    c.lineTo(px - b.w * 0.03, py + drop * 0.9);
    c.lineTo(px - b.w * 0.015, py + drop * 1.25);
    c.lineTo(px + b.w * 0.01, py + drop * 0.8);
    c.lineTo(px + b.w * 0.035, py + drop * 1.3);
    c.lineTo(px + b.w * 0.09, py + drop * 1.6);
    c.lineTo(px + b.w * 0.09, py - 4);
    c.lineTo(px - b.w * 0.09, py - 4);
    c.closePath();
    c.fill();
  }
  c.restore();
}

function mountain(c: CanvasRenderingContext2D, b: Box, t: number): void {
  const r = rng(53);
  sky(c, b, '#c9d9ea', '#eef0ee');
  cloud(c, b.x + b.w * (0.7 + 0.03 * Math.sin(t * 0.3)), b.y + b.h * 0.14, b.w * 0.1, '#ffffff');
  const peaks = ridge(c, b, 0.5, 0.3, 17, '#a9b8cc', 1);
  snowCaps(c, b, peaks);
  ridge(c, b, 0.68, 0.16, 29, '#7e8ea6', 1);
  ridge(c, b, 0.84, 0.08, 31, '#5f6b7c', 0.8);
  c.fillStyle = '#464e5a';
  c.beginPath();
  c.moveTo(b.x, b.y + b.h);
  c.lineTo(b.x, b.y + b.h * 0.88);
  c.lineTo(b.x + b.w * 0.2, b.y + b.h * 0.84);
  c.lineTo(b.x + b.w * 0.38, b.y + b.h * 0.9);
  c.lineTo(b.x + b.w * 0.7, b.y + b.h * 0.86);
  c.lineTo(b.x + b.w, b.y + b.h * 0.9);
  c.lineTo(b.x + b.w, b.y + b.h);
  c.fill();
  c.fillStyle = '#7a8a58';
  for (let i = 0; i < 12; i++) c.fillRect(b.x + r() * b.w, b.y + b.h * (0.93 + r() * 0.05), b.w * 0.02, b.h * 0.012);
}

const DRAW: Record<HabitatKind, (c: CanvasRenderingContext2D, b: Box, t: number) => void> = { forest, wetland, grassland, coast, mountain };

export function drawHabitat(ctx: CanvasRenderingContext2D, kind: HabitatKind, x: number, y: number, w: number, h: number, t = 0): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  DRAW[kind](ctx, { x, y, w, h }, t);
  ctx.restore();
}
