import { BufferAttribute, BufferGeometry, Color } from 'three';

// How much brighter than its face a bevelled edge is; a map's finish can change it before the map is built.
export const DEFAULT_EDGE_LIFT = 1.14;
let edgeLift = DEFAULT_EDGE_LIFT;
export const setEdgeLift = (v: number): void => {
  edgeLift = v;
};

const WORN = new Color();
function weathered(c: Color): Color {
  const lum = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
  return WORN.setRGB(lum + (c.r - lum) * 0.4, lum + (c.g - lum) * 0.4, lum + (c.b - lum) * 0.45).multiplyScalar(0.82);
}

// Flat-coloured, non-indexed triangles: every face keeps its own normal, which is what gives the low poly look.
export class GeoBuilder {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];

  // When set, faces are wound so their normal points away from this interior point.
  inside: number[] | null = null;

  // When set, every colour is dulled and dirtied on its way in: weathered walls instead of candy ones.
  weather = false;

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
      const k = this.weather ? weathered(colors ? colors[i] : color) : colors ? colors[i] : color;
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

  // A box with its edges cut off, so that corners catch the light.
  block(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: number, cut = 0.02, shade = 0): void {
    const c = Math.min(cut, (x1 - x0) * 0.49, (y1 - y0) * 0.49, (z1 - z0) * 0.49);
    const base = new Color(hex).multiplyScalar(1 + shade);
    const edge = base.clone().multiplyScalar(edgeLift);
    const keep = this.inside;
    this.inside = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    const lo = [x0, y0, z0];
    const hi = [x1, y1, z1];
    const point = (axis: number, side: number, u: number, v: number): number[] => {
      const p = [0, 0, 0];
      const a = (axis + 1) % 3;
      const b = (axis + 2) % 3;
      p[axis] = side ? hi[axis] : lo[axis];
      p[a] = u ? hi[a] - c : lo[a] + c;
      p[b] = v ? hi[b] - c : lo[b] + c;
      return p;
    };
    for (let axis = 0; axis < 3; axis++) {
      for (const s of [0, 1]) this.quad(point(axis, s, 0, 0), point(axis, s, 1, 0), point(axis, s, 1, 1), point(axis, s, 0, 1), base);
      const a = (axis + 1) % 3;
      for (const s of [0, 1]) {
        for (const t of [0, 1]) {
          // The edge between the faces of `axis` and `a`, running along the third axis.
          this.quad(point(axis, s, t, 0), point(axis, s, t, 1), point(a, t, 1, s), point(a, t, 0, s), edge);
        }
      }
    }
    for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) this.tri(point(0, x, y, z), point(1, y, z, x), point(2, z, x, y), edge);
    this.inside = keep;
  }

  // A round bar between two points.
  bar(from: number[], to: number[], r0: number, r1: number, sides: number, hex: number, capped = true): void {
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const l = Math.hypot(...d) || 1;
    const n = d.map((v) => v / l);
    const ref = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = [n[1] * ref[2] - n[2] * ref[1], n[2] * ref[0] - n[0] * ref[2], n[0] * ref[1] - n[1] * ref[0]];
    const ul = Math.hypot(...u);
    for (let i = 0; i < 3; i++) u[i] /= ul;
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const at = (c: number[], r: number, i: number): number[] => {
      const a = (i / sides) * Math.PI * 2;
      return [0, 1, 2].map((k) => c[k] + (u[k] * Math.cos(a) + v[k] * Math.sin(a)) * r);
    };
    const base = new Color(hex);
    const keep = this.inside;
    this.inside = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    for (let i = 0; i < sides; i++) {
      this.quad(at(from, r0, i), at(from, r0, i + 1), at(to, r1, i + 1), at(to, r1, i), base);
      if (capped) {
        this.tri(at(from, r0, i), at(from, r0, i + 1), from, base);
        this.tri(at(to, r1, i), at(to, r1, i + 1), to, base);
      }
    }
    this.inside = keep;
  }

  get empty(): boolean {
    return this.pos.length === 0;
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
