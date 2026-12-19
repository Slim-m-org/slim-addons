import { INK, blob, eye, poly, shadow, slab, stroke } from './draw-kit.ts';
import { F_HEAL, F_RAGE, F_SHRED, F_SLOW, F_STUN } from './sim-types.ts';

type Painter = (c: CanvasRenderingContext2D, t: number, flags: number) => void;

const step = (t: number, speed = 6): number => Math.sin(t * speed);

const spam: Painter = (c, t) => {
  const w = step(t, 9) * 0.04;
  blob(c, 0, 0.08 + Math.abs(w), 0.3, 0.26, '#c9d1da', 1);
  slab(c, -0.22, -0.02 + w, 0.44, 0.22, '#e8ecf0', 2);
  stroke(c, [-0.22, -0.02 + w, 0, 0.12 + w, 0.22, -0.02 + w], 0.035);
  eye(c, -0.12, 0.2, 0.05);
  eye(c, 0.12, 0.2, 0.05);
  stroke(c, [-0.1, -0.32, -0.1, -0.2], 0.04);
  blob(c, -0.1, -0.34, 0.035, 0.035, '#d4553f', 3);
};
const lag: Painter = (c, t) => {
  const k = 1 + Math.abs(step(t, 12)) * 0.12;
  poly(c, [-0.34, 0.0, -0.12, -0.12 * k, 0.0, -0.34, 0.12, -0.12 * k, 0.34, 0.0, 0.12, 0.12 * k, 0.0, 0.34, -0.12, 0.12 * k], '#e8c34a');
  eye(c, -0.07, -0.02, 0.05, 1);
  eye(c, 0.07, -0.02, 0.05, 1);
  stroke(c, [-0.5, -0.1, -0.38, -0.1], 0.035);
  stroke(c, [-0.52, 0.06, -0.38, 0.06], 0.035);
};
const troll: Painter = (c, t) => {
  const w = step(t, 5) * 0.03;
  blob(c, 0, 0.1 + w, 0.32, 0.3, '#6f9a5a', 1);
  blob(c, 0, -0.18 + w, 0.22, 0.2, '#86b06c', 2);
  eye(c, -0.08, -0.2 + w, 0.05);
  eye(c, 0.08, -0.2 + w, 0.05);
  stroke(c, [-0.1, -0.08 + w, 0.1, -0.08 + w], 0.04);
  poly(c, [-0.07, -0.08 + w, -0.05, -0.02 + w, -0.03, -0.08 + w], '#fff');
  stroke(c, [0.28, 0.1, 0.46, -0.2], 0.09, '#7a5a3a');
  blob(c, 0.46, -0.24, 0.1, 0.1, '#7a5a3a', 3);
};
const popup: Painter = (c, t) => {
  const bob = step(t, 3) * 0.04;
  shadow(c, 0.06, 0.42, 0.22, 0.06);
  slab(c, -0.3, -0.26 + bob, 0.6, 0.46, '#f3f0e6', 1);
  slab(c, -0.3, -0.26 + bob, 0.6, 0.12, '#58b4d8', 2);
  stroke(c, [0.2, -0.23 + bob, 0.26, -0.17 + bob], 0.03, '#fff');
  stroke(c, [0.26, -0.23 + bob, 0.2, -0.17 + bob], 0.03, '#fff');
  blob(c, 0, -0.0 + bob, 0.12, 0.09, '#d4553f', 3);
  stroke(c, [-0.2, 0.14 + bob, 0.2, 0.14 + bob], 0.035);
};
const firewall: Painter = (c, t) => {
  const w = step(t, 4) * 0.02;
  slab(c, -0.32, -0.26 + w, 0.64, 0.56, '#b8553f', 1);
  for (let r = 0; r < 3; r++) {
    stroke(c, [-0.32, -0.08 + r * 0.18 + w, 0.32, -0.08 + r * 0.18 + w], 0.03);
    for (let k = 0; k < 2; k++) stroke(c, [-0.1 + k * 0.28 + (r % 2) * 0.12, -0.26 + r * 0.18 + w, -0.1 + k * 0.28 + (r % 2) * 0.12, -0.08 + r * 0.18 + w], 0.03);
  }
  eye(c, -0.1, -0.12 + w, 0.05);
  eye(c, 0.1, -0.12 + w, 0.05);
  blob(c, -0.2, 0.34, 0.07, 0.05, '#6a3a2a', 4);
  blob(c, 0.2, 0.34, 0.07, 0.05, '#6a3a2a', 5);
};
const medic: Painter = (c, t, f) => {
  const w = step(t, 5) * 0.03;
  blob(c, 0, 0.06 + w, 0.28, 0.3, '#f3e6e8', 1);
  poly(c, [-0.07, -0.08 + w, 0.07, -0.08 + w, 0.07, 0.0 + w, 0.17, 0.0 + w, 0.17, 0.12 + w, 0.07, 0.12 + w, 0.07, 0.2 + w, -0.07, 0.2 + w, -0.07, 0.12 + w, -0.17, 0.12 + w, -0.17, 0.0 + w, -0.07, 0.0 + w], '#d4553f');
  eye(c, -0.09, -0.2 + w, 0.045);
  eye(c, 0.09, -0.2 + w, 0.045);
  if (f & F_HEAL) { c.strokeStyle = 'rgba(212,85,63,0.35)'; c.lineWidth = 0.03; c.beginPath(); c.arc(0, 0, 0.45 + Math.abs(step(t, 3)) * 0.1, 0, 7); c.stroke(); }
};
const clone: Painter = (c, t) => {
  const w = step(t, 6) * 0.03;
  blob(c, -0.12, 0.1 + w, 0.22, 0.26, '#9bb7e0', 1);
  blob(c, 0.12, 0.1 - w, 0.22, 0.26, '#7fa0d4', 2);
  eye(c, -0.14, 0.0 + w, 0.045);
  eye(c, 0.14, 0.0 - w, 0.045);
  stroke(c, [0, -0.1, 0, 0.3], 0.025);
};
const mini: Painter = (c, t) => {
  const w = step(t, 10) * 0.04;
  blob(c, 0, 0.1 + Math.abs(w), 0.22, 0.2, '#9bb7e0', 3);
  eye(c, -0.07, 0.05 + Math.abs(w), 0.04);
  eye(c, 0.07, 0.05 + Math.abs(w), 0.04);
};
const blimp: Painter = (c, t) => {
  const bob = step(t, 2) * 0.04;
  shadow(c, 0.1, 0.46, 0.3, 0.06);
  c.save();
  c.translate(0, bob);
  blob(c, 0, -0.04, 0.46, 0.26, '#e0b43a', 1);
  stroke(c, [-0.2, -0.28, -0.1, 0.22], 0.025);
  stroke(c, [0.2, -0.28, 0.1, 0.22], 0.025);
  slab(c, -0.12, 0.2, 0.24, 0.1, '#6a4e3a', 2);
  poly(c, [0.4, -0.04, 0.58, -0.16, 0.58, 0.1], '#d4553f');
  c.fillStyle = INK;
  stroke(c, [-0.14, -0.1, -0.08, 0.02], 0.045);
  stroke(c, [-0.08, 0.02, -0.02, -0.1], 0.045);
  stroke(c, [0.06, -0.1, 0.06, 0.02], 0.045);
  stroke(c, [0.06, -0.1, 0.16, -0.1], 0.045);
  c.restore();
};
const botnet: Painter = (c, t) => {
  for (let i = 0; i < 3; i++) {
    const a = t * 2 + i * 2.1;
    const x = Math.cos(a) * 0.14;
    const y = Math.sin(a) * 0.1 + 0.05;
    blob(c, x, y, 0.15, 0.14, i === 0 ? '#b57fd0' : '#a46cc0', 1 + i);
    eye(c, x - 0.04, y - 0.02, 0.03);
    eye(c, x + 0.04, y - 0.02, 0.03);
  }
};
const sprinter: Painter = (c, t) => {
  const l = step(t, 16);
  blob(c, 0, 0.0, 0.2, 0.24, '#e87a5a', 1);
  stroke(c, [-0.08, 0.16, -0.2 - l * 0.1, 0.38], 0.07, '#e87a5a');
  stroke(c, [0.08, 0.16, 0.2 + l * 0.1, 0.38], 0.07, '#e87a5a');
  eye(c, 0.05, -0.08, 0.05, 1);
  eye(c, 0.17, -0.08, 0.04, 1);
  stroke(c, [-0.34, -0.1, -0.22, -0.1], 0.03);
  stroke(c, [-0.4, 0.04, -0.24, 0.04], 0.03);
  blob(c, 0.0, -0.3, 0.07, 0.07, '#f3f0e6', 2);
};
const boss1: Painter = (c, t, f) => {
  const w = step(t, 4) * 0.03;
  blob(c, 0, 0.12 + w, 0.4, 0.34, '#4f7a46', 1);
  blob(c, 0, -0.22 + w, 0.28, 0.26, '#6f9a5a', 2);
  poly(c, [-0.2, -0.4 + w, -0.12, -0.56 + w, -0.04, -0.4 + w, 0.04, -0.56 + w, 0.12, -0.4 + w, 0.2, -0.56 + w, 0.28, -0.4 + w], '#e0b43a');
  const rage = (f & F_RAGE) !== 0;
  eye(c, -0.1, -0.26 + w, 0.07);
  eye(c, 0.1, -0.26 + w, 0.07);
  stroke(c, [-0.18, -0.36 + w, -0.04, rage ? -0.3 + w : -0.32 + w], 0.05);
  stroke(c, [0.18, -0.36 + w, 0.04, rage ? -0.3 + w : -0.32 + w], 0.05);
  stroke(c, [-0.14, -0.08 + w, 0.14, -0.08 + w], 0.05);
  stroke(c, [0.36, 0.1, 0.54, -0.3], 0.11, '#7a5a3a');
  blob(c, 0.54, -0.34, 0.14, 0.14, '#7a5a3a', 3);
};
const boss2: Painter = (c, t) => {
  const w = step(t, 3) * 0.03;
  blob(c, 0, 0.0 + w, 0.4, 0.4, '#2f3550', 1);
  blob(c, 0, 0.0 + w, 0.26, 0.26, '#f3f0e6', 2);
  const a = t * 1.5;
  blob(c, Math.cos(a) * 0.08, Math.sin(a) * 0.08 + w, 0.13, 0.13, '#58b4d8', 3);
  blob(c, Math.cos(a) * 0.08, Math.sin(a) * 0.08 + w, 0.06, 0.06, INK, 4);
  for (let i = 0; i < 6; i++) {
    const r = (i / 6) * Math.PI * 2 + t * 0.5;
    stroke(c, [Math.cos(r) * 0.4, Math.sin(r) * 0.4 + w, Math.cos(r) * 0.52, Math.sin(r) * 0.52 + w], 0.06);
  }
};
const boss3: Painter = (c, t) => {
  const bob = step(t, 2) * 0.04;
  shadow(c, 0.1, 0.5, 0.4, 0.07);
  c.save();
  c.translate(0, bob);
  slab(c, -0.4, -0.3, 0.8, 0.54, '#3b3f4a', 1);
  for (let i = 0; i < 4; i++) {
    slab(c, -0.34, -0.24 + i * 0.12, 0.68, 0.08, '#282b34', 5 + i);
    blob(c, 0.28, -0.2 + i * 0.12, 0.025, 0.025, i % 2 ? '#d4553f' : '#e0b43a', 9 + i);
  }
  const flick = Math.sin(t * 20) > 0.6;
  stroke(c, [-0.1, -0.3, -0.04, -0.46, -0.14, -0.5], 0.04, flick ? '#e0b43a' : INK);
  stroke(c, [0.14, -0.3, 0.2, -0.42], 0.04);
  c.restore();
};

const PAINTERS: Painter[] = [spam, lag, troll, popup, firewall, medic, clone, mini, blimp, botnet, sprinter, boss1, boss2, boss3];

export function drawEnemy(c: CanvasRenderingContext2D, type: number, t: number, flags: number, size: number): void {
  const k = size / 0.4;
  c.save();
  c.scale(k, k);
  PAINTERS[type](c, t, flags);
  c.restore();
  if (flags & F_SLOW) { c.strokeStyle = '#58b4d8'; c.lineWidth = 0.035; c.beginPath(); c.arc(0, 0.05, size * 1.15, 0.3, 2.2); c.stroke(); }
  if (flags & F_STUN) {
    c.fillStyle = '#e0b43a';
    for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; c.beginPath(); c.arc(Math.cos(a) * size * 0.8, -size * 1.1 + Math.sin(a) * 0.05, 0.04, 0, 7); c.fill(); }
  }
  if (flags & F_SHRED) { c.strokeStyle = '#7fae4e'; c.lineWidth = 0.03; c.beginPath(); c.arc(0, 0, size * 1.05, 0, 7); c.setLineDash([0.05, 0.06]); c.stroke(); c.setLineDash([]); }
}

