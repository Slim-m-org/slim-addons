import { STATIONS, TRAPS, WALL_H, LAMPS, type Station } from '../../survival/layout.ts';
import { IRON, STEEL, shell, turned, type Parts } from './kit.ts';
import { floodLamp, glowAt, hungLamp, postLamp, table } from './props.ts';

const FRAME = 0x45372b;
const HEART = [0xff5a2a, 0x58d3ff, 0xffd36a, 0x7dff9a, 0xff6a8a];
const OLIVE = 0x3c4a2a;

// A self-lit box whose colour stays its own: `peak` is how bright its strongest channel comes out.
const lamp = (p: Parts, c: [number, number, number, number, number, number], hex: number, peak = 1.1): void => p.glow.box(c[0], c[1], c[2], c[3], c[4], c[5], hex, glowAt(hex, peak));

// Each station is a small thing of its own: a rack of weapon shapes, a crate, or a bench with a coloured heart.
export function stations(p: Parts): void {
  for (const s of STATIONS) {
    if (s.kind === 'wall') rack(p, s);
    else if (s.kind === 'power' || s.kind === 'lamp') cabinet(p, s);
    else if (s.kind === 'ammo') ammoBox(p, s);
    else if (s.kind === 'forge') forge(p, s);
    else if (s.kind === 'bench') bench(p, s);
  }
}

function ammoBox(p: Parts, s: Station): void {
  p.metal.block(s.x - 0.4, 0, s.z - 0.25, s.x + 0.4, 0.5, s.z + 0.25, OLIVE, 0.03);
  shell(p.metal, [s.x - 0.42, 0.5, s.z - 0.27, s.x + 0.42, 0.58, s.z + 0.27], 0x2a3320);
  for (const x of [-0.26, 0.26]) shell(p.metal, [s.x + x - 0.03, 0.3, s.z - 0.28, s.x + x + 0.03, 0.6, s.z + 0.28], STEEL);
  p.metal.bar([s.x - 0.12, 0.64, s.z], [s.x + 0.12, 0.64, s.z], 0.025, 0.025, 6, IRON);
  lamp(p, [s.x - 0.3, 0.52, s.z - 0.15, s.x + 0.3, 0.56, s.z + 0.15], 0x7dffb0, 0.9);
}

function forge(p: Parts, s: Station): void {
  p.metal.block(s.x - 0.32, 0, s.z - 0.28, s.x + 0.32, 0.7, s.z + 0.28, 0x2a2f35, 0.03);
  p.metal.block(s.x - 0.7, 0.7, s.z - 0.3, s.x + 0.7, 0.92, s.z + 0.3, STEEL, 0.03);
  p.metal.block(s.x + 0.7, 0.76, s.z - 0.18, s.x + 1.0, 0.86, s.z + 0.18, STEEL, 0.02);
  p.metal.block(s.x - 0.6, 0.92, s.z - 0.2, s.x + 0.6, 1.05, s.z - 0.12, 0x3a4047, 0.015);
  lamp(p, [s.x - 0.5, 0.92, s.z - 0.12, s.x + 0.5, 0.97, s.z + 0.12], 0xff7a2a, 1.2);
  p.metal.bar([s.x - 0.55, 0.97, s.z + 0.4], [s.x - 0.1, 1.35, s.z + 0.4], 0.04, 0.05, 6, 0x59626b);
  p.metal.bar([s.x - 0.5, 1.05, s.z - 0.3], [s.x - 0.5, 2.2, s.z - 0.3], 0.1, 0.08, 8, 0x2f353b);
}

function bench(p: Parts, s: Station): void {
  const heart = HEART[s.item];
  table(p, s.x, s.y, s.z, 0, 1.1, 0.7, 0.88, 0x8a6c48);
  p.metal.block(s.x - 0.25, s.y + 0.88, s.z - 0.2, s.x + 0.25, s.y + 1.1, s.z + 0.2, IRON, 0.04);
  lamp(p, [s.x - 0.18, s.y + 1.1, s.z - 0.13, s.x + 0.18, s.y + 1.2, s.z + 0.13], heart, 1.15);
  p.metal.bar([s.x + 0.4, s.y + 0.88, s.z], [s.x + 0.4, s.y + 1.6, s.z], 0.025, 0.025, 6, STEEL);
  lamp(p, [s.x + 0.33, s.y + 1.6, s.z - 0.07, s.x + 0.47, s.y + 1.7, s.z + 0.07], heart, 1.2);
}

// The generator's switchgear and the lamp's brass console: a cabinet with a lever and a lens that the host lights up.
function cabinet(p: Parts, s: Station): void {
  const brass = s.kind === 'lamp';
  p.metal.block(s.x - 0.5, 0, s.z - 0.35, s.x + 0.5, 1.1, s.z + 0.35, brass ? 0x7a6a3a : OLIVE, 0.03);
  p.metal.block(s.x - 0.55, 1.1, s.z - 0.4, s.x + 0.55, 1.2, s.z + 0.4, IRON, 0.02);
  p.metal.bar([s.x - 0.25, 1.2, s.z], [s.x - 0.25, 1.75, s.z + 0.1], 0.04, 0.04, 6, STEEL);
  lamp(p, [s.x - 0.3, 1.75, s.z + 0.04, s.x - 0.2, 1.85, s.z + 0.16], brass ? 0xffd36a : 0x7dff9a, 1.2);
  for (let i = 0; i < 3; i++) lamp(p, [s.x + 0.05 + i * 0.12, 0.7, s.z + 0.34, s.x + 0.12 + i * 0.12, 0.8, s.z + 0.36], i === 1 ? 0xff5a3a : 0x6bff9a, 1);
}

// The weapon itself is hung by render/wallguns.ts; the rack is the framed board it hangs on, with a pair of hooks.
function rack(p: Parts, s: Station): void {
  const at = turned(s.x, s.z, s.yaw);
  const put = (u0: number, v0: number, u1: number, v1: number, y0: number, y1: number, hex: number): void => {
    const a = at(u0, v0);
    const b = at(u1, v1);
    p.dull.block(Math.min(a[0], b[0]), y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), y1, Math.max(a[1], b[1]), hex, 0.01);
  };
  put(-0.8, -0.03, 0.8, 0.05, 1.0, 1.9, 0x4a3b2c);
  for (const [u0, u1, y0, y1] of [[-0.8, 0.8, 1.0, 1.06], [-0.8, 0.8, 1.84, 1.9], [-0.8, -0.74, 1.0, 1.9], [0.74, 0.8, 1.0, 1.9]]) put(u0, -0.05, u1, 0.05, y0, y1, FRAME);
}

// A lantern on a pole, or hung from a beam, wherever the lights of the night are.
export function lampsMesh(p: Parts): void {
  for (const l of LAMPS) {
    if (l.y > 10 || l.fire) continue;
    if (l.pole && l.warm) postLamp(p, l.x, l.y, l.z);
    else if (l.warm) hungLamp(p, l.x, l.y, l.z, WALL_H);
    else floodLamp(p, l.x, l.y, l.z);
  }
}

export function chest(p: Parts, s: Station): void {
  const at = turned(s.x, s.z, s.yaw);
  const box = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, hex: number, g = p.dull): void => {
    const a = at(u0, v0);
    const b = at(u1, v1);
    g.block(Math.min(a[0], b[0]), y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), y1, Math.max(a[1], b[1]), hex, 0.02);
  };
  box(-0.55, 0, -0.35, 0.55, 0.6, 0.35, 0x5c4a33);
  box(-0.57, 0.6, -0.37, 0.57, 0.78, 0.37, 0x7a6244);
  for (const u of [-0.42, 0.42]) box(u - 0.04, 0, -0.38, u + 0.04, 0.8, 0.38, 0x3a4047, p.metal);
  box(-0.58, 0.2, -0.38, 0.58, 0.28, 0.38, 0x3a4047, p.metal);
  const a = at(-0.12, -0.38);
  const b = at(0.12, -0.35);
  p.glow.box(Math.min(a[0], b[0]), 0.5, Math.min(a[1], b[1]), Math.max(a[0], b[0]), 0.7, Math.max(a[1], b[1]), 0xffd36a, glowAt(0xffd36a, 1.1));
  lamp(p, [s.x - 0.3, 0.8, s.z - 0.2, s.x + 0.3, 0.84, s.z + 0.2], 0xffd36a, 0.8);
}

export function lever(p: Parts, s: Station): void {
  const hue = [0xe8f4ff, 0x9fd0ff, 0x9fdcff][s.item];
  p.metal.block(s.x - 0.28, 0, s.z - 0.2, s.x + 0.28, 0.9, s.z + 0.2, 0x3a4047, 0.03);
  p.metal.bar([s.x, 0.9, s.z], [s.x + 0.28, 1.5, s.z - 0.12], 0.035, 0.035, 6, STEEL);
  lamp(p, [s.x + 0.2, 1.5, s.z - 0.2, s.x + 0.36, 1.62, s.z - 0.04], 0xff5a2a, 1.1);
  lamp(p, [s.x - 0.18, 0.6, s.z - 0.21, s.x + 0.18, 0.7, s.z - 0.2], hue, 1);
  p.metal.bar([s.x - 0.3, 0.9, s.z], [s.x - 0.3, 1.9, s.z], 0.025, 0.025, 6, STEEL);
  lamp(p, [s.x - 0.38, 1.9, s.z - 0.08, s.x - 0.22, 2.0, s.z + 0.08], hue, 1.1);
}

export function straps(p: Parts, s: Station): void {
  table(p, s.x, 0, s.z, 0, 1.1, 0.7, 0.88, 0x8a6c48);
  for (let i = 0; i < 4; i++) p.metal.block(s.x - 0.5 + i * 0.28, 0.88, s.z - 0.32, s.x - 0.4 + i * 0.28, 0.98, s.z + 0.32, STEEL, 0.02);
  lamp(p, [s.x - 0.4, 0.98, s.z - 0.05, s.x + 0.4, 1.03, s.z + 0.05], 0xff9a3a, 1);
}

// The edge of what a trap reaches, marked on the floor so nobody has to guess where to stand.
export function zone(p: Parts, t: (typeof TRAPS)[number], peak = 0.9): void {
  const hue = t.slow > 0 ? 0x7fd0ff : t.dps > 100 ? 0xa8c8ff : 0xffd36a;
  const w = 0.09;
  lamp(p, [t.x0, 0.02, t.z0, t.x1, 0.03, t.z0 + w], hue, peak);
  lamp(p, [t.x0, 0.02, t.z1 - w, t.x1, 0.03, t.z1], hue, peak);
  lamp(p, [t.x0, 0.02, t.z0 + w, t.x0 + w, 0.03, t.z1 - w], hue, peak);
  lamp(p, [t.x1 - w, 0.02, t.z0 + w, t.x1, 0.03, t.z1 - w], hue, peak);
  for (let x = t.x0 + 0.8; x < t.x1 - 0.5; x += 1.6) p.metal.block(x - 0.1, 0.01, (t.z0 + t.z1) / 2 - 0.1, x + 0.1, 0.05, (t.z0 + t.z1) / 2 + 0.1, 0x20262c, 0.01);
}
