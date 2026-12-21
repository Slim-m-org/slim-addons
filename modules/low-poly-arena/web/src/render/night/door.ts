import { type BufferGeometry } from 'three';
import { GeoBuilder } from '../geo.ts';

const LEAF = 0x59646e;
const PANEL = 0x6a7681;
const STRAP = 0x2a3138;
const RIVET = 0x8a949e;
const HAZARD = [0xd9a52b, 0x2a2d31];

// A steel door in its own frame, centred on the origin and filling the box it stands for: raised panels each face, a pair of straps with rivets, a handle bar and a hazard stripe at the foot.
export function doorGeometry(sx: number, sy: number, sz: number): BufferGeometry {
  const g = new GeoBuilder();
  const along = sx >= sz;
  const half = (along ? sx : sz) / 2;
  const deep = (along ? sz : sx) / 2;
  const put = (a0: number, a1: number, y0: number, y1: number, d0: number, d1: number, hex: number, cut = 0.012): void => {
    const lo = y0 - sy / 2;
    const hi = y1 - sy / 2;
    const make = cut > 0 ? g.block.bind(g) : (...a: Parameters<GeoBuilder['box']>) => g.box(...a);
    if (along) make(a0, lo, d0, a1, hi, d1, hex, cut);
    else make(d0, lo, a0, d1, hi, a1, hex, cut);
  };
  put(-half, half, 0, sy, -deep, deep, LEAF, 0.02);
  for (const side of [-1, 1]) {
    const face = (d: number, t = 0.03): [number, number] => (side < 0 ? [-d - t, -d] : [d, d + t]);
    const near = face(deep - 0.01);
    const x0 = -half * 0.82;
    const x1 = half * 0.82;
    const mid = (x0 + x1) / 2;
    for (const [a, b] of [[x0, mid - 0.04], [mid + 0.04, x1]]) {
      put(a, b, sy * 0.1, sy * 0.46, near[0], near[1], PANEL);
      put(a, b, sy * 0.54, sy * 0.9, near[0], near[1], PANEL);
    }
    for (const y of [sy * 0.16, sy * 0.8]) {
      put(-half, half, y, y + 0.1, ...face(deep + 0.01), STRAP, 0.01);
      for (let a = -half + 0.12; a < half - 0.08; a += 0.22) put(a - 0.025, a + 0.025, y + 0.03, y + 0.07, ...face(deep + 0.035, 0.015), RIVET, 0);
    }
    put(half * 0.62 - 0.04, half * 0.62 + 0.04, sy * 0.4, sy * 0.62, ...face(deep + 0.01), STRAP, 0.01);
    const stripe = (half * 2) / 6;
    for (let i = 0; i < 6; i++) put(-half + i * stripe, -half + (i + 1) * stripe, 0, 0.14, ...face(deep - 0.01), HAZARD[i % 2], 0.004);
  }
  return g.build();
}
