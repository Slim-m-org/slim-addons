import * as C from './consts.ts';
import { lifeK } from './fx.ts';
import type { Fx } from './fx.ts';
import { pickupIcon } from './draw_items.ts';
import { radiusOf } from './sim.ts';
import type { Boat, Pad, Pickup } from './sim.ts';

const cache = new Map<string, string>();

// A hex colour made lighter (f above 1) or darker (f below 1).
export function shade(hex: string, f: number): string {
  const key = `${hex}${f}`;
  let out = cache.get(key);
  if (out) return out;
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = (v: number): number => Math.max(0, Math.min(255, Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f)));
  out = `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
  cache.set(key, out);
  return out;
}

export interface Cam { cx: number; cy: number; s: number }

const COLOR_OF = (slot: number): string => C.COLORS[slot] ?? '#fff';

export interface BoatLook { mine: boolean; mod: number; team: number; beacon: number }

// How many pixels per world unit of height a hopping boat is lifted, and how fast it swells with it.
export const LIFT = 1.55;

export function drawBoat(g: CanvasRenderingContext2D, cam: Cam, b: Boat, fx: Fx, t: number, look: BoatLook): void {
  const { cx, cy, s } = cam;
  const own = COLOR_OF(b.slot);
  const col = look.team >= 0 ? C.TEAM_COLORS[look.team] ?? own : own;
  const rad = radiusOf(b, look.mod) * s;
  const sinkK = b.alive ? 0 : Math.min(1, b.sink / C.SINK_TIME);
  if (sinkK >= 1) return;
  const x = cx + b.x * s;
  const y = cy + b.y * s;
  g.save();
  g.translate(x, y);
  g.globalAlpha = 1 - sinkK * sinkK;
  if (b.alive && look.mine) beacon(g, rad, t, look.beacon);
  shadow(g, rad, b.z);
  g.translate(0, -b.z * s * LIFT);
  const grow = 1 + b.z * 0.1;
  g.scale(grow, grow);
  if (sinkK > 0) {
    g.scale(1 - 0.75 * sinkK, 1 - 0.75 * sinkK);
    g.rotate(sinkK * 2.4);
  }
  if (b.turbo > 0) turboFlame(g, rad, b.ang, t);
  if (b.dashT > 0) dashJet(g, rad, b.ang, b.dashT / C.DASH_TIME);
  if (b.anchor > 0) anchorRipples(g, rad, t);
  const sq = fx.squash[b.slot];
  if (sq > 0.01) {
    const dir = Math.atan2(fx.squashY[b.slot] - b.y, fx.squashX[b.slot] - b.x);
    g.rotate(dir);
    g.scale(1 - 0.2 * sq, 1 + 0.14 * sq);
    g.rotate(-dir);
  }
  hull(g, rad, col, b.heavy > 0, b.ang);
  if (b.buoy > 0) buoyRing(g, rad, b.buoy);
  pilot(g, rad, own, b.ang);
  if (b.pogo > 0) springs(g, rad, b.z);
  if (b.bubble > 0) bubble(g, rad, b.bubble, t);
  if (b.anchor > 0) pickupIcon(g, C.PICK_ANCHOR, rad * 1.5);
  if (b.alive && look.mine) pointer(g, rad, t);
  g.restore();
  if (b.alive && look.mine && b.dashCd > 0 && b.z === 0) cooldownArc(g, x, y, rad, 1 - b.dashCd / C.DASH_CD);
}

// A ring on the water under your own boat; it pulses wide for the first seconds of a round.
function beacon(g: CanvasRenderingContext2D, rad: number, t: number, strong: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(t * 6);
  g.save();
  g.strokeStyle = `rgba(255,255,255,${0.35 + 0.4 * strong})`;
  g.lineWidth = rad * (0.12 + 0.1 * strong);
  g.beginPath();
  g.arc(0, 0, rad * (1.5 + 0.12 * pulse * strong), 0, Math.PI * 2);
  g.stroke();
  if (strong > 0.05) {
    g.strokeStyle = `rgba(255,224,102,${0.6 * strong})`;
    g.lineWidth = rad * 0.1;
    g.beginPath();
    g.arc(0, 0, rad * (1.9 + 0.5 * (1 - strong) + 0.25 * pulse), 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

// The shadow stays on the water while the boat is up, shrinking and fading so the height reads.
function shadow(g: CanvasRenderingContext2D, rad: number, z: number): void {
  const k = 1 - Math.min(0.4, z * 0.22);
  g.fillStyle = `rgba(2,20,40,${0.28 * (1 - Math.min(0.5, z * 0.25))})`;
  g.beginPath();
  g.ellipse(rad * 0.1, rad * 0.2, rad * 1.04 * k, rad * 0.98 * k, 0, 0, Math.PI * 2);
  g.fill();
}

function buoyRing(g: CanvasRenderingContext2D, rad: number, left: number): void {
  const blink = left < 3 && Math.sin(left * 14) < 0 ? 0.35 : 1;
  g.save();
  g.globalAlpha *= blink;
  g.lineWidth = rad * 0.2;
  for (let k = 0; k < 8; k++) {
    g.strokeStyle = k % 2 === 0 ? '#f6f6f6' : '#e5483f';
    g.beginPath();
    g.arc(0, 0, rad * 1.22, (k * Math.PI) / 4, ((k + 1) * Math.PI) / 4);
    g.stroke();
  }
  g.restore();
}

function bubble(g: CanvasRenderingContext2D, rad: number, left: number, t: number): void {
  const blink = left < 1.5 && Math.sin(t * 20) < 0 ? 0.4 : 1;
  g.save();
  g.globalAlpha *= blink;
  g.fillStyle = 'rgba(170,215,255,0.2)';
  g.strokeStyle = 'rgba(235,248,255,0.85)';
  g.lineWidth = rad * 0.08;
  g.beginPath();
  g.arc(0, 0, rad * 1.45, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.lineWidth = rad * 0.1;
  g.beginPath();
  g.arc(0, 0, rad * 1.3, Math.PI * 1.1, Math.PI * 1.45);
  g.stroke();
  g.restore();
}

function springs(g: CanvasRenderingContext2D, rad: number, z: number): void {
  g.strokeStyle = '#e8498a';
  g.lineWidth = rad * 0.1;
  g.lineCap = 'round';
  for (const side of [-1, 1]) {
    g.beginPath();
    const h = rad * (0.5 + Math.min(1, z) * 0.4);
    for (let i = 0; i <= 6; i++) {
      const px = side * rad * 0.92 + (i % 2 === 0 ? -1 : 1) * rad * 0.1;
      const py = rad * 0.3 + (i / 6) * h * 0.5;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
  }
}

function anchorRipples(g: CanvasRenderingContext2D, rad: number, t: number): void {
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = rad * 0.07;
  for (let k = 0; k < 2; k++) {
    const u = (t * 1.2 + k / 2) % 1;
    g.globalAlpha *= 0.9 - u * 0.7;
    g.beginPath();
    g.arc(0, 0, rad * (1.1 + u * 0.8), 0, Math.PI * 2);
    g.stroke();
  }
}

function turboFlame(g: CanvasRenderingContext2D, rad: number, ang: number, t: number): void {
  g.save();
  g.rotate(ang + Math.PI);
  const len = rad * (2.3 + Math.sin(t * 40) * 0.25);
  const grad = g.createLinearGradient(rad * 0.7, 0, len + rad, 0);
  grad.addColorStop(0, 'rgba(255,214,90,0.95)');
  grad.addColorStop(0.5, 'rgba(255,120,40,0.6)');
  grad.addColorStop(1, 'rgba(255,80,40,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(rad * 0.7, -rad * 0.5);
  g.lineTo(len + rad, 0);
  g.lineTo(rad * 0.7, rad * 0.5);
  g.closePath();
  g.fill();
  g.restore();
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
