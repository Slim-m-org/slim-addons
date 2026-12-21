import type { Box, Ramp } from '../world.ts';
import { hasRails, RAIL_OPEN } from '../world.ts';
import { C, flat, mix, tone, type Parts, type Rnd } from './yardparts.ts';

// A walkway of grating: a plate under it, a grid of cells on top, angle iron round the edge and beams below.
export function deck(p: Parts, b: Box, r: Rnd): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const w = x1 - x0;
  const d = z1 - z0;
  p.dull.box(x0 + 0.04, y0 + 0.08, z0 + 0.04, x1 - 0.04, y1 - 0.04, z1 - 0.04, 0x55504a);
  const nx = Math.max(1, Math.round(w / 0.75));
  const nz = Math.max(1, Math.round(d / 0.75));
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const a = x0 + (w * i) / nx;
      const c = z0 + (d * j) / nz;
      p.metal.block(a + 0.02, y1 - 0.045, c + 0.02, a + w / nx - 0.02, y1, c + d / nz - 0.02, tone(0x7b7f80, r, 0.2), 0.01, 0);
      p.dull.box(a + 0.1, y1 - 0.046, c + 0.1, a + w / nx - 0.1, y1 - 0.043, c + d / nz - 0.1, 0x1d1b19);
    }
  }
  const edge = 0.1;
  p.metal.block(x0 - 0.02, y0, z0 - 0.02, x1 + 0.02, y1 - 0.02, z0 + edge, C.tinDark, 0.02);
  p.metal.block(x0 - 0.02, y0, z1 - edge, x1 + 0.02, y1 - 0.02, z1 + 0.02, C.tinDark, 0.02);
  p.metal.block(x0 - 0.02, y0, z0 + edge, x0 + edge, y1 - 0.02, z1 - edge, C.tinDark, 0.02);
  p.metal.block(x1 - edge, y0, z0 + edge, x1 + 0.02, y1 - 0.02, z1 - edge, C.tinDark, 0.02);
  // Hazard paint along the long edges.
  const long = w > d;
  const len = long ? w : d;
  for (let t = 0; t < len - 0.3; t += 0.5) {
    const hex = Math.round(t / 0.5) % 2 ? C.hazard : 0x2a2622;
    if (long) for (const z of [z0 + 0.1, z1 - 0.2]) flat(p.dull, x0 + t, z, x0 + Math.min(t + 0.25, len), z + 0.1, y1 + 0.002, hex);
    else for (const x of [x0 + 0.1, x1 - 0.2]) flat(p.dull, x, z0 + t, x + 0.1, z0 + Math.min(t + 0.25, len), y1 + 0.002, hex);
  }
  // Beams below, across the short way.
  const k = Math.max(2, Math.round(len / 1.6));
  for (let i = 0; i <= k; i++) {
    const t = (len * i) / k;
    if (long) p.metal.box(x0 + Math.min(t, len - 0.1), y0 - 0.04, z0 + 0.1, x0 + Math.min(t, len - 0.1) + 0.1, y0 + 0.06, z1 - 0.1, C.dark);
    else p.metal.box(x0 + 0.1, y0 - 0.04, z0 + Math.min(t, len - 0.1), x1 - 0.1, y0 + 0.06, z0 + Math.min(t, len - 0.1) + 0.1, C.dark);
  }
}

// A round vessel in a square footprint: banded drum, hoops, manhole, ladder and a plate with its number.
export function tank(p: Parts, b: Box, hex: number, r: Rnd): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const h = y1 - y0;
  // A core behind the bands, so a shot through a seam meets steel and not the far side.
  p.metal.block(x0 + 0.08, y0, z0 + 0.08, x1 - 0.08, y1 - 0.02, z1 - 0.08, C.tinDark, Math.min(0.35, (x1 - x0) * 0.1));
  const rings = Math.max(2, Math.round(h / 0.62));
  for (let i = 0; i < rings; i++) {
    const a = y0 + (h * i) / rings;
    const c = y0 + (h * (i + 1)) / rings - 0.012;
    const col = i < rings * 0.35 ? mix(tone(hex, r, 0.1), C.rust, 0.3 + r() * 0.25) : tone(hex, r, 0.1);
    p.metal.block(x0 + 0.03, a, z0 + 0.03, x1 - 0.03, c, z1 - 0.03, col, Math.min(0.35, (x1 - x0) * 0.1), i % 2 ? 0.03 : -0.03);
  }
  for (const y of [y0, y1 - 0.22]) p.metal.block(x0 - 0.04, y, z0 - 0.04, x1 + 0.04, y + 0.18, z1 + 0.04, C.dark, 0.3);
  // Whoever stands on a vessel stands in these, so the lid and the manhole stay under 15 cm.
  p.metal.block(x0 + 0.25, y1, z0 + 0.25, x1 - 0.25, y1 + 0.05, z1 - 0.25, C.tinDark, 0.02);
  p.metal.block(x0 + (x1 - x0) / 2 - 0.35, y1 + 0.05, z0 + (z1 - z0) / 2 - 0.35, x0 + (x1 - x0) / 2 + 0.35, y1 + 0.13, z0 + (z1 - z0) / 2 + 0.35, C.steel, 0.03);
  const cx = (x0 + x1) / 2;
  p.metal.bar([x1 + 0.08, y0, z0 + 0.35], [x1 + 0.08, y1 - 0.2, z0 + 0.35], 0.03, 0.03, 5, C.steel);
  p.metal.bar([x1 + 0.08, y0, z0 + 0.7], [x1 + 0.08, y1 - 0.2, z0 + 0.7], 0.03, 0.03, 5, C.steel);
  for (let y = y0 + 0.3; y < y1 - 0.2; y += 0.32) p.metal.bar([x1 + 0.08, y, z0 + 0.35], [x1 + 0.08, y, z0 + 0.7], 0.018, 0.018, 4, C.steel);
  // A valve and a pipe stub at the foot.
  p.metal.bar([cx, y0 + 0.4, z1], [cx, y0 + 0.4, z1 + 0.08], 0.05, 0.05, 6, C.tinDark);
  p.metal.bar([cx, y0 + 0.4, z1 + 0.08], [cx + 0.45, y0 + 0.4, z1 + 0.08], 0.05, 0.05, 6, C.tinDark);
  p.metal.block(cx + 0.4, y0 + 0.28, z1 + 0.02, cx + 0.6, y0 + 0.6, z1 + 0.13, C.hazard, 0.03);
  p.dull.box(cx - 0.6, y0 + h * 0.62, z0 - 0.006, cx + 0.6, y0 + h * 0.62 + 0.5, z0 - 0.001, C.cream);
}

// A silo: a ribbed bin, a lid with a hatch, a ladder with a cage, and rust where the salt weeps.
export function hopper(p: Parts, b: Box, r: Rnd): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const w = x1 - x0;
  const d = z1 - z0;
  p.metal.block(x0 + 0.02, y0, z0 + 0.02, x1 - 0.02, y1, z1 - 0.02, mix(0xa8654a, C.dark, 0.2), 0.1);
  const n = Math.max(3, Math.round(w / 0.42));
  for (let i = 0; i < n; i++) {
    const a = x0 + (w * (i + 0.5)) / n;
    const col = tone(i % 3 === 0 ? C.rust : 0xa8654a, r, 0.14);
    p.metal.block(a - 0.09, y0 + 0.1, z0 - 0.025, a + 0.09, y1 - 0.1, z0, col, 0.015);
    p.metal.block(a - 0.09, y0 + 0.1, z1, a + 0.09, y1 - 0.1, z1 + 0.025, col, 0.015);
  }
  for (let j = 0; j < Math.max(2, Math.round(d / 0.5)); j++) {
    const c = z0 + 0.3 + j * 0.5;
    if (c < z1 - 0.2) for (const x of [x0 - 0.025, x1]) p.metal.block(x, y0 + 0.1, c - 0.09, x + 0.025, y1 - 0.1, c + 0.09, tone(0xa8654a, r, 0.14), 0.015);
  }
  for (const y of [y0 + 0.35, (y0 + y1) / 2, y1 - 0.5]) p.metal.block(x0 - 0.05, y, z0 - 0.05, x1 + 0.05, y + 0.1, z1 + 0.05, C.dark, 0.04);
  p.metal.block(x0 - 0.08, y1 - 0.14, z0 - 0.08, x1 + 0.08, y1 + 0.05, z1 + 0.08, C.tinDark, 0.05);
  p.metal.block(x0 + w / 2 - 0.4, y1 + 0.05, z0 + d / 2 - 0.4, x0 + w / 2 + 0.4, y1 + 0.13, z0 + d / 2 + 0.4, C.steel, 0.03);
  p.metal.bar([x0 + 0.5, y1 + 0.05, z1 - 0.5], [x0 + 0.5, y1 + 0.14, z1 - 0.5], 0.04, 0.04, 5, C.steel);
  // Salt weep stains down the front.
  for (let i = 0; i < 5; i++) {
    const a = x0 + w * (0.1 + 0.8 * r());
    p.dull.box(a, y1 - 1.6 * (0.4 + r()), z1 + 0.03, a + 0.1 + r() * 0.15, y1 - 0.25, z1 + 0.036, C.salt);
  }
}

export function pipe(p: Parts, b: Box, r: Rnd): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const alongX = x1 - x0 > z1 - z0;
  const len = alongX ? x1 - x0 : z1 - z0;
  const girth = Math.min(x1 - x0, z1 - z0);
  const cut = Math.min(girth * 0.3, 0.45);
  const seg = Math.max(1, Math.round(len / 2));
  for (let i = 0; i < seg; i++) {
    const a = (len * i) / seg;
    const c = (len * (i + 1)) / seg - 0.03;
    const col = mix(tone(0x8a6a50, r, 0.2), C.rust, r() * 0.5);
    if (alongX) p.metal.block(x0 + a, y0, z0, x0 + c, y1, z1, col, cut);
    else p.metal.block(x0, y0, z0 + a, x1, y1, z0 + c, col, cut);
    if (i > 0) {
      const f = 0.07;
      if (alongX) p.metal.block(x0 + a - f, y0 - 0.03, z0 - 0.04, x0 + a + f, y1 + 0.03, z1 + 0.04, C.dark, cut);
      else p.metal.block(x0 - 0.04, y0 - 0.03, z0 + a - f, x1 + 0.04, y1 + 0.03, z0 + a + f, C.dark, cut);
    }
  }
  for (const t of [0.5, len - 0.5]) {
    const m = alongX ? x0 + t : z0 + t;
    if (alongX) p.metal.block(m - 0.1, y0 - 0.1, z0 + girth * 0.1, m + 0.1, y0 + girth * 0.2, z1 - girth * 0.1, C.dark, 0.03);
    else p.metal.block(x0 + girth * 0.1, y0 - 0.1, m - 0.1, x1 - girth * 0.1, y0 + girth * 0.2, m + 0.1, C.dark, 0.03);
  }
  // A drip of brine crust under a joint.
  if (len > 2) flat(p.dull, x0 + 1.2, z0 - 0.1, x0 + 1.9, z0 + 0.15, y0 + 0.003, C.salt);
}

export function conveyor(p: Parts, b: Box, r: Rnd): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const alongX = x1 - x0 > z1 - z0;
  const len = alongX ? x1 - x0 : z1 - z0;
  const rail = 0.08;
  if (alongX) {
    p.metal.block(x0, y0, z0, x1, y1, z0 + rail, C.tinDark, 0.02);
    p.metal.block(x0, y0, z1 - rail, x1, y1, z1, C.tinDark, 0.02);
    p.dull.box(x0, y1 - 0.12, z0 + rail, x1, y1 - 0.06, z1 - rail, 0x211f1c);
  } else {
    p.metal.block(x0, y0, z0, x0 + rail, y1, z1, C.tinDark, 0.02);
    p.metal.block(x1 - rail, y0, z0, x1, y1, z1, C.tinDark, 0.02);
    p.dull.box(x0 + rail, y1 - 0.12, z0, x1 - rail, y1 - 0.06, z1, 0x211f1c);
  }
  for (let t = 0.15; t < len; t += 0.55) {
    if (alongX) p.metal.bar([x0 + t, y1 - 0.1, z0 + rail], [x0 + t, y1 - 0.1, z1 - rail], 0.04, 0.04, 6, tone(C.steel, r, 0.2));
    else p.metal.bar([x0 + rail, y1 - 0.1, z0 + t], [x1 - rail, y1 - 0.1, z0 + t], 0.04, 0.04, 6, tone(C.steel, r, 0.2));
  }
  // A drive motor at one end and salt spilled on the belt.
  const mx = alongX ? x1 - 0.5 : (x0 + x1) / 2;
  const mz = alongX ? (z0 + z1) / 2 : z1 - 0.5;
  p.metal.block(mx - 0.3, y0 - 0.04, mz - 0.3, mx + 0.3, y0 + 0.1, mz + 0.3, C.blue, 0.06);
  for (let i = 0; i < 4; i++) {
    const t = len * (0.15 + 0.7 * r());
    if (alongX) p.dull.box(x0 + t, y1 - 0.06, z0 + rail, x0 + t + 0.5, y1 - 0.01, z1 - rail, C.salt);
    else p.dull.box(x0 + rail, y1 - 0.06, z0 + t, x1 - rail, y1 - 0.01, z0 + t + 0.5, C.salt);
  }
}

// A loading dock: concrete with a steel nosing, rubber bumpers and a painted bay number.
export function dock(p: Parts, b: Box, r: Rnd): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const h = y1 - y0;
  p.dull.block(x0, y0, z0, x1, y1, z1, tone(C.concrete, r, 0.12), 0.05);
  if (h < 1.1 && Math.min(x1 - x0, z1 - z0) < 1) {
    p.dull.block(x0, y0, z0, x1, y1, z1, tone(C.concrete, r, 0.12), 0.05);
    for (let t = 0.2; t < Math.max(x1 - x0, z1 - z0) - 0.4; t += 1.4) {
      if (x1 - x0 > z1 - z0) p.dull.box(x0 + t, y1 - 0.34, z0 - 0.004, x0 + t + 0.5, y1 - 0.24, z0, C.hazard);
      else p.dull.box(x0 - 0.004, y1 - 0.34, z0 + t, x0, y1 - 0.24, z0 + t + 0.5, C.hazard);
    }
    return;
  }
  p.metal.block(x0 - 0.04, y1 - 0.12, z0 - 0.04, x1 + 0.04, y1 + 0.01, z0 + 0.1, C.hazard, 0.02);
  for (let t = x0 + 0.8; t < x1 - 0.6; t += 2.2) {
    p.dull.block(t, y0 + 0.2, z0 - 0.05, t + 0.5, y0 + 0.7, z0, 0x2a2622, 0.02);
    p.dull.box(t + 0.05, y0 + 0.75, z0 - 0.004, t + 0.45, y0 + 0.9, z0, C.cream);
  }
  // Floor stencil: yellow lane edge and a loading mark.
  const lane = Math.min(0.8, (z1 - z0) * 0.3);
  for (let t = 0; t < x1 - x0 - 0.5; t += 0.7) flat(p.dull, x0 + t + 0.25, z0 + lane, x0 + t + 0.6, z0 + lane + 0.1, y1 + 0.003, C.hazard);
}

export function salt(p: Parts, b: Box, r: Rnd): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  p.dull.block(x0, y0, z0, x1, y1, z1, tone(C.salt, r, 0.1), Math.min(0.25, (y1 - y0) * 0.3), r() * 0.06);
  for (let i = 0; i < 8; i++) {
    const x = x0 + 0.2 + r() * (x1 - x0 - 0.4);
    const z = z0 + 0.2 + r() * (z1 - z0 - 0.4);
    p.dull.block(x, y1 - 0.01, z, x + 0.18, y1 + 0.09, z + 0.18, mix(C.salt, 0xf8f4ea, r()), 0.04);
  }
}

// Stairs: a wedge with a tread edge, a stringer and a handrail on each side.
export function stairTrim(p: Parts, r: Ramp, hex: number): void {
  const along = r.axis;
  const lo = along === 'z' ? (r.hiAt === r.z0 ? r.z1 : r.z0) : r.hiAt === r.x0 ? r.x1 : r.x0;
  const len = Math.abs(lo - r.hiAt);
  const sign = Math.sign(lo - r.hiAt);
  const [s0, s1] = along === 'z' ? [r.x0, r.x1] : [r.z0, r.z1];
  const n = Math.max(2, Math.round(len / 0.5));
  const y = (t: number): number => r.yHi + (r.yLo - r.yHi) * t;
  for (let i = 0; i < n; i++) {
    const c = r.hiAt + sign * len * ((i + 0.5) / n);
    const h = y((i + 0.5) / n);
    const a = c - sign * (len / n) * 0.45;
    const b = c + sign * (len / n) * 0.45;
    const [t0, t1] = a < b ? [a, b] : [b, a];
    if (along === 'z') p.metal.block(s0 + 0.12, h - 0.03, t0, s1 - 0.12, h + 0.025, t1, i % 2 ? 0x74787a : 0x686c6e, 0.01);
    else p.metal.block(t0, h - 0.03, s0 + 0.12, t1, h + 0.025, s1 - 0.12, i % 2 ? 0x74787a : 0x686c6e, 0.01);
  }
  if (!hasRails(r)) return;
  const cut = Math.min(RAIL_OPEN, len / 3);
  const yAt = (u: number): number => r.yLo + ((r.yHi - r.yLo) * u) / len;
  const at = (u: number): number => lo - sign * u;
  for (const s of [s0 - 0.06, s1 + 0.06]) {
    const a = along === 'z' ? [s, yAt(len - cut) + 0.05, at(len - cut)] : [at(len - cut), yAt(len - cut) + 0.05, s];
    const b = along === 'z' ? [s, yAt(cut) + 0.05, at(cut)] : [at(cut), yAt(cut) + 0.05, s];
    p.metal.bar(a, b, 0.05, 0.05, 6, hex);
    const up = (v: number[], dy: number): number[] => [v[0], v[1] + dy, v[2]];
    p.metal.bar(up(a, 0.95), up(b, 0.95), 0.035, 0.035, 6, C.hazard);
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      p.metal.bar(q, up(q, 0.95), 0.025, 0.025, 5, C.tinDark);
    }
  }
}

// Painted ramp into a channel: sloped, with hazard edge.
export function channelRamp(p: Parts, r: Ramp): void {
  const along = r.axis;
  const [s0, s1] = along === 'z' ? [r.x0, r.x1] : [r.z0, r.z1];
  const lo = along === 'z' ? (r.hiAt === r.z0 ? r.z1 : r.z0) : r.hiAt === r.x0 ? r.x1 : r.x0;
  const len = Math.abs(lo - r.hiAt);
  const sign = Math.sign(lo - r.hiAt);
  const n = Math.round(len / 0.45);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const c = r.hiAt + sign * len * t;
    const h = r.yHi + (r.yLo - r.yHi) * t;
    if (along === 'z') p.metal.box(s0 + 0.1, h + 0.012, c - 0.03, s1 - 0.1, h + 0.026, c + 0.03, 0x4a4e50);
    else p.metal.box(c - 0.03, h + 0.012, s0 + 0.1, c + 0.03, h + 0.026, s1 - 0.1, 0x4a4e50);
  }
}
