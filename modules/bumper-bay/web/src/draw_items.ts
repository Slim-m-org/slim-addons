import * as C from './consts.ts';
import type { Cam } from './draw.ts';
import type { Pad, Pickup } from './sim.ts';

const COLOR_OF = (slot: number): string => C.COLORS[slot] ?? '#fff';

export function drawPad(g: CanvasRenderingContext2D, cam: Cam, p: Pad, t: number): void {
  const { cx, cy, s } = cam;
  const blink = Math.sin(t * 18) > 0 ? 1 : 0.35;
  const fade = p.age > C.PAD_LIFE - 2 ? blink : 1;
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

type Icon = (g: CanvasRenderingContext2D, r: number) => void;

const ICONS: Icon[] = [];

ICONS[C.PICK_HEAVY] = (g, r) => {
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
};

ICONS[C.PICK_TURBO] = (g, r) => {
  g.fillStyle = '#ffb02e';
  g.strokeStyle = '#a65a00';
  g.lineWidth = r * 0.1;
  g.beginPath();
  g.moveTo(r * 0.12, -r * 0.62);
  g.lineTo(-r * 0.42, r * 0.1);
  g.lineTo(-r * 0.04, r * 0.1);
  g.lineTo(-r * 0.16, r * 0.62);
  g.lineTo(r * 0.44, -r * 0.12);
  g.lineTo(r * 0.06, -r * 0.12);
  g.closePath();
  g.fill();
  g.stroke();
};

ICONS[C.PICK_PAD] = (g, r) => {
  g.strokeStyle = '#25b862';
  g.lineWidth = r * 0.17;
  for (let k = 0; k < 2; k++) {
    g.beginPath();
    g.moveTo(-r * 0.42, r * (0.38 - k * 0.42));
    g.lineTo(0, r * (-0.02 - k * 0.42));
    g.lineTo(r * 0.42, r * (0.38 - k * 0.42));
    g.stroke();
  }
};

ICONS[C.PICK_BUBBLE] = (g, r) => {
  g.fillStyle = 'rgba(140,200,255,0.45)';
  g.strokeStyle = '#3a8fe0';
  g.lineWidth = r * 0.11;
  g.beginPath();
  g.arc(0, 0, r * 0.5, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.strokeStyle = '#ffffff';
  g.lineWidth = r * 0.1;
  g.beginPath();
  g.arc(0, 0, r * 0.34, Math.PI * 1.1, Math.PI * 1.6);
  g.stroke();
};

ICONS[C.PICK_BLAST] = (g, r) => {
  g.strokeStyle = '#7a52e0';
  g.lineWidth = r * 0.12;
  for (const k of [0.16, 0.34, 0.52]) {
    g.beginPath();
    g.arc(0, 0, r * k, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = '#7a52e0';
  g.beginPath();
  g.arc(0, 0, r * 0.07, 0, Math.PI * 2);
  g.fill();
};

ICONS[C.PICK_ANCHOR] = (g, r) => {
  g.strokeStyle = '#2f3a52';
  g.lineWidth = r * 0.12;
  g.beginPath();
  g.arc(0, -r * 0.42, r * 0.1, 0, Math.PI * 2);
  g.moveTo(0, -r * 0.32);
  g.lineTo(0, r * 0.5);
  g.moveTo(-r * 0.22, -r * 0.14);
  g.lineTo(r * 0.22, -r * 0.14);
  g.moveTo(-r * 0.46, r * 0.14);
  g.arc(0, r * 0.14, r * 0.46, Math.PI, Math.PI * 0.05, true);
  g.stroke();
};

ICONS[C.PICK_POGO] = (g, r) => {
  g.strokeStyle = '#e8498a';
  g.lineWidth = r * 0.12;
  g.beginPath();
  g.moveTo(0, r * 0.52);
  g.lineTo(-r * 0.3, r * 0.34);
  g.lineTo(r * 0.3, r * 0.16);
  g.lineTo(-r * 0.3, -r * 0.02);
  g.lineTo(r * 0.3, -r * 0.2);
  g.lineTo(0, -r * 0.36);
  g.stroke();
  g.fillStyle = '#e8498a';
  g.fillRect(-r * 0.3, -r * 0.5, r * 0.6, r * 0.14);
};

ICONS[C.PICK_BUOY] = (g, r) => {
  g.lineWidth = r * 0.2;
  for (let k = 0; k < 4; k++) {
    g.strokeStyle = k % 2 === 0 ? '#f2f2f2' : '#e5483f';
    g.beginPath();
    g.arc(0, 0, r * 0.38, (k * Math.PI) / 2, ((k + 1) * Math.PI) / 2);
    g.stroke();
  }
  g.strokeStyle = '#7a1f1a';
  g.lineWidth = r * 0.04;
  g.beginPath();
  g.arc(0, 0, r * 0.48, 0, Math.PI * 2);
  g.arc(0, 0, r * 0.28, 0, Math.PI * 2);
  g.stroke();
};

export function pickupIcon(g: CanvasRenderingContext2D, kind: number, r: number): void {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  (ICONS[kind] ?? ICONS[C.PICK_HEAVY])(g, r);
  g.restore();
}

export interface PickupLook { t: number; big: boolean; near: boolean }

// Pickups are a third bigger on a phone, where a finger and a small screen hide them.
export const pickupScale = (big: boolean): number => (big ? 1.4 : 1.15);

export function drawPickup(g: CanvasRenderingContext2D, cam: Cam, k: Pickup, look: PickupLook): void {
  const t = look.t;
  const { cx, cy, s } = cam;
  const bob = Math.sin(t * 3 + k.id) * 0.1;
  const x = cx + k.x * s;
  const y = cy + (k.y + bob) * s;
  const r = C.PICKUP_R * s * pickupScale(look.big);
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
