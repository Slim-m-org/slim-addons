import { creekZ, riverHalf, riverSurface } from './creek.ts';
import type { Terrain } from './terrain.ts';

const X0 = -134;
const X1 = 134;
const STEP = 0.5;
const SCAN = 16;
const ACROSS = 0.25;
const SMEAR = 3;
const FADE_ROWS = 10;

export interface CreekRow {
  x: number;
  z: number;
  level: number;
  lo: number;
  hi: number;
  from: number;
  to: number;
  flowX: number;
  flowZ: number;
  foam: number;
  fade: number;
}

// The water is laid on the river the ground was cut for: one surface from where it comes in past the west wall to where it leaves past the east.
const creeks = new WeakMap<Terrain, CreekWater>();

// One field per terrain, shared by the ground, the water and the footsteps.
export const creekOf = (t: Terrain): CreekWater => creeks.get(t) ?? creeks.set(t, new CreekWater(t)).get(t)!;

export class CreekWater {
  readonly rows: Array<CreekRow | null>;

  constructor(private readonly t: Terrain) {
    const n = Math.round((X1 - X0) / STEP) + 1;
    const rows: Array<CreekRow | null> = [];
    for (let i = 0; i < n; i++) rows.push(this.row(X0 + i * STEP));
    const span = rows.map((_, i) => {
      let [from, to] = [Infinity, -Infinity];
      for (let k = Math.max(0, i - SMEAR); k <= Math.min(n - 1, i + SMEAR); k++) {
        const q = rows[k];
        if (q) [from, to] = [Math.min(from, q.from), Math.max(to, q.to)];
      }
      return [from, to];
    });
    rows.forEach((r, i) => r && ([r.from, r.to] = span[i]));
    for (const order of [rows.keys(), Array.from(rows.keys()).reverse()]) {
      let run = 0;
      for (const i of order) {
        run = rows[i] ? run + 1 : 0;
        const row = rows[i];
        if (row) row.fade = Math.min(row.fade, run / FADE_ROWS);
      }
    }
    // The ends, far past the walls, sink below the bed so the river thins out to nothing instead of stopping at an edge.
    for (const r of rows) if (r) r.level -= (1 - r.fade) * 1.4;
    this.rows = rows;
  }

  // A row reaches as far to each side as the water stands over the ground without a dry gap from the channel, so a low spot over a bank stays dry.
  private row(x: number): CreekRow | null {
    const t = this.t;
    const c = creekZ(x);
    const level = riverSurface(x);
    const w = riverHalf(x) + 0.5;
    let from = Infinity;
    let to = -Infinity;
    let start = Number.NaN;
    for (let z = c - SCAN; z <= c + SCAN + 1e-6; z += ACROSS) {
      const wet = t.height(x, z) < level;
      if (wet && Number.isNaN(start)) start = z;
      if ((!wet || z + ACROSS > c + SCAN) && !Number.isNaN(start)) {
        const end = wet ? z : z - ACROSS;
        if (end >= c - w && start <= c + w) [from, to] = [Math.min(from, start), Math.max(to, end)];
        start = Number.NaN;
      }
    }
    if (from > to) return null;
    const slope = Math.max(0, (riverSurface(x - 1) - riverSurface(x + 1)) / 2);
    const shallow = Math.max(0, 0.45 - (level - t.height(x, c)));
    const speed = Math.min(1.9, 0.45 + slope * 45 + shallow * 1.4);
    const dz = (creekZ(x + 0.5) - creekZ(x - 0.5)) / 1;
    const norm = Math.hypot(1, dz);
    return { x, z: c, level, lo: c - from, hi: to - c, from, to, flowX: speed / norm, flowZ: (speed * dz) / norm, foam: Math.min(1, slope / 0.012 + shallow * 1.2), fade: 1 };
  }

  private rowAt(x: number): CreekRow | null {
    const f = (x - X0) / STEP;
    const i = Math.floor(f);
    return this.rows[i] && this.rows[i + 1] ? this.rows[Math.round(f)] : null;
  }

  // Height of the water above the bed here: positive is under water, negative is how far the ground stands over it; NaN away from the river.
  depthAt(x: number, z: number): number {
    const r = this.rowAt(x);
    if (!r || z < r.from - 3 || z > r.to + 3) return Number.NaN;
    return r.level - this.t.height(x, z);
  }

  // How far this spot is from the water's reach along the ground; 0 within it, NaN away from the river.
  awayAt(x: number, z: number): number {
    const r = this.rowAt(x);
    return r ? Math.max(0, r.from - z, z - r.to) : Number.NaN;
  }

  surfaceAt(x: number): number {
    return this.rowAt(x)?.level ?? Number.NaN;
  }

  // True where water stands over the ground at this spot.
  wet(x: number, z: number): boolean {
    return this.depthAt(x, z) > 0;
  }
}
