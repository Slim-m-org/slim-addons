import type { Box } from '../world.ts';
import { L1 } from '../yard.ts';
import { C, mix, tone, type Parts, type Rnd } from './yardparts.ts';

// The calciner: banded brick drum with buckstays, furnace doors at each gallery, a flared cap and a tall stack.
export function kiln(p: Parts, b: Box, r: Rnd): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  p.dull.block(x0 - 0.05, y0, z0 - 0.05, x1 + 0.05, y0 + 1.0, z1 + 0.05, C.concrete, 0.04);
  p.dull.block(x0 - 0.04, y0 + 1.0, z0 - 0.04, x1 + 0.04, y0 + 1.15, z1 + 0.04, mix(C.concrete, C.dark, 0.3), 0.02);
  // Brick courses: each band a little different, those low down stained.
  const bands = Math.round((y1 - y0 - 1.15) / 0.4);
  for (let i = 0; i < bands; i++) {
    const a = y0 + 1.15 + ((y1 - y0 - 1.15) * i) / bands;
    const c = y0 + 1.15 + ((y1 - y0 - 1.15) * (i + 1)) / bands - 0.015;
    const stain = i < 4 ? 0.35 : 0;
    p.dull.block(x0, a, z0, x1, c, z1, mix(tone(i % 3 === 0 ? 0xa05a3c : 0x8a4a32, r, 0.2), C.dark, stain), 0.025, i % 2 ? 0.02 : -0.02);
  }
  // Buckstays: steel uprights clamped round the drum, joined by tie bars.
  for (const t of [-1.9, -0.6, 0.6, 1.9]) {
    for (const s of [-1, 1]) {
      p.metal.block(cx + t - 0.09, y0 + 1.15, s > 0 ? z1 : z0 - 0.14, cx + t + 0.09, y1 - 0.1, s > 0 ? z1 + 0.14 : z0, C.tinDark, 0.02);
      p.metal.block(s > 0 ? x1 : x0 - 0.14, y0 + 1.15, cz + t - 0.09, s > 0 ? x1 + 0.14 : x0, y1 - 0.1, cz + t + 0.09, C.tinDark, 0.02);
    }
  }
  for (const y of [y0 + 2.6, y0 + 5.8, y1 - 0.9]) p.metal.block(x0 - 0.16, y, z0 - 0.16, x1 + 0.16, y + 0.14, z1 + 0.16, C.dark, 0.03);
  // Furnace doors: one per face at each gallery, with a hot slit and a hazard plate above.
  for (const ly of [4.4, 8.2]) {
    for (const [fx, fz, nx, nz] of [[cx, z1, 0, 1], [cx, z0, 0, -1], [x1, cz, 1, 0], [x0, cz, -1, 0]] as const) {
      const sx = nz !== 0 ? 0.62 : 0.02;
      const sz = nx !== 0 ? 0.62 : 0.02;
      const ox = nx * 0.04;
      const oz = nz * 0.04;
      p.metal.block(fx - sx - (nz !== 0 ? 0.1 : 0.04) + ox, ly + 0.02, fz - sz - (nx !== 0 ? 0.1 : 0.04) + oz, fx + sx + (nz !== 0 ? 0.1 : 0.04) + ox, ly + 2.2, fz + sz + (nx !== 0 ? 0.1 : 0.04) + oz, C.dark, 0.04);
      p.metal.block(fx - sx + ox * 1.4, ly + 0.1, fz - sz + oz * 1.4, fx + sx + ox * 1.4, ly + 2.0, fz + sz + oz * 1.4, 0x4a3a30, 0.04);
      p.glow.box(fx - (nz !== 0 ? 0.42 : 0.015) + ox * 1.65, ly + 0.9, fz - (nx !== 0 ? 0.42 : 0.015) + oz * 1.65, fx + (nz !== 0 ? 0.42 : 0.015) + ox * 1.65, ly + 1.0, fz + (nx !== 0 ? 0.42 : 0.015) + oz * 1.65, 0xff7a2a, 1.9);
      p.dull.box(fx - (nz !== 0 ? 0.5 : 0.01) + ox * 1.5, ly + 2.35, fz - (nx !== 0 ? 0.5 : 0.01) + oz * 1.5, fx + (nz !== 0 ? 0.5 : 0.01) + ox * 1.5, ly + 2.55, fz + (nx !== 0 ? 0.5 : 0.01) + oz * 1.5, C.hazard);
    }
  }
  // Pipes that rise up two corners and bend into the drum under the first gallery.
  const bend = L1 - 0.5;
  for (const [px, pz] of [[x0 - 0.35, z0 - 0.35], [x1 + 0.35, z1 + 0.35]]) {
    p.metal.bar([px, y0, pz], [px, bend, pz], 0.22, 0.22, 8, 0x7a6a5c);
    for (const y of [y0 + 0.8, y0 + 2.1]) p.metal.block(px - 0.28, y, pz - 0.28, px + 0.28, y + 0.14, pz + 0.28, C.dark, 0.05);
    p.metal.bar([px, bend, pz], [px + (px < cx ? 0.35 : -0.35), bend, pz + (pz < cz ? 0.35 : -0.35)], 0.22, 0.22, 8, 0x7a6a5c);
  }
  // Cap and stack, above anything that can be reached.
  p.dull.block(x0 - 0.5, y1, z0 - 0.5, x1 + 0.5, y1 + 0.45, z1 + 0.5, C.concrete, 0.1);
  p.metal.block(x0 - 0.1, y1 + 0.45, z0 - 0.1, x1 + 0.1, y1 + 1.0, z1 + 0.1, C.tinDark, 0.1);
  p.metal.bar([cx, y1 + 0.5, cz], [cx, y1 + 7.5, cz], 1.25, 0.95, 12, 0x8c7765);
  for (const y of [y1 + 2, y1 + 4, y1 + 6]) p.metal.bar([cx, y, cz], [cx, y + 0.22, cz], 1.12 - (y - y1) * 0.03, 1.12 - (y - y1) * 0.03, 12, C.dark);
  p.metal.bar([cx, y1 + 7.5, cz], [cx, y1 + 7.7, cz], 1.05, 1.05, 12, C.dark);
  p.glow.box(cx - 0.12, y1 + 7.7, cz - 0.12, cx + 0.12, y1 + 8.0, cz + 0.12, 0xff3a2a, 3);
  for (let y = y1 + 1.4; y < y1 + 7.2; y += 0.38) p.metal.bar([cx + 1.2, y, cz - 0.12], [cx + 1.2, y, cz + 0.12], 0.02, 0.02, 4, C.steel);
}
