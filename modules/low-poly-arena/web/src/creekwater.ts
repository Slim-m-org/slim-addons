import { creekZ } from './creek.ts';
import type { Terrain } from './terrain.ts';

const X0 = -98;
const X1 = 98;
const STEP = 0.5;
const SEARCH = 5;
const REACH = 16;
const MAX_WIDTH = 18;
// Kept under a crouched eye so the camera is never below the surface.
const POOL_DEPTH = 0.8;
const FILM = 0.12;
const TERRACE = 0.24;
const SPRING = 3;
const PIT_BELOW = -3.2;
const WINDOW = 28;
const BLUR = 4;
const SMEAR = 3;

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

// Render-only: collision keeps the bed Pine Ridge has always had, so the water is laid on it as pools in the hollows fed by terraced brooks.
// A hollow has no way out over the rises between them, so each brook runs down into its pool and the rises stay dry.
const creeks = new WeakMap<Terrain, CreekWater>();

// One field per terrain, shared by the ground, the water and the footsteps.
export const creekOf = (t: Terrain): CreekWater => creeks.get(t) ?? creeks.set(t, new CreekWater(t)).get(t)!;

export class CreekWater {
  readonly rows: Array<CreekRow | null>;

  constructor(private readonly t: Terrain) {
    const n = Math.round((X1 - X0) / STEP) + 1;
    const x = (i: number): number => X0 + i * STEP;
    const zc: number[] = [];
    const bed: number[] = [];
    for (let i = 0; i < n; i++) {
      let best = Infinity;
      let at = 0;
      for (let d = -SEARCH; d <= SEARCH; d += 0.5) {
        const h = t.height(x(i), creekZ(x(i)) + d);
        if (h < best) [best, at] = [h, creekZ(x(i)) + d];
      }
      bed.push(best);
      zc.push(at);
    }
    const smooth = bed.map((_, i) => {
      let sum = 0;
      let k = 0;
      for (let j = Math.max(0, i - 8); j <= Math.min(n - 1, i + 8); j++, k++) sum += bed[j];
      return sum / k;
    });
    const inside = (i: number, pick: (a: number, b: number) => boolean): boolean => {
      for (let j = Math.max(0, i - WINDOW); j <= Math.min(n - 1, i + WINDOW); j++) if (j !== i && pick(smooth[j], smooth[i])) return false;
      return true;
    };
    const crests = [0];
    const pits: number[] = [];
    for (let i = 1; i < n - 1; i++) {
      if (inside(i, (a, b) => a > b) && smooth[i] > smooth[i - 1] - 1e-9 && smooth[i] > smooth[i + 1]) crests.push(i);
      if (inside(i, (a, b) => a < b) && smooth[i] < PIT_BELOW && smooth[i] < smooth[i - 1] && smooth[i] <= smooth[i + 1]) pits.push(i);
    }
    crests.push(n - 1);
    const level: number[] = Array.from({ length: n }, () => NaN);
    const dir: number[] = Array.from({ length: n }, () => 0);
    const still: boolean[] = Array.from({ length: n }, () => false);
    const reach = (from: number, to: number, pool: number): void => {
      const sign = Math.sign(to - from);
      let prev = Infinity;
      for (let i = from; i !== to + sign; i += sign) {
        const want = Math.ceil((bed[i] + FILM) / TERRACE) * TERRACE;
        prev = Math.max(bed[i] + FILM / 2, Math.min(prev, want));
        level[i] = Math.max(pool, prev);
        dir[i] = sign;
        still[i] = prev <= pool + 0.02;
      }
    };
    for (let c = 0; c + 1 < crests.length; c++) {
      const pit = pits.find((p) => p > crests[c] && p < crests[c + 1]);
      if (pit === undefined) continue;
      let low = pit;
      for (let i = crests[c]; i <= crests[c + 1]; i++) if (bed[i] < bed[low]) low = i;
      const pool = bed[low] + POOL_DEPTH;
      reach(crests[c], low, pool);
      reach(crests[c + 1], low, pool);
    }
    for (const c of crests.slice(1, -1)) for (let i = Math.max(0, c - SPRING * 2); i <= Math.min(n - 1, c + SPRING * 2); i++) level[i] = NaN;
    for (let pass = 0; pass < BLUR; pass++) {
      const before = level.slice();
      for (let i = 1; i < n - 1; i++) if (!Number.isNaN(before[i - 1]) && !Number.isNaN(before[i]) && !Number.isNaN(before[i + 1])) level[i] = (before[i - 1] + before[i] * 2 + before[i + 1]) / 4;
    }
    const reachOf = (i: number, sign: number): number => {
      let d = 0;
      while (d < REACH && t.height(x(i), zc[i] + sign * d) < level[i] + 0.04) d += 0.25;
      return d;
    };
    const wide = level.map((s, i) => (Number.isNaN(s) ? [0, 0] : [reachOf(i, -1), reachOf(i, 1)]));
    const rows: Array<CreekRow | null> = level.map((s, i) => {
      const [lo, hi] = wide[i];
      const [z0, z1] = [zc[i] - lo, zc[i] + hi];
      if (Number.isNaN(s) || lo + hi > MAX_WIDTH || bed[i] > s) return null;
      const slope = Math.abs(bed[Math.min(n - 1, i + 4)] - bed[Math.max(0, i - 4)]) / 4;
      const speed = still[i] ? 0.15 : Math.min(1.8, 0.5 + slope * 18);
      const dz = (creekZ(x(i) + 0.5) - creekZ(x(i) - 0.5)) / 1;
      const norm = Math.hypot(1, dz);
      const drop = Math.abs((level[Math.min(n - 1, i + 1)] || s) - (level[Math.max(0, i - 1)] || s));
      return { x: x(i), z: zc[i], level: s, lo, hi, flowX: (dir[i] * speed) / norm, flowZ: (dir[i] * speed * dz) / norm, foam: Math.min(1, drop / 0.2), fade: 1, from: z0, to: z1 };
    });
    this.rows = rows;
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
        if (row) row.fade = Math.min(row.fade, run / 6);
      }
    }
    // The ends sink below the bed so a reach thins out to nothing instead of stopping at an edge.
    for (const r of rows) if (r) r.level -= (1 - r.fade) * 1.4;
  }

  private rowAt(x: number): CreekRow | null {
    const f = (x - X0) / STEP;
    const i = Math.floor(f);
    return this.rows[i] && this.rows[i + 1] ? this.rows[Math.round(f)] : null;
  }

  // Height of the water above the bed here: positive is under water, negative is how far the ground stands over it; NaN away from the creek.
  depthAt(x: number, z: number): number {
    const r = this.rowAt(x);
    if (!r || z < r.from - 3 || z > r.to + 3) return NaN;
    return r.level - this.t.height(x, z);
  }

  // How far this spot is from the water's reach along the ground; 0 within it, NaN away from the creek.
  awayAt(x: number, z: number): number {
    const r = this.rowAt(x);
    return r ? Math.max(0, r.from - z, z - r.to) : NaN;
  }

  surfaceAt(x: number): number {
    return this.rowAt(x)?.level ?? NaN;
  }

  // True where water stands over the ground at this spot.
  wet(x: number, z: number): boolean {
    return this.depthAt(x, z) > 0;
  }
}
