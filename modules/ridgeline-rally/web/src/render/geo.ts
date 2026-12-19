import { BufferAttribute, BufferGeometry, Color } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';

// Collects flat coloured triangles and turns them into one geometry.
export class MeshBuilder {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly idx: number[] = [];

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  vert(x: number, y: number, z: number, color: number): number {
    const c = TMP.setHex(color);
    this.pos.push(x, y, z);
    this.col.push(c.r, c.g, c.b);
    return this.pos.length / 3 - 1;
  }

  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.idx.push(a, b, c, a, c, d);
  }

  // A box centred at x,z with its base at y, turned by `yaw`, with a separate colour for the top.
  box(cx: number, y: number, cz: number, w: number, h: number, d: number, yaw: number, color: number, top = color): void {
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const corner = (lx: number, ly: number, lz: number, col: number): number => this.vert(cx + lx * c + lz * s, y + ly, cz - lx * s + lz * c, col);
    const hw = w / 2;
    const hd = d / 2;
    const faces: Array<[number[][], number]> = [
      [[[-hw, 0, -hd], [-hw, 0, hd], [-hw, h, hd], [-hw, h, -hd]], color],
      [[[hw, 0, hd], [hw, 0, -hd], [hw, h, -hd], [hw, h, hd]], color],
      [[[-hw, 0, hd], [hw, 0, hd], [hw, h, hd], [-hw, h, hd]], color],
      [[[hw, 0, -hd], [-hw, 0, -hd], [-hw, h, -hd], [hw, h, -hd]], color],
      [[[-hw, h, -hd], [-hw, h, hd], [hw, h, hd], [hw, h, -hd]], top],
    ];
    for (const [pts, col] of faces) {
      const ids = pts.map((p) => corner(p[0], p[1], p[2], col));
      this.quad(ids[0], ids[1], ids[2], ids[3]);
    }
  }

  // A cone or a stack of them: a ring of `sides` points narrowing to a tip.
  cone(cx: number, y: number, cz: number, r: number, h: number, sides: number, color: number, tipColor = color): void {
    const tip = this.vert(cx, y + h, cz, tipColor);
    const ring: number[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      ring.push(this.vert(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, color));
    }
    for (let i = 0; i < sides; i++) this.tri(ring[(i + 1) % sides], ring[i], tip);
    const mid = this.vert(cx, y, cz, color);
    for (let i = 0; i < sides; i++) this.tri(ring[i], ring[(i + 1) % sides], mid);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.setIndex(this.vertexCount > 65535 ? new BufferAttribute(new Uint32Array(this.idx), 1) : new BufferAttribute(new Uint16Array(this.idx), 1));
    return g;
  }
}

const TMP = new Color();

export const shade = (hex: number, f: number): number => {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 255) * f)));
  return (r << 16) | (g << 8) | b;
};

export const mix = (a: number, b: number, t: number): number => {
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return (r << 16) | (g << 8) | bl;
};

// Smooth value noise on a lattice, deterministic from the seed.
export function noise2(seed: number): (x: number, z: number) => number {
  const rnd = mulberry32(seed);
  const N = 256;
  const lat = new Float32Array(N * N);
  for (let i = 0; i < lat.length; i++) lat[i] = rnd();
  const at = (x: number, z: number): number => lat[((z & (N - 1)) * N) + (x & (N - 1))];
  return (x, z) => {
    const xi = Math.floor(x);
    const zi = Math.floor(z);
    const fx = x - xi;
    const fz = z - zi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fz * fz * (3 - 2 * fz);
    const a = at(xi, zi) + (at(xi + 1, zi) - at(xi, zi)) * u;
    const b = at(xi, zi + 1) + (at(xi + 1, zi + 1) - at(xi, zi + 1)) * u;
    return a + (b - a) * v;
  };
}
