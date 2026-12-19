import type { BufferGeometry } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { GeoBuilder } from './geo.ts';

const WOOD = [0x8a6240, 0x75502f, 0x9a7048, 0x664528];
const PAINTED = [0x2f6f6a, 0x8f3a30, 0xb08a3c];
const CORE = 0x2b2119;
const BEAM = 0x3d2c1e;
const RED = 0xb8382c;
const WHITE = 0xd9d2c0;

// A street closed off with doors and floorboards: solid all the way through, like the box it stands for, with a striped rail that says it can be opened.
export function barricade(sx: number, sy: number, sz: number, seed: number): BufferGeometry {
  const g = new GeoBuilder();
  const rnd = mulberry32(seed);
  const along = sx >= sz;
  const half = (along ? sx : sz) / 2;
  const deep = (along ? sz : sx) / 2;
  const put = (a0: number, a1: number, y0: number, y1: number, d0: number, d1: number, color: number): void => {
    const b = [y0 - sy / 2, y1 - sy / 2];
    if (along) g.box(a0, b[0], d0, a1, b[1], d1, color, 0);
    else g.box(d0, b[0], a0, d1, b[1], a1, color, 0);
  };
  put(-half, half, 0, sy - 0.35, -deep * 0.6, deep * 0.6, CORE);
  for (const side of [-1, 1]) {
    const face = (from: number, to: number): [number, number] => (side < 0 ? [-to, -from] : [from, to]);
    for (let a = -half; a < half - 0.05;) {
      const wide = Math.min(half - a, 0.28 + rnd() * 0.3);
      const color = rnd() < 0.16 ? PAINTED[Math.floor(rnd() * PAINTED.length)] : WOOD[Math.floor(rnd() * WOOD.length)];
      put(a + 0.012, a + wide - 0.012, rnd() * 0.06, sy - rnd() * 0.34, ...face(deep * 0.6, deep * (0.82 + rnd() * 0.16)), color);
      a += wide;
    }
    for (const y of [0.35, sy - 0.62]) put(-half, half, y, y + 0.15, ...face(deep, deep + 0.04), BEAM);
    const stripes = Math.max(2, Math.round((half * 2) / 0.55));
    const step = (half * 2) / stripes;
    for (let i = 0; i < stripes; i++) put(-half + i * step, -half + (i + 1) * step, 1.02, 1.22, ...face(deep, deep + 0.05), i % 2 ? WHITE : RED);
  }
  return g.build();
}
