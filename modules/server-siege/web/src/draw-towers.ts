import { INK, blob, eye, pen, plushie, poly, shadow, slab, stroke } from './draw-kit.ts';

export interface Pose { a: number; b: number; t: number; act: number; color: string }
type Painter = (c: CanvasRenderingContext2D, p: Pose) => void;

const SKIN = '#e8b98f';

function gamer(c: CanvasRenderingContext2D, p: Pose): void {
  const bob = Math.sin(p.t * 3) * 0.015;
  shadow(c, 0, 0.4, 0.38, 0.1);
  if (p.b >= 2) slab(c, -0.4, -0.1, 0.8, 0.3, '#3a3f55', 3);
  slab(c, -0.3, -0.36, 0.6, 0.62, '#3a3f55', 1);
  slab(c, -0.22, 0.18, 0.44, 0.1, '#2b2f40', 2);
  if (p.b >= 1) for (let i = 0; i < Math.min(3, p.b + 1); i++) { slab(c, 0.34 + (i % 2) * 0.06, 0.12 - i * 0.12, 0.1, 0.17, i % 2 ? '#e0a63a' : '#58b4d8', 5 + i); }
  blob(c, 0, -0.01 + bob, 0.27, 0.3, '#6a5aa8', 4);
  if (p.a >= 1) for (let i = 0; i < 4; i++) { c.fillStyle = '#4e4283'; c.beginPath(); c.arc(-0.12 + i * 0.08, 0.06 + (i % 2) * 0.08 + bob, 0.025, 0, 7); c.fill(); }
  blob(c, 0, -0.27 + bob, 0.18, 0.18, SKIN, 6);
  eye(c, -0.07, -0.28 + bob, 0.04);
  eye(c, 0.07, -0.28 + bob, 0.04);
  c.beginPath();
  c.arc(0, -0.3 + bob, 0.22, Math.PI * 1.05, Math.PI * 1.95);
  c.lineWidth = 0.06;
  c.stroke();
  pen(c);
  blob(c, -0.22, -0.28 + bob, 0.06, 0.08, '#d44a5a', 7);
  blob(c, 0.22, -0.28 + bob, 0.06, 0.08, '#d44a5a', 8);
  stroke(c, [0.1, -0.12 + bob, 0.28, 0.02], 0.06, '#222');
  const flies = p.a >= 3 ? 4 : p.a >= 2 ? 2 : 0;
  for (let i = 0; i < flies; i++) {
    const a = p.t * 3 + i * 1.6;
    c.fillStyle = INK;
    c.beginPath();
    c.arc(Math.cos(a) * 0.42, -0.2 + Math.sin(a * 1.3) * 0.2, 0.025, 0, 7);
    c.fill();
  }
  c.strokeStyle = '#7fae4e';
  c.lineWidth = 0.035;
  for (let i = -1; i <= 1; i++) {
    c.beginPath();
    c.moveTo(i * 0.14, 0.26);
    c.bezierCurveTo(i * 0.14 + 0.08, 0.14, i * 0.14 - 0.08, 0.02, i * 0.14, -0.1 - p.act * 0.1);
    c.stroke();
  }
  pen(c);
}

function fursuiter(c: CanvasRenderingContext2D, p: Pose): void {
  const lift = p.act > 0 ? -0.18 * p.act : 0;
  shadow(c, 0, 0.4, 0.34, 0.09);
  stroke(c, [0.2, 0.2, 0.42, 0.06, 0.38, -0.08], 0.11, INK);
  stroke(c, [0.2, 0.2, 0.42, 0.06, 0.38, -0.08], 0.07, '#8e7fd0');
  blob(c, 0, 0.14, 0.27, 0.3, '#8e7fd0', 2);
  blob(c, 0, 0.2, 0.15, 0.19, '#f1e7d0', 3);
  const dog = p.b > p.a;
  const cat = p.a > p.b;
  if (dog) {
    blob(c, -0.25, -0.26, 0.09, 0.2, '#6c5db4', 11);
    blob(c, 0.25, -0.26, 0.09, 0.2, '#6c5db4', 12);
  } else {
    poly(c, [-0.28, -0.2, -0.22, -0.5 - (cat ? 0.07 : 0), -0.08, -0.3], '#8e7fd0');
    poly(c, [0.28, -0.2, 0.22, -0.5 - (cat ? 0.07 : 0), 0.08, -0.3], '#8e7fd0');
  }
  blob(c, 0, -0.17, 0.28, 0.25, '#8e7fd0', 4);
  blob(c, 0, -0.08, 0.16, 0.12, '#f1e7d0', 5);
  blob(c, 0, -0.12, 0.045, 0.035, INK, 6, false);
  eye(c, -0.12, -0.25, 0.07, 0.3);
  eye(c, 0.12, -0.25, 0.07, 0.3);
  if (cat) for (const s of [-1, 1]) { stroke(c, [s * 0.12, -0.1, s * 0.34, -0.14], 0.025); stroke(c, [s * 0.12, -0.07, s * 0.34, -0.04], 0.025); }
  if (dog) { blob(c, 0.04, -0.01, 0.045, 0.07, '#e9788a', 13); }
  if (p.a >= 1) { blob(c, 0, 0.0, 0.05, 0.05, '#e0a63a', 14); }
  blob(c, -0.26, 0.08 + lift, 0.07, 0.07, '#f1e7d0', 15);
  blob(c, 0.26, 0.08 + lift, 0.07, 0.07, '#f1e7d0', 16);
  if (p.act > 0 || p.t % 3 > 1.5) {
    const y = -0.5 + lift;
    c.save();
    c.translate(0, y);
    plushie(c, dog, 0.75);
    c.restore();
  }
  if (p.a >= 3) { blob(c, -0.4, 0.2, 0.09, 0.07, '#d9d9e3', 21); blob(c, 0.4, 0.28, 0.09, 0.07, '#d9d9e3', 22); }
  if (p.b >= 3) { blob(c, 0.4, 0.22, 0.13, 0.11, '#c99a6b', 23); blob(c, 0.4, 0.14, 0.07, 0.07, '#c99a6b', 24); }
}

function gigachad(c: CanvasRenderingContext2D, p: Pose): void {
  const flex = Math.min(1, p.act);
  shadow(c, 0, 0.42, 0.44, 0.1);
  if (p.a >= 3) stroke(c, [-0.44, 0.38, -0.2, 0.34, -0.1, 0.4, 0.1, 0.34, 0.3, 0.4, 0.46, 0.36], 0.035);
  poly(c, [-0.17, 0.4, 0.17, 0.4, 0.14, 0.12, -0.14, 0.12], '#35384f');
  poly(c, [-0.44, -0.18, 0.44, -0.18, 0.2, 0.18, -0.2, 0.18], p.b >= 2 ? '#d9553f' : SKIN);
  if (p.b >= 2) poly(c, [-0.3, -0.18, 0.3, -0.18, 0.2, 0.18, -0.2, 0.18], '#e9e3d3');
  blob(c, -0.44, -0.15 - flex * 0.12, 0.13, 0.13, SKIN, 3);
  blob(c, 0.44, -0.15 - flex * 0.12, 0.13, 0.13, SKIN, 4);
  blob(c, -0.4, 0.02 - flex * 0.3, 0.1, 0.17, SKIN, 5);
  blob(c, 0.4, 0.02 - flex * 0.3, 0.1, 0.17, SKIN, 6);
  slab(c, -0.15, -0.46, 0.3, 0.3, SKIN, 7);
  slab(c, -0.17, -0.6, 0.34, 0.1, '#3a2a22', 8);
  if (p.b >= 1) slab(c, -0.15, -0.38, 0.3, 0.07, '#1d1d24', 9);
  else { eye(c, -0.07, -0.33, 0.035); eye(c, 0.07, -0.33, 0.035); }
  stroke(c, [-0.06, -0.22, 0.06, -0.22], 0.04);
  if (p.b >= 3) poly(c, [-0.14, -0.62, -0.08, -0.76, 0, -0.66, 0.08, -0.76, 0.14, -0.62], '#e0b43a');
  if (p.a >= 1) stroke(c, [-0.34, -0.1, -0.26, -0.02], 0.025, '#b88360');
  if (flex > 0.05) {
    c.strokeStyle = INK;
    c.lineWidth = 0.04;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0, -0.15, 0.5 + flex * (0.2 + i * 0.12), -0.9, -0.3 + 0.01); c.stroke(); }
    pen(c);
  }
}

function streamer(c: CanvasRenderingContext2D, p: Pose): void {
  const ring = 0.3 + p.b * 0.04;
  shadow(c, 0, 0.4, 0.36, 0.09);
  c.beginPath();
  c.arc(0, -0.18, ring, 0, Math.PI * 2);
  c.lineWidth = 0.07;
  c.strokeStyle = p.b >= 3 ? '#f0d36a' : '#f6f2e6';
  c.stroke();
  c.lineWidth = 0.02;
  c.strokeStyle = INK;
  c.beginPath();
  c.arc(0, -0.18, ring + 0.035, 0, Math.PI * 2);
  c.stroke();
  pen(c);
  slab(c, -0.36, 0.14, 0.72, 0.2, '#6a4e3a', 2);
  blob(c, 0, 0.04, 0.2, 0.2, '#d36a9a', 3);
  blob(c, 0, -0.22, 0.16, 0.16, SKIN, 4);
  eye(c, -0.06, -0.23, 0.035);
  eye(c, 0.06, -0.23, 0.035);
  stroke(c, [-0.04, -0.15, 0.04, -0.15], 0.03);
  c.beginPath();
  c.arc(0, -0.25, 0.2, Math.PI * 1.05, Math.PI * 1.95);
  c.lineWidth = 0.06;
  c.stroke();
  pen(c);
  blob(c, -0.2, -0.24, 0.06, 0.08, '#2b2f40', 5);
  blob(c, 0.2, -0.24, 0.06, 0.08, '#2b2f40', 6);
  slab(c, 0.18, 0.02, 0.2, 0.14, '#2b2f40', 7);
  blob(c, 0.28, 0.09, 0.04, 0.04, '#58b4d8', 8);
  blob(c, -0.3, -0.5, 0.05, 0.05, '#d4553f', 9);
  const bubbles = Math.min(4, 1 + p.a + Math.floor((Math.sin(p.t) + 1)));
  for (let i = 0; i < bubbles; i++) {
    const y = -0.5 - ((p.t * 0.2 + i * 0.3) % 0.6) * 0.5;
    slab(c, 0.22 + i * 0.05, y, 0.16, 0.1, '#fff', 20 + i);
  }
  for (let i = 0; i < p.a; i++) blob(c, -0.34 + i * 0.12, 0.28, 0.045, 0.045, '#e0b43a', 30 + i);
  if (p.b >= 2) slab(c, -0.43, -0.34, 0.1, 0.18, '#2b2f40', 40);
}

function hacker(c: CanvasRenderingContext2D, p: Pose): void {
  shadow(c, 0, 0.4, 0.38, 0.09);
  const screens = 1 + Math.min(2, p.b);
  for (let i = 0; i < screens; i++) {
    const x = (i - (screens - 1) / 2) * 0.34 - 0.13;
    slab(c, x, -0.52, 0.26, 0.22, '#1b2a22', 2 + i);
    c.strokeStyle = '#7ad89a';
    c.lineWidth = 0.025;
    for (let k = 0; k < 3; k++) {
      const w = 0.05 + (Math.sin(p.t * 2 + k + i) + 1) * 0.06;
      c.beginPath();
      c.moveTo(x + 0.03, -0.48 + k * 0.055);
      c.lineTo(x + 0.03 + w, -0.48 + k * 0.055);
      c.stroke();
    }
    pen(c);
  }
  blob(c, 0, 0.1, 0.28, 0.3, '#34495e', 5);
  poly(c, [-0.2, -0.05, 0, -0.32, 0.2, -0.05, 0.14, 0.04, -0.14, 0.04], '#34495e');
  blob(c, 0, -0.12, 0.11, 0.1, '#14181d', 6);
  c.fillStyle = '#7ad89a';
  c.beginPath();
  c.arc(-0.04, -0.12, 0.02, 0, 7);
  c.arc(0.04, -0.12, 0.02, 0, 7);
  c.fill();
  slab(c, -0.22, 0.2, 0.44, 0.14, '#cfd5dc', 7);
  slab(c, -0.18, 0.22, 0.36, 0.08, '#2b2f40', 8);
  if (p.a >= 1) for (let i = 0; i < p.a; i++) { slab(c, 0.3, 0.0 + i * 0.12, 0.1, 0.08, '#58b4d8', 10 + i); stroke(c, [0.3, 0.04 + i * 0.12, 0.2, 0.1], 0.03); }
  if (p.b >= 2) stroke(c, [-0.34, -0.1, -0.34, -0.45, -0.28, -0.5], 0.04);
  if (p.b >= 3) { c.beginPath(); c.arc(-0.28, -0.5, 0.07, Math.PI, 0); c.stroke(); }
}

function mod(c: CanvasRenderingContext2D, p: Pose): void {
  const swing = p.act > 0 ? p.act : 0;
  shadow(c, 0, 0.4, 0.34, 0.09);
  poly(c, [-0.24, 0.4, 0.24, 0.4, 0.17, -0.12, -0.17, -0.12], '#2f4a7a');
  poly(c, [-0.07, 0.4, 0.07, 0.4, 0.05, -0.12, -0.05, -0.12], '#e7e3d6', false);
  blob(c, 0, -0.26, 0.15, 0.15, SKIN, 3);
  poly(c, [-0.21, -0.22, 0, -0.5, 0.21, -0.22, 0.12, -0.3, -0.12, -0.3], '#2f4a7a');
  eye(c, -0.05, -0.25, 0.03);
  eye(c, 0.05, -0.25, 0.03);
  poly(c, [0.14, 0.02, 0.22, 0.02, 0.22, 0.14, 0.18, 0.2, 0.14, 0.14], '#d9a441');
  const ang = -0.9 + swing * 1.9;
  c.save();
  c.translate(0.2, 0.0);
  c.rotate(ang);
  stroke(c, [0, 0, 0.04, -0.46], 0.07, '#7a5a3a');
  slab(c, -0.12, -0.62, 0.3, 0.2, p.a >= 1 ? '#d9a441' : '#9aa3ad', 4);
  if (p.a >= 2) slab(c, -0.14, -0.55, 0.34, 0.06, '#2b2f40', 5);
  if (p.a >= 3) poly(c, [0.06, -0.66, 0.0, -0.78, 0.12, -0.78], '#d4553f');
  c.restore();
  pen(c);
  if (p.b >= 1) { blob(c, -0.3, 0.1, 0.07, 0.09, '#cfe6ff', 6); stroke(c, [-0.3, 0.06, -0.3, 0.12], 0.025); }
  if (p.b >= 2) { slab(c, -0.4, 0.28, 0.16, 0.1, '#6a4e3a', 7); }
  if (p.b >= 3) { poly(c, [-0.46, -0.1, -0.3, -0.1, -0.38, -0.3], '#8ec7e8'); }
}

function dad(c: CanvasRenderingContext2D, p: Pose): void {
  shadow(c, 0, 0.4, 0.4, 0.09);
  slab(c, 0.14, 0.04, 0.3, 0.3, '#3b3b44', 2);
  slab(c, 0.12, 0.0, 0.34, 0.08, '#2b2b32', 3);
  if (p.b >= 1) for (let i = 0; i <= p.b; i++) {
    const h = 0.12 + Math.sin(p.t * 6 + i) * 0.04;
    poly(c, [0.2 + i * 0.07, 0.02, 0.24 + i * 0.07, -0.02 - h, 0.28 + i * 0.07, 0.02], i % 2 ? '#e0a63a' : '#d4553f');
  }
  blob(c, -0.06, 0.12, 0.26, 0.3, '#c8553d', 4);
  slab(c, -0.2, 0.1, 0.28, 0.26, '#e9e3d3', 5);
  blob(c, -0.06, -0.2, 0.17, 0.17, SKIN, 6);
  poly(c, [-0.24, -0.26, -0.06, -0.42, 0.12, -0.26, 0.04, -0.28, -0.16, -0.28], '#3a6ea8');
  eye(c, -0.12, -0.2, 0.035);
  eye(c, 0.0, -0.2, 0.035);
  slab(c, -0.17, -0.12, 0.22, 0.045, '#4a3426', 7);
  stroke(c, [-0.28, 0.1, -0.4, -0.02], 0.08, SKIN);
  stroke(c, [-0.4, -0.02, -0.46, -0.16], 0.03, '#9aa3ad');
  slab(c, -0.52, -0.3, 0.1, 0.14, '#9aa3ad', 9);
  if (p.a >= 3) for (let i = 0; i < 3; i++) blob(c, -0.4 + i * 0.1, -0.62, 0.025, 0.025, '#e0b43a', 30 + i);
}

function tinkerer(c: CanvasRenderingContext2D, p: Pose): void {
  shadow(c, 0, 0.4, 0.38, 0.09);
  blob(c, 0, 0.12, 0.24, 0.28, '#4a9a8a', 2);
  slab(c, -0.12, 0.0, 0.24, 0.2, '#3b7a6e', 3);
  blob(c, 0, -0.22, 0.17, 0.17, SKIN, 4);
  poly(c, [-0.17, -0.3, 0.0, -0.4, 0.17, -0.3, 0.17, -0.2, -0.17, -0.2], '#e0a63a');
  blob(c, -0.07, -0.22, 0.07, 0.07, '#cfe6ff', 5);
  blob(c, 0.07, -0.22, 0.07, 0.07, '#cfe6ff', 6);
  eye(c, -0.07, -0.22, 0.03);
  eye(c, 0.07, -0.22, 0.03);
  stroke(c, [0.22, 0.0, 0.4, -0.26], 0.06, '#9aa3ad');
  blob(c, 0.42, -0.3, 0.07, 0.07, '#9aa3ad', 7);
  const bombs = 1 + p.a;
  for (let i = 0; i < bombs; i++) { blob(c, -0.34 + i * 0.1, 0.34, 0.06 + p.a * 0.01, 0.06 + p.a * 0.01, '#3b3b44', 10 + i); stroke(c, [-0.34 + i * 0.1, 0.28, -0.32 + i * 0.1, 0.22], 0.025); }
  for (let i = 0; i < p.b; i++) {
    const x = 0.3 - i * 0.12;
    slab(c, x, 0.2, 0.1, 0.1, '#c2c8cf', 20 + i);
    blob(c, x + 0.05, 0.16 - Math.abs(Math.sin(p.t * 3 + i)) * 0.06, 0.04, 0.04, '#d4553f', 25 + i);
  }
  if (p.a >= 3) poly(c, [0.0, 0.46, 0.06, 0.38, 0.12, 0.46], '#e0b43a', false);
}

const PAINTERS: Painter[] = [gamer, fursuiter, gigachad, streamer, hacker, mod, dad, tinkerer];

export function drawTower(c: CanvasRenderingContext2D, kind: number, pose: Pose): void {
  PAINTERS[kind](c, pose);
}
