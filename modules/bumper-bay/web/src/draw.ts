import * as C from './consts.ts';
import { lifeK } from './fx.ts';
import type { Fx } from './fx.ts';
import { radiusOf } from './sim.ts';
import type { Boat, Pad, Pickup } from './sim.ts';

const cache = new Map<string, string>();

// A hex colour made lighter (f above 1) or darker (f below 1).
export function shade(hex: string, f: number): string {
  const key = `${hex}${f}`;
  let out = cache.get(key);
  if (out) return out;
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number): number => Math.max(0, Math.min(255, Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f)));
  out = `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
  cache.set(key, out);
  return out;
}

export interface Cam { cx: number; cy: number; s: number }

const BMP_SCALE = 30;
const BMP_HALF = C.R0 + 2.2;

function layer(draw: (g: CanvasRenderingContext2D, cam: Cam) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(BMP_HALF * 2 * BMP_SCALE);
  const g = c.getContext('2d')!;
  draw(g, { cx: c.width / 2, cy: c.height / 2, s: BMP_SCALE });
  return c;
}

// The parts of the pond that never change are drawn once, in world units, and only blitted afterwards.
export class Pond {
  private rim: HTMLCanvasElement | null = null;
  private swirl: HTMLCanvasElement | null = null;
  private water: HTMLCanvasElement | null = null;

  private build(): void {
    this.rim = layer((g, cam) => { drawRim(g, cam); drainBase(g, cam); });
    this.swirl = layer((g, cam) => drainSwirl(g, cam));
    this.water = layer((g, cam) => waterDisc(g, cam, C.R0));
  }

  private place(g: CanvasRenderingContext2D, bmp: HTMLCanvasElement, cam: Cam, angle = 0): void {
    const size = BMP_HALF * 2 * cam.s;
    if (angle === 0) {
      g.drawImage(bmp, cam.cx - size / 2, cam.cy - size / 2, size, size);
      return;
    }
    g.save();
    g.translate(cam.cx, cam.cy);
    g.rotate(angle);
    g.drawImage(bmp, -size / 2, -size / 2, size, size);
    g.restore();
  }

  draw(g: CanvasRenderingContext2D, cam: Cam, ring: number, t: number, shrinking: boolean, ahead: number): void {
    if (!this.rim) this.build();
    const { cx, cy, s } = cam;
    this.place(g, this.rim!, cam);
    if (ring < C.R0 - 0.05) this.place(g, this.swirl!, cam, t * 0.35);
    const r = Math.max(0.1, ring) * s;
    g.save();
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.clip();
    this.place(g, this.water!, cam);
    caustics(g, cam, ring, t);
    g.restore();
    edgeFoam(g, cam, ring, t, shrinking);
    if (ahead > 0.5 && ahead < ring - 0.2) aheadRing(g, cam, ahead, t);
  }
}

function aheadRing(g: CanvasRenderingContext2D, cam: Cam, ahead: number, t: number): void {
  const { cx, cy, s } = cam;
  g.save();
  g.setLineDash([s * 0.5, s * 0.6]);
  g.lineDashOffset = -t * s * 0.6;
  g.strokeStyle = 'rgba(255,255,255,0.32)';
  g.lineWidth = Math.max(1.5, s * 0.08);
  g.beginPath();
  g.arc(cx, cy, ahead * s, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

function drawRim(g: CanvasRenderingContext2D, cam: Cam): void {
  const { cx, cy, s } = cam;
  const rim = g.createRadialGradient(cx, cy, C.R0 * s, cx, cy, (C.R0 + 1.7) * s);
  rim.addColorStop(0, '#6f5f49');
  rim.addColorStop(0.45, '#b49d7a');
  rim.addColorStop(1, '#7c6a52');
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.arc(cx + 0.25 * s, cy + 0.45 * s, (C.R0 + 1.7) * s, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rim;
  g.beginPath();
  g.arc(cx, cy, (C.R0 + 1.7) * s, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.lineWidth = Math.max(1, s * 0.07);
  g.beginPath();
  g.arc(cx, cy, (C.R0 + 1.5) * s, 0, Math.PI * 2);
  g.stroke();
}

function waterDisc(g: CanvasRenderingContext2D, cam: Cam, ring: number): void {
  const { cx, cy, s } = cam;
  const w = g.createRadialGradient(cx - ring * 0.25 * s, cy - ring * 0.3 * s, 0, cx, cy, Math.max(1, ring * s));
  w.addColorStop(0, '#4fe0da');
  w.addColorStop(0.55, '#21a8cc');
  w.addColorStop(1, '#1479b3');
  g.fillStyle = w;
  g.beginPath();
  g.arc(cx, cy, Math.max(0.1, ring * s), 0, Math.PI * 2);
  g.fill();
}

function drainBase(g: CanvasRenderingContext2D, cam: Cam): void {
  const { cx, cy, s } = cam;
  const d = g.createRadialGradient(cx, cy, 0, cx, cy, C.R0 * s);
  d.addColorStop(0, '#02060d');
  d.addColorStop(1, '#0a2238');
  g.fillStyle = d;
  g.beginPath();
  g.arc(cx, cy, C.R0 * s, 0, Math.PI * 2);
  g.fill();
}

function drainSwirl(g: CanvasRenderingContext2D, cam: Cam): void {
  const { cx, cy, s } = cam;
  g.strokeStyle = 'rgba(120,190,230,0.13)';
  g.lineWidth = Math.max(1, s * 0.12);
  for (let k = 0; k < 7; k++) {
    g.beginPath();
    const turn = k * 0.9;
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const rr = C.R0 * (1 - u * 0.92) * s;
      const a = turn + u * 4.4;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
  }
}

function caustics(g: CanvasRenderingContext2D, cam: Cam, ring: number, t: number): void {
  const { cx, cy, s } = cam;
  g.strokeStyle = 'rgba(255,255,255,0.07)';
  g.lineWidth = Math.max(1, s * 0.1);
  for (let k = 1; k <= 6; k++) {
    g.beginPath();
    g.arc(cx, cy, ring * s * (k / 6.4 + Math.sin(t * 0.6 + k) * 0.015), 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let k = 0; k < 10; k++) {
    const a = k * 2.399 + t * 0.12;
    const r = ring * (0.12 + ((k * 0.37) % 0.8)) * s;
    g.beginPath();
    g.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a * 1.1) * r, s * (0.9 + Math.sin(t + k) * 0.25), s * 0.45, a, 0, Math.PI * 2);
    g.fill();
  }
}

function edgeFoam(g: CanvasRenderingContext2D, cam: Cam, ring: number, t: number, shrinking: boolean): void {
  const { cx, cy, s } = cam;
  const r = Math.max(0.1, ring) * s;
  if (shrinking) {
    g.strokeStyle = `rgba(255,120,90,${0.28 + Math.sin(t * 6) * 0.1})`;
    g.lineWidth = Math.max(3, s * 0.7);
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = 'rgba(235,251,255,0.9)';
  g.lineWidth = Math.max(2, s * 0.22);
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = 'rgba(235,251,255,0.35)';
  g.lineWidth = Math.max(1, s * 0.09);
  g.beginPath();
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const rr = r - s * (0.3 + Math.sin(a * 9 + t * 2.4) * 0.07);
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.stroke();
}

export function drawPad(g: CanvasRenderingContext2D, cam: Cam, p: Pad, t: number): void {
  const { cx, cy, s } = cam;
  const fade = p.age > C.PAD_LIFE - 2 ? (Math.sin(t * 18) > 0 ? 1 : 0.35) : 1;
  const x = cx + p.x * s;
  const y = cy + p.y * s;
  const r = C.PAD_R * s;
  g.save();
  g.globalAlpha = fade;
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, 'rgba(140,255,175,0.8)');
  grad.addColorStop(1, 'rgba(60,200,120,0.4)');
  g.fillStyle = grad;
  g.strokeStyle = COLOR_OF(p.owner);
  g.lineWidth = Math.max(2, s * 0.16);
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = Math.max(1.5, s * 0.12);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + t * 0.8;
    const push = (t * 1.6 + k * 0.17) % 1;
    const rr = r * (0.3 + push * 0.4);
    g.save();
    g.translate(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    g.rotate(a);
    g.globalAlpha = fade * (1 - push);
    g.beginPath();
    g.moveTo(-s * 0.18, -s * 0.22);
    g.lineTo(s * 0.12, 0);
    g.lineTo(-s * 0.18, s * 0.22);
    g.stroke();
    g.restore();
  }
  g.restore();
}

const COLOR_OF = (slot: number): string => C.COLORS[slot] ?? '#fff';

export function pickupIcon(g: CanvasRenderingContext2D, kind: number, r: number): void {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (kind === C.PICK_HEAVY) {
    g.fillStyle = '#5e6a7c';
    g.strokeStyle = '#2b3342';
    g.lineWidth = r * 0.12;
    g.beginPath();
    g.moveTo(-r * 0.5, r * 0.5);
    g.lineTo(-r * 0.32, -r * 0.1);
    g.lineTo(r * 0.32, -r * 0.1);
    g.lineTo(r * 0.5, r * 0.5);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(0, -r * 0.28, r * 0.2, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(-r * 0.3, 0, r * 0.12, r * 0.4);
  } else if (kind === C.PICK_MAGNET) {
    g.strokeStyle = '#ff5d5d';
    g.lineWidth = r * 0.3;
    g.beginPath();
    g.arc(0, r * 0.05, r * 0.42, Math.PI, 0, true);
    g.lineTo(r * 0.42, r * 0.38);
    g.moveTo(-r * 0.42, r * 0.05);
    g.lineTo(-r * 0.42, r * 0.38);
    g.stroke();
    g.fillStyle = '#eef3ff';
    g.fillRect(-r * 0.57, r * 0.3, r * 0.3, r * 0.22);
    g.fillRect(r * 0.27, r * 0.3, r * 0.3, r * 0.22);
  } else {
    g.strokeStyle = '#7dff9f';
    g.lineWidth = r * 0.17;
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      g.moveTo(-r * 0.42, r * (0.38 - k * 0.42));
      g.lineTo(0, r * (-0.02 - k * 0.42));
      g.lineTo(r * 0.42, r * (0.38 - k * 0.42));
      g.stroke();
    }
  }
  g.restore();
}

export function drawPickup(g: CanvasRenderingContext2D, cam: Cam, k: Pickup, t: number): void {
  const { cx, cy, s } = cam;
  const bob = Math.sin(t * 3 + k.id) * 0.1;
  const x = cx + k.x * s;
  const y = cy + (k.y + bob) * s;
  const r = C.PICKUP_R * s;
  const pop = Math.min(1, k.age * 4);
  const grow = 1 - (1 - pop) * (1 - pop);
  g.save();
  g.translate(x, y);
  g.scale(grow, grow);
  const halo = g.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 1.7);
  halo.addColorStop(0, 'rgba(255,243,168,0.5)');
  halo.addColorStop(1, 'rgba(255,243,168,0)');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(0, 0, r * 1.7, 0, Math.PI * 2);
  g.fill();
  const glass = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  glass.addColorStop(0, 'rgba(255,255,255,0.95)');
  glass.addColorStop(1, 'rgba(190,225,255,0.82)');
  g.fillStyle = glass;
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = Math.max(1.5, s * 0.09);
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  pickupIcon(g, k.kind, r * 1.25);
  g.restore();
}

export function drawBoat(g: CanvasRenderingContext2D, cam: Cam, b: Boat, fx: Fx, t: number, mine: boolean): void {
  const { cx, cy, s } = cam;
  const col = COLOR_OF(b.slot);
  const heavy = b.heavy > 0;
  const rad = radiusOf(b) * s;
  const sinkK = b.alive ? 0 : Math.min(1, b.sink / C.SINK_TIME);
  if (sinkK >= 1) return;
  const x = cx + b.x * s;
  const y = cy + b.y * s;
  g.save();
  g.translate(x, y);
  g.globalAlpha = 1 - sinkK * sinkK;
  if (sinkK > 0) {
    g.scale(1 - 0.75 * sinkK, 1 - 0.75 * sinkK);
    g.rotate(sinkK * 2.4);
  }
  g.fillStyle = 'rgba(2,20,40,0.28)';
  g.beginPath();
  g.ellipse(rad * 0.1, rad * 0.2, rad * 1.04, rad * 0.98, 0, 0, Math.PI * 2);
  g.fill();
  if (b.magnet > 0) magnetRings(g, s, t, b.magnet);
  if (b.dashT > 0) dashJet(g, rad, b.ang, b.dashT / C.DASH_TIME);
  const sq = fx.squash[b.slot];
  if (sq > 0.01) {
    const dir = Math.atan2(fx.squashY[b.slot] - b.y, fx.squashX[b.slot] - b.x);
    g.rotate(dir);
    g.scale(1 - 0.2 * sq, 1 + 0.14 * sq);
    g.rotate(-dir);
  }
  hull(g, rad, col, heavy, b.ang);
  pilot(g, rad, col, b.ang);
  if (b.alive && mine) pointer(g, rad, t);
  g.restore();
  if (b.alive && mine && b.dashCd > 0) cooldownArc(g, x, y, rad, 1 - b.dashCd / C.DASH_CD);
}

function hull(g: CanvasRenderingContext2D, rad: number, col: string, heavy: boolean, ang: number): void {
  const tube = heavy ? '#8995a8' : col;
  g.fillStyle = shade(tube, 0.62);
  g.beginPath();
  g.arc(0, 0, rad, 0, Math.PI * 2);
  g.fill();
  const segs = 12;
  g.lineWidth = rad * 0.24;
  g.lineCap = 'butt';
  for (let i = 0; i < segs; i++) {
    const a0 = ang + (i / segs) * Math.PI * 2;
    g.strokeStyle = i % 2 === 0 ? shade(tube, 1.15) : tube;
    g.beginPath();
    g.arc(0, 0, rad * 0.86, a0, a0 + (Math.PI * 2) / segs + 0.01);
    g.stroke();
  }
  if (heavy) {
    g.fillStyle = '#e8eef8';
    for (let i = 0; i < 8; i++) {
      const a = ang + (i / 8) * Math.PI * 2;
      g.beginPath();
      g.arc(Math.cos(a) * rad * 0.86, Math.sin(a) * rad * 0.86, rad * 0.06, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.strokeStyle = 'rgba(255,255,255,0.4)';
  g.lineWidth = rad * 0.07;
  g.beginPath();
  g.arc(0, 0, rad * 0.95, Math.PI * 1.05, Math.PI * 1.55);
  g.stroke();
  g.fillStyle = '#f6f0df';
  g.strokeStyle = shade(tube, 0.55);
  g.lineWidth = rad * 0.05;
  g.beginPath();
  g.arc(0, 0, rad * 0.62, 0, Math.PI * 2);
  g.fill();
  g.stroke();
}

function pilot(g: CanvasRenderingContext2D, rad: number, col: string, ang: number): void {
  g.fillStyle = shade(col, 1.25);
  g.strokeStyle = shade(col, 0.6);
  g.lineWidth = rad * 0.05;
  g.beginPath();
  g.arc(0, 0, rad * 0.36, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  const fx = Math.cos(ang);
  const fy = Math.sin(ang);
  for (const side of [-1, 1]) {
    const ex = fx * rad * 0.13 - fy * side * rad * 0.14;
    const ey = fy * rad * 0.13 + fx * side * rad * 0.14;
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(ex, ey, rad * 0.11, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1b2236';
    g.beginPath();
    g.arc(ex + fx * rad * 0.05, ey + fy * rad * 0.05, rad * 0.055, 0, Math.PI * 2);
    g.fill();
  }
}

function dashJet(g: CanvasRenderingContext2D, rad: number, ang: number, k: number): void {
  g.save();
  g.rotate(ang + Math.PI);
  const grad = g.createLinearGradient(rad * 0.4, 0, rad * 3.2, 0);
  grad.addColorStop(0, `rgba(255,255,255,${0.85 * k})`);
  grad.addColorStop(1, 'rgba(160,230,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(rad * 0.5, -rad * 0.7);
  g.lineTo(rad * 3.2, 0);
  g.lineTo(rad * 0.5, rad * 0.7);
  g.closePath();
  g.fill();
  g.restore();
}

function magnetRings(g: CanvasRenderingContext2D, s: number, t: number, left: number): void {
  g.save();
  const blink = left < 1.5 ? (Math.sin(t * 20) > 0 ? 1 : 0.3) : 1;
  g.strokeStyle = '#ff6b6b';
  g.lineWidth = Math.max(1.5, s * 0.1);
  for (let k = 0; k < 3; k++) {
    const u = (t * 0.9 + k / 3) % 1;
    g.globalAlpha = 0.5 * (1 - u) * blink;
    g.beginPath();
    g.arc(0, 0, (C.MAGNET_RANGE * (1 - u) + 1) * s, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

function pointer(g: CanvasRenderingContext2D, rad: number, t: number): void {
  g.fillStyle = '#ffffff';
  g.strokeStyle = 'rgba(0,20,40,0.6)';
  g.lineWidth = 2;
  const y = -rad * 1.55 - Math.sin(t * 5) * rad * 0.1;
  g.beginPath();
  g.moveTo(0, y + rad * 0.3);
  g.lineTo(-rad * 0.28, y - rad * 0.12);
  g.lineTo(rad * 0.28, y - rad * 0.12);
  g.closePath();
  g.fill();
  g.stroke();
}

function cooldownArc(g: CanvasRenderingContext2D, x: number, y: number, rad: number, k: number): void {
  g.save();
  g.lineWidth = Math.max(2, rad * 0.14);
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.beginPath();
  g.arc(x, y, rad * 1.18, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = '#fff';
  g.beginPath();
  g.arc(x, y, rad * 1.18, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
  g.stroke();
  g.restore();
}

export function drawFx(g: CanvasRenderingContext2D, cam: Cam, fx: Fx, under: boolean): void {
  const { cx, cy, s } = cam;
  for (const r of under ? fx.ripples : []) {
    const k = 1 - lifeK(r);
    g.strokeStyle = r.color;
    g.globalAlpha = (1 - k) * 0.6;
    g.lineWidth = Math.max(1.5, s * 0.12 * (1 - k));
    g.beginPath();
    g.arc(cx + r.x * s, cy + r.y * s, r.reach * k * s + s * 0.2, 0, Math.PI * 2);
    g.stroke();
  }
  for (const p of fx.particles) {
    if ((p.kind === 'foam' || p.kind === 'bubble') !== under) continue;
    const k = lifeK(p);
    g.globalAlpha = Math.min(1, k * 1.6) * (p.kind === 'foam' ? 0.7 : 1);
    g.fillStyle = p.color;
    const px = cx + p.x * s;
    const py = cy + p.y * s;
    if (p.kind === 'star') star(g, px, py, p.size * s * (1.3 - k * 0.5), k);
    else {
      const r = p.size * s * (p.kind === 'foam' ? 1.5 - k * 0.7 : 0.6 + k * 0.5);
      g.beginPath();
      g.arc(px, py, Math.max(0.6, r), 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, k: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(k * 0.6);
  g.fillStyle = '#fff3a8';
  g.strokeStyle = '#ff9a3c';
  g.lineWidth = Math.max(1.5, r * 0.12);
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = (i / 16) * Math.PI * 2;
    if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

export function drawLabel(g: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, color: string, alpha = 1): void {
  g.save();
  g.globalAlpha = alpha;
  g.font = `800 ${px}px "IBM Plex Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(3, px * 0.28);
  g.strokeStyle = 'rgba(4,18,36,0.85)';
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
  g.restore();
}
