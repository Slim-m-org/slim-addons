import type { BufferGeometry } from 'three';
import { MeshBuilder } from './geo.ts';

const RIM = 0.62;

// A closed wheel on the x axis: tread, a tyre wall and a hub on each side, every face wound outward.
export function wheelGeometry(r: number, len: number, sides: number, tire: number, hub: number): BufferGeometry {
  const b = new MeshBuilder();
  const ring = (x: number, radius: number, col: number): number[] => Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return b.vert(x, Math.sin(a) * radius, Math.cos(a) * radius, col);
  });
  const left = ring(-len / 2, r, tire);
  const right = ring(len / 2, r, tire);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    b.quad(left[i], right[i], right[j], left[j]);
  }
  for (const side of [-1, 1]) {
    const x = (side * len) / 2;
    const outer = side < 0 ? left : right;
    const wall = ring(x, r * RIM, tire);
    const dish = ring(x + side * 0.012, r * RIM, hub);
    const centre = b.vert(x + side * 0.03, 0, 0, hub);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      if (side > 0) {
        b.quad(outer[j], outer[i], wall[i], wall[j]);
        b.tri(centre, dish[j], dish[i]);
      } else {
        b.quad(outer[i], outer[j], wall[j], wall[i]);
        b.tri(centre, dish[i], dish[j]);
      }
    }
  }
  return b.build();
}
