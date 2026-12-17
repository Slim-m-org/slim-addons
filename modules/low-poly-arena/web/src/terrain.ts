// A height grid whose two triangles per cell are exactly the ones drawn, so feet and bullets meet the ground you see.
export class Terrain {
  readonly n: number;
  private readonly h: Float32Array;

  constructor(readonly extent: number, readonly cell: number, fn: (x: number, z: number) => number) {
    this.n = Math.round((extent * 2) / cell) + 1;
    this.h = new Float32Array(this.n * this.n);
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) this.h[j * this.n + i] = fn(i * cell - extent, j * cell - extent);
  }

  at(i: number, j: number): number {
    return this.h[j * this.n + i];
  }

  height(x: number, z: number): number {
    const last = this.n - 1;
    const u = Math.min(last - 1e-4, Math.max(0, (x + this.extent) / this.cell));
    const v = Math.min(last - 1e-4, Math.max(0, (z + this.extent) / this.cell));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fx = u - i;
    const fz = v - j;
    const a = this.at(i, j);
    const b = this.at(i + 1, j);
    const c = this.at(i, j + 1);
    const d = this.at(i + 1, j + 1);
    // The cell is split along the corner pair b-c.
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }

  normal(x: number, z: number): [number, number, number] {
    const e = 0.4;
    const nx = this.height(x - e, z) - this.height(x + e, z);
    const nz = this.height(x, z - e) - this.height(x, z + e);
    const l = Math.hypot(nx, 2 * e, nz);
    return [nx / l, (2 * e) / l, nz / l];
  }

  // Distance along the ray to the ground, or Infinity within maxT.
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number): number {
    if (oy <= this.height(ox, oz)) return 0;
    const step = 0.5;
    let lo = 0;
    for (let t = step; lo < maxT; t += step) {
      const hi = Math.min(t, maxT);
      if (oy + dy * hi <= this.height(ox + dx * hi, oz + dz * hi)) {
        let a = lo;
        let b = hi;
        for (let k = 0; k < 10; k++) {
          const m = (a + b) / 2;
          if (oy + dy * m <= this.height(ox + dx * m, oz + dz * m)) b = m;
          else a = m;
        }
        return b;
      }
      lo = hi;
    }
    return Infinity;
  }
}
