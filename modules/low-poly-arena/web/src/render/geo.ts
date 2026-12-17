import { BufferAttribute, BufferGeometry, Color } from 'three';

// Flat-coloured, non-indexed triangles: every face keeps its own normal, which is what gives the low poly look.
export class GeoBuilder {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];

  // When set, faces are wound so their normal points away from this interior point.
  inside: number[] | null = null;

  tri(a: number[], b: number[], c: number[], color: Color, colors?: Color[]): void {
    if (this.inside) {
      const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
      const out = [a[0] - this.inside[0], a[1] - this.inside[1], a[2] - this.inside[2]];
      if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) {
        [b, c] = [c, b];
        if (colors) colors = [colors[0], colors[2], colors[1]];
      }
    }
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    for (const [i, p] of [a, b, c].entries()) {
      const k = colors ? colors[i] : color;
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
      this.col.push(k.r, k.g, k.b);
    }
  }

  // A quad whose corner colours blend smoothly, for the sky.
  quadBlend(a: number[], b: number[], c: number[], d: number[], ca: Color, cb: Color, cc: Color, cd: Color): void {
    this.tri(a, b, c, ca, [ca, cb, cc]);
    this.tri(a, c, d, ca, [ca, cc, cd]);
  }

  quad(a: number[], b: number[], c: number[], d: number[], color: Color): void {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: number, shade = 0): void {
    const base = new Color(hex);
    const tone = (k: number): Color => base.clone().multiplyScalar(1 + shade + k);
    const p = (x: number, y: number, z: number): number[] => [x, y, z];
    this.quad(p(x0, y1, z0), p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), tone(0.12));
    this.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), tone(-0.3));
    this.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), tone(0));
    this.quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), tone(-0.05));
    this.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), tone(0.04));
    this.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), tone(-0.1));
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.computeBoundingSphere();
    return g;
  }
}
