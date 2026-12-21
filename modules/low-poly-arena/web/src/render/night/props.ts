import { Color } from 'three';
import { GLOW_GAIN, LAMP_COLD, LAMP_WARM, STEEL, shell, turned, type Parts } from './kit.ts';

// A glow level that puts a colour's brightest channel at `peak` after the glow material's gain, so a lit face stays its own colour instead of blowing out white.
export function glowAt(hex: number, peak: number): number {
  const c = new Color(hex);
  return peak / (Math.max(c.r, c.g, c.b) * GLOW_GAIN) - 1;
}

const WOOD = 0x6a5238;
const STAVE = 0x5a4430;
const HOOP = 0x2a2d31;
const CAST = 0x23272c;

// A cast iron street lamp: a plinth, a flared shaft, and a lantern of four corner posts round a glass, under a little roof.
export function postLamp(p: Parts, x: number, y: number, z: number, hex = LAMP_WARM): void {
  shell(p.metal, [x - 0.2, 0, z - 0.2, x + 0.2, 0.26, z + 0.2], CAST, ['y0']);
  p.metal.bar([x, 0.26, z], [x, 0.95, z], 0.12, 0.06, 6, CAST, false);
  p.metal.bar([x, 0.95, z], [x, y - 0.4, z], 0.052, 0.044, 6, 0x2b3036, false);
  shell(p.metal, [x - 0.1, y - 0.46, z - 0.1, x + 0.1, y - 0.38, z + 0.1], CAST);
  shell(p.metal, [x - 0.19, y - 0.38, z - 0.19, x + 0.19, y - 0.33, z + 0.19], CAST, ['y1']);
  p.glow.box(x - 0.13, y - 0.33, z - 0.13, x + 0.13, y - 0.03, z + 0.13, hex, glowAt(hex, 1.15));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.metal.bar([x + sx * 0.16, y - 0.33, z + sz * 0.16], [x + sx * 0.16, y - 0.02, z + sz * 0.16], 0.014, 0.014, 4, CAST, false);
  p.metal.bar([x, y - 0.02, z], [x, y + 0.2, z], 0.27, 0.04, 4, CAST, false);
}

// A lantern hung from a beam by a chain, under a conical shade.
export function hungLamp(p: Parts, x: number, y: number, z: number, top: number, hex = LAMP_WARM): void {
  p.metal.bar([x, top, z], [x, y + 0.34, z], 0.01, 0.01, 3, CAST, false);
  p.metal.bar([x, y + 0.34, z], [x, y + 0.2, z], 0.2, 0.04, 6, CAST, false);
  p.glow.box(x - 0.09, y, z - 0.09, x + 0.09, y + 0.2, z + 0.09, hex, glowAt(hex, 1.1));
  shell(p.metal, [x - 0.12, y - 0.03, z - 0.12, x + 0.12, y, z + 0.12], CAST, ['y1']);
}

// A floodlight on a mast: a housing with a hood over a pale lens, facing the yard.
export function floodLamp(p: Parts, x: number, y: number, z: number, hex = LAMP_COLD): void {
  shell(p.metal, [x - 0.12, 0, z - 0.12, x + 0.12, 0.2, z + 0.12], CAST, ['y0']);
  p.metal.bar([x, 0.2, z], [x, y - 0.12, z], 0.065, 0.045, 6, 0x3a4047, false);
  shell(p.metal, [x - 0.3, y - 0.12, z - 0.2, x + 0.3, y + 0.12, z + 0.2], 0x2f353b);
  shell(p.metal, [x - 0.34, y + 0.12, z - 0.24, x + 0.34, y + 0.17, z + 0.24], CAST);
  p.glow.box(x - 0.24, y - 0.09, z + 0.2, x + 0.24, y + 0.09, z + 0.21, hex, glowAt(hex, 0.8));
}

// An iron bowl on three legs with logs and embers in it; the light and the sparks are the lamp's own.
export function brazier(p: Parts, x: number, z: number, y = 0.9): void {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    p.metal.bar([x + Math.cos(a) * 0.3, 0, z + Math.sin(a) * 0.3], [x + Math.cos(a) * 0.1, y - 0.28, z + Math.sin(a) * 0.1], 0.035, 0.03, 5, CAST);
  }
  p.metal.bar([x, y - 0.32, z], [x, y - 0.1, z], 0.2, 0.34, 10, 0x2f3338);
  p.metal.bar([x, y - 0.1, z], [x, y + 0.02, z], 0.36, 0.38, 10, STEEL, false);
  p.dull.bar([x - 0.12, y + 0.0, z], [x + 0.14, y + 0.12, z + 0.05], 0.06, 0.06, 5, 0x3a2a1c);
  p.dull.bar([x, y + 0.0, z - 0.12], [x + 0.05, y + 0.14, z + 0.14], 0.055, 0.055, 5, 0x33261a);
  p.glow.box(x - 0.2, y + 0.04, z - 0.2, x + 0.2, y + 0.3, z + 0.2, 0xff8a38, glowAt(0xff8a38, 1.1));
  p.glow.box(x - 0.1, y + 0.3, z - 0.1, x + 0.1, y + 0.5, z + 0.1, 0xffc070, glowAt(0xffc070, 1.2));
}

// A cask: bulged staves, three hoops and a lid, standing on the ground.
export function barrel(p: Parts, x: number, z: number, tall: number, r = 0.31): void {
  p.dull.bar([x, 0, z], [x, tall * 0.5, z], r * 0.86, r, 10, STAVE);
  p.dull.bar([x, tall * 0.5, z], [x, tall, z], r, r * 0.86, 10, STAVE);
  p.dull.bar([x, tall, z], [x, tall + 0.015, z], r * 0.8, r * 0.8, 10, 0x7a6144);
  for (const k of [0.14, 0.5, 0.86]) {
    const rr = r * (k === 0.5 ? 1.02 : 0.9);
    p.metal.bar([x, tall * k - 0.025, z], [x, tall * k + 0.025, z], rr + 0.01, rr + 0.01, 10, HOOP, false);
  }
}

// A slatted crate: four corner battens and boards between them, with a lid.
export function crate(p: Parts, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex = WOOD): void {
  const t = 0.07;
  p.dull.block(x0 + 0.02, y0 + 0.02, z0 + 0.02, x1 - 0.02, y1 - 0.02, z1 - 0.02, new Color(hex).multiplyScalar(0.55).getHex(), 0.02);
  for (const [bx, bz] of [[x0, z0], [x1 - t, z0], [x0, z1 - t], [x1 - t, z1 - t]]) p.dull.block(bx, y0, bz, bx + t, y1, bz + t, hex, 0.012);
  const rows = Math.max(2, Math.round((y1 - y0) / 0.2));
  for (let i = 0; i < rows; i++) {
    const a = y0 + 0.04 + ((y1 - y0 - 0.08) * i) / rows;
    const b = y0 + 0.04 + ((y1 - y0 - 0.08) * (i + 1)) / rows - 0.02;
    const c = new Color(hex).multiplyScalar(0.9 + (i % 3) * 0.08).getHex();
    p.dull.block(x0 + t, a, z0 - 0.012, x1 - t, b, z0 + 0.02, c, 0.01);
    p.dull.block(x0 + t, a, z1 - 0.02, x1 - t, b, z1 + 0.012, c, 0.01);
    p.dull.block(x0 - 0.012, a, z0 + t, x0 + 0.02, b, z1 - t, c, 0.01);
    p.dull.block(x1 - 0.02, a, z0 + t, x1 + 0.012, b, z1 - t, c, 0.01);
  }
  p.dull.block(x0 - 0.015, y1 - 0.05, z0 - 0.015, x1 + 0.015, y1, z1 + 0.015, hex, 0.015);
}

// A bench or stool seat on four legs, in a frame turned by `yaw` about its centre.
export function table(p: Parts, cx: number, y: number, cz: number, yaw: number, w: number, d: number, h: number, top = WOOD): void {
  const at = turned(cx, cz, yaw);
  const put = (u0: number, v0: number, u1: number, v1: number, y0: number, y1: number, hex: number, g = p.dull, cut = 0.012): void => {
    const a = at(u0, v0);
    const b = at(u1, v1);
    g.block(Math.min(a[0], b[0]), y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), y1, Math.max(a[1], b[1]), hex, cut);
  };
  put(-w / 2, -d / 2, w / 2, d / 2, y + h - 0.07, y + h, top, p.dull, 0.02);
  put(-w / 2 + 0.03, -d / 2 + 0.03, w / 2 - 0.03, d / 2 - 0.03, y + h - 0.14, y + h - 0.07, 0x3a2e22);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(sx * (w / 2 - 0.09) - 0.04, sz * (d / 2 - 0.09) - 0.04, sx * (w / 2 - 0.09) + 0.04, sz * (d / 2 - 0.09) + 0.04, y, y + h - 0.14, 0x3a2e22);
}

// Low heaps of chunks and a few boards, shallow enough that a body walks through them.
export function debris(p: Parts, x: number, z: number, w: number, d: number, rnd: () => number, hex = 0x8c8270): void {
  const n = Math.round(w * d * 4);
  for (let i = 0; i < n; i++) {
    const s = 0.07 + rnd() * 0.16;
    const px = x + (rnd() - 0.5) * w;
    const pz = z + (rnd() - 0.5) * d;
    const grey = new Color(hex).multiplyScalar(0.7 + rnd() * 0.5).getHex();
    p.dull.box(px - s, 0, pz - s * (0.7 + rnd() * 0.5), px + s, Math.min(0.14, s * (0.5 + rnd())), pz + s * (0.7 + rnd() * 0.5), grey);
  }
  for (let i = 0; i < 2; i++) {
    const px = x + (rnd() - 0.5) * w;
    const pz = z + (rnd() - 0.5) * d;
    const len = 0.5 + rnd() * 0.5;
    const flip = rnd() < 0.5;
    p.dull.box(px - (flip ? len : 0.05) / 2, 0.02, pz - (flip ? 0.05 : len) / 2, px + (flip ? len : 0.05) / 2, 0.07, pz + (flip ? 0.05 : len) / 2, 0x6a5238);
  }
}
