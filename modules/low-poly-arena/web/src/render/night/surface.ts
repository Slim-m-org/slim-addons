import { Color } from 'three';
import { GeoBuilder } from '../geo.ts';
import type { Parts, Rect4, Slab, Style } from './kit.ts';

// One flat quad lying on the ground.
export function flat(g: GeoBuilder, x0: number, x1: number, z0: number, z1: number, y: number, c: Color): void {
  g.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], c);
}

// The whole field in a grid of tiles, each shaded by `colorAt`, which the map's snow or earth is made of.
export function groundTiles(p: Parts, half: number, colorAt: (cx: number, cz: number) => Color): void {
  const n = 64;
  const size = (half * 2 + 16) / n;
  const from = -half - 8;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x0 = from + i * size;
      const z0 = from + j * size;
      flat(p.dull, x0, x0 + size, z0, z0 + size, -0.02, colorAt(x0 + size / 2, z0 + size / 2));
    }
  }
}

// Flagstones or cobbles: square cells with a gap of joint between them.
export function paving(p: Parts, r: Rect4, y: number, cell: number, hex: number, shade: number, rnd: () => number, spread = 0.12): void {
  const [x0, x1, z0, z1] = r;
  const mortar = new Color(hex).multiplyScalar(0.3);
  flat(p.dull, x0, x1, z0, z1, y - 0.012, mortar);
  for (let x = x0; x < x1 - 0.01; x += cell) {
    for (let z = z0; z < z1 - 0.01; z += cell) {
      const c = new Color(hex).multiplyScalar(shade + rnd() * spread);
      flat(p.dull, x, Math.min(x + cell, x1) - 0.03, z, Math.min(z + cell, z1) - 0.03, y, c);
    }
  }
}

// Boards laid side by side across a rectangle, a seam between each; `across` says which way they run.
export function boards(p: Parts, r: Rect4, y: number, hex: number, shade: number, width = 0.3, across: 'x' | 'z' = 'x'): void {
  const [x0, x1, z0, z1] = r;
  const along = across === 'x' ? x1 - x0 : z1 - z0;
  const n = Math.max(1, Math.round(along / width));
  for (let i = 0; i < n; i++) {
    const a = (across === 'x' ? x0 : z0) + (along * i) / n;
    const b = (across === 'x' ? x0 : z0) + (along * (i + 1)) / n - 0.015;
    const c = new Color(hex).multiplyScalar(shade + ((i * 7) % 5) * 0.03);
    if (across === 'x') flat(p.dull, a, b, z0, z1, y, c);
    else flat(p.dull, x0, x1, a, b, y, c);
  }
}

// A deck: boards on a darker core, the way a loft, a pier and a floor are all built.
export function deck(p: Parts, b: Slab, hex: number, core: number, shade = 0.92): void {
  boards(p, [b.x0, b.x1, b.z0, b.z1], b.y1, hex, shade);
  p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1 - 0.01, b.z1, core, 0.03);
}

const BEVEL = 0.025;
const THIN = 0.6;

// A wall as courses of lapped boards or stone: per course, each side is a face with a bevel above and below it, so the joints catch the light without a whole bevelled block for each. The ends of a thin wall are plain.
export function courses(p: Parts, b: Slab, color: number, rnd: () => number, rowH: number, style: Style, cut = BEVEL): void {
  const h = b.y1 - b.y0;
  const n = Math.max(1, Math.round(h / rowH));
  const alongX = b.x1 - b.x0 >= b.z1 - b.z0;
  const thin = Math.min(b.x1 - b.x0, b.z1 - b.z0) < THIN;
  const g = p.dull;
  for (let i = 0; i < n; i++) {
    const y0 = b.y0 + (h * i) / n;
    const y1 = b.y0 + (h * (i + 1)) / n;
    const base = new Color(color).multiplyScalar(1 + style.jitter(rnd));
    const edge = base.clone().multiplyScalar(style.finish.wear);
    const c = Math.min(cut, (y1 - y0) * 0.45);
    g.inside = [(b.x0 + b.x1) / 2, (y0 + y1) / 2, (b.z0 + b.z1) / 2];
    // `onX` faces stand at a fixed x and run along z.
    const side = (onX: boolean, plane: number, step: number, u0: number, u1: number): void => {
      const at = (u: number, y: number, off = 0): number[] => (onX ? [plane + off, y, u] : [u, y, plane + off]);
      g.quad(at(u0, y0 + c), at(u1, y0 + c), at(u1, y1 - c), at(u0, y1 - c), base);
      g.quad(at(u0, y0, step), at(u1, y0, step), at(u1, y0 + c), at(u0, y0 + c), edge);
      g.quad(at(u0, y1 - c), at(u1, y1 - c), at(u1, y1, step), at(u0, y1, step), edge);
    };
    const [long0, long1, short0, short1] = alongX ? [b.x0, b.x1, b.z0, b.z1] : [b.z0, b.z1, b.x0, b.x1];
    side(!alongX, short0, c, long0, long1);
    side(!alongX, short1, -c, long0, long1);
    if (thin) {
      for (const u of [long0, long1]) {
        const at = (v: number, y: number): number[] => (alongX ? [u, y, v] : [v, y, u]);
        g.quad(at(short0, y0), at(short1, y0), at(short1, y1), at(short0, y1), base);
      }
    } else {
      side(alongX, long0, c, short0, short1);
      side(alongX, long1, -c, short0, short1);
    }
    g.inside = null;
  }
  g.quad([b.x0, b.y1, b.z0], [b.x0, b.y1, b.z1], [b.x1, b.y1, b.z1], [b.x1, b.y1, b.z0], new Color(color).multiplyScalar(1.1));
}

// A plinth along a wall's foot and a cap along its head: the two trims every town wall has.
export function trim(p: Parts, b: Slab, y0: number, y1: number, grow: number, hex: number, cut = 0.02): void {
  p.dull.block(b.x0 - grow, y0, b.z0 - grow, b.x1 + grow, y1, b.z1 + grow, hex, cut);
}
