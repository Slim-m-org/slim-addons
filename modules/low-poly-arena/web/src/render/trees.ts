import { Color, Vector3, type BufferGeometry } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { GeoBuilder } from './geo.ts';

function ring(x: number, y: number, z: number, r: number, n: number, off: number, wobble: (i: number) => number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + off) / n) * Math.PI * 2;
    const k = r * wobble(i);
    out.push([x + Math.cos(a) * k, y + (wobble(i) - 1) * r * 0.5, z + Math.sin(a) * k]);
  }
  return out;
}

export function tube(g: GeoBuilder, from: [number, number, number], to: [number, number, number], r0: number, r1: number, n: number, hex: number): void {
  const one = (): number => 1;
  const a = ring(...from, r0, n, 0, one);
  const b = ring(...to, r1, n, 0, one);
  const base = new Color(hex);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    g.inside = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    g.quad(a[i], a[j], b[j], b[i], base.clone().multiplyScalar(0.88 + ((i * 5) % 4) * 0.07));
  }
  g.inside = null;
}

// Turns leaf normals partly away from the trunk, so that a crown is lit as one soft mass with facets still showing.
export function soften(geo: BufferGeometry, centre: (y: number) => number, amount = 0.62): BufferGeometry {
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  const v = new Vector3();
  const out = new Vector3();
  for (let i = 0; i < n.count; i++) {
    out.set(p.getX(i) * 2.2, p.getY(i) - centre(p.getY(i)), p.getZ(i) * 2.2).normalize();
    v.set(n.getX(i), n.getY(i), n.getZ(i)).lerp(out, amount).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}

// Unit trees: one metre tall and wide, scaled per instance. Trunks and leaves are apart so that only leaves take the tint.
export function pine(seed: number): { wood: BufferGeometry; leaf: BufferGeometry } {
  const rnd = mulberry32(seed);
  const wood = new GeoBuilder();
  tube(wood, [0, -0.06, 0], [0, 0.94, 0], 0.028, 0.006, 8, 0x6a4c36);
  for (let i = 0; i < 7; i++) {
    const a = rnd() * 6.28;
    const y = 0.16 + rnd() * 0.12;
    tube(wood, [0, y, 0], [Math.cos(a) * 0.09, y + 0.012, Math.sin(a) * 0.09], 0.005, 0.002, 4, 0x5b4231);
  }
  const leaf = new GeoBuilder();
  const tiers = 11;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = 0.2 + f * 0.69;
    const r = 0.205 * (1 - f) ** 0.8 + 0.022;
    const tall = 0.15 - f * 0.05;
    const n = 14;
    const jag = Array.from({ length: n }, (_, i) => (i & 1 ? 0.66 : 1) * (0.84 + rnd() * 0.3));
    const rim = ring(0, y, 0, r, n, rnd(), (i) => jag[i]);
    const tone = new Color(0x2c5a34).lerp(new Color(0x5d8a45), f * 0.6);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const shade = tone.clone().multiplyScalar(0.84 + rnd() * 0.26);
      leaf.tri(rim[j], rim[i], [0, y + tall, 0], shade);
      leaf.tri(rim[i], rim[j], [0, y + tall * 0.3, 0], shade.clone().multiplyScalar(0.6));
    }
  }
  return { wood: wood.build(), leaf: soften(leaf.build(), () => 0.28) };
}

export function blob(g: GeoBuilder, cx: number, cy: number, cz: number, r: number, hex: number, rnd: () => number): void {
  const n = 8;
  const rings = [-0.8, -0.25, 0.35, 0.85].map((k) => ring(cx, cy + k * r * 0.8, cz, r * Math.sqrt(1 - k * k), n, rnd(), () => 0.88 + rnd() * 0.24));
  const base = new Color(hex);
  const tint = (): Color => base.clone().multiplyScalar(0.82 + rnd() * 0.3);
  g.inside = [cx, cy, cz];
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      g.tri(rings[k][i], rings[k][j], rings[k + 1][i], tint());
      g.tri(rings[k][j], rings[k + 1][j], rings[k + 1][i], tint());
    }
  }
  for (let i = 0; i < n; i++) {
    g.tri(rings[0][i], rings[0][(i + 1) % n], [cx, cy - r * 0.85, cz], tint().multiplyScalar(0.7));
    g.tri(rings[3][i], rings[3][(i + 1) % n], [cx, cy + r * 0.85, cz], tint().multiplyScalar(1.08));
  }
  g.inside = null;
}

export function birch(): { wood: BufferGeometry; leaf: BufferGeometry } {
  const rnd = mulberry32(5);
  const wood = new GeoBuilder();
  tube(wood, [0, -0.06, 0], [0, 0.85, 0], 0.024, 0.008, 8, 0xd9d4c6);
  for (let i = 0; i < 7; i++) {
    const y = 0.06 + i * 0.075;
    const r = 0.0244 - 0.0176 * (y + 0.06);
    tube(wood, [0, y, 0], [0, y + 0.006, 0], r, r, 8, 0x3b3833);
  }
  const leaf = new GeoBuilder();
  for (const [x, y, z, r] of [[0, 0.62, 0, 0.17], [0.1, 0.72, 0.06, 0.13], [-0.1, 0.74, -0.04, 0.13], [0.02, 0.86, 0, 0.13], [-0.03, 0.58, 0.11, 0.1]]) blob(leaf, x, y, z, r, 0x7f9440, rnd);
  return { wood: wood.build(), leaf: soften(leaf.build(), () => 0.66) };
}

export function snag(): BufferGeometry {
  const g = new GeoBuilder();
  tube(g, [0, -0.1, 0], [0, 1, 0], 0.05, 0.016, 7, 0x8d8172);
  for (const [a, y, l] of [[0.4, 0.5, 0.22], [2.6, 0.66, 0.2], [4.4, 0.8, 0.15], [1.5, 0.88, 0.12]]) tube(g, [0, y, 0], [Math.cos(a) * l, y + 0.1, Math.sin(a) * l], 0.016, 0.005, 5, 0x7d7264);
  return g.build();
}
