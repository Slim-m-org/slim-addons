import { clamp } from '../../../../web-shared/src/util.ts';

// One control point of a track's centre line: position, road height and half the road width.
export interface Ctl { x: number; z: number; y: number; w: number }

export interface Near {
  // Index of the nearest sample and how far (0..1) towards the next one the point projects.
  i: number;
  f: number;
  // Signed distance from the centre line, positive on the right of the direction of travel.
  lat: number;
  // Distance along the lap in metres.
  s: number;
  y: number;
  hw: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  dist: number;
}

export const SPACING = 3;
const WINDOW = 30;

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// A closed loop of evenly spaced samples along a Catmull-Rom curve through the control points.
export class Track {
  readonly n: number;
  readonly length: number;
  readonly px: Float32Array;
  readonly pz: Float32Array;
  readonly py: Float32Array;
  readonly tx: Float32Array;
  readonly tz: Float32Array;
  readonly nx: Float32Array;
  readonly nz: Float32Array;
  readonly hw: Float32Array;
  // Signed curvature in 1/m, positive when the road bends to the right.
  readonly curv: Float32Array;
  readonly step: number;

  constructor(ctl: Ctl[]) {
    const dense: Ctl[] = [];
    const per = 40;
    const m = ctl.length;
    for (let k = 0; k < m; k++) {
      const a = ctl[(k + m - 1) % m];
      const b = ctl[k];
      const c = ctl[(k + 1) % m];
      const d = ctl[(k + 2) % m];
      for (let j = 0; j < per; j++) {
        const t = j / per;
        dense.push({ x: catmull(a.x, b.x, c.x, d.x, t), z: catmull(a.z, b.z, c.z, d.z, t), y: catmull(a.y, b.y, c.y, d.y, t), w: catmull(a.w, b.w, c.w, d.w, t) });
      }
    }
    const cum: number[] = [0];
    for (let i = 1; i <= dense.length; i++) {
      const p = dense[i - 1];
      const q = dense[i % dense.length];
      cum.push(cum[i - 1] + Math.hypot(q.x - p.x, q.z - p.z));
    }
    const total = cum[dense.length];
    const n = Math.max(8, Math.round(total / SPACING));
    this.n = n;
    this.length = total;
    this.step = total / n;
    const alloc = () => new Float32Array(n);
    this.px = alloc(); this.pz = alloc(); this.py = alloc(); this.tx = alloc(); this.tz = alloc(); this.nx = alloc(); this.nz = alloc(); this.hw = alloc(); this.curv = alloc();
    let j = 0;
    for (let i = 0; i < n; i++) {
      const target = (i / n) * total;
      while (cum[j + 1] < target) j++;
      const span = cum[j + 1] - cum[j];
      const u = span > 0 ? (target - cum[j]) / span : 0;
      const p = dense[j % dense.length];
      const q = dense[(j + 1) % dense.length];
      this.px[i] = p.x + (q.x - p.x) * u;
      this.pz[i] = p.z + (q.z - p.z) * u;
      this.py[i] = p.y + (q.y - p.y) * u;
      this.hw[i] = p.w + (q.w - p.w) * u;
    }
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n;
      const b = (i + 1) % n;
      const dx = this.px[b] - this.px[a];
      const dz = this.pz[b] - this.pz[a];
      const len = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / len;
      this.tz[i] = dz / len;
      this.nx[i] = -this.tz[i];
      this.nz[i] = this.tx[i];
    }
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n;
      const b = (i + 1) % n;
      const cross = this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b];
      const dot = clamp(this.tx[a] * this.tx[b] + this.tz[a] * this.tz[b], -1, 1);
      this.curv[i] = Math.atan2(cross, dot) / (2 * this.step);
    }
  }

  // The sample at lap distance `s`, with a fractional part resolved by the caller when it matters.
  index(s: number): number {
    const i = Math.floor(((s % this.length) + this.length) % this.length / this.step);
    return i % this.n;
  }

  // Where `s` metres along the lap is, interpolated between samples.
  at(s: number, lateral = 0): { x: number; z: number; y: number; yaw: number; hw: number } {
    const w = ((s % this.length) + this.length) % this.length / this.step;
    const i = Math.floor(w) % this.n;
    const j = (i + 1) % this.n;
    const f = w - Math.floor(w);
    const x = this.px[i] + (this.px[j] - this.px[i]) * f;
    const z = this.pz[i] + (this.pz[j] - this.pz[i]) * f;
    const tx = this.tx[i] + (this.tx[j] - this.tx[i]) * f;
    const tz = this.tz[i] + (this.tz[j] - this.tz[i]) * f;
    const len = Math.hypot(tx, tz) || 1;
    return { x: x - (tz / len) * lateral, z: z + (tx / len) * lateral, y: this.py[i] + (this.py[j] - this.py[i]) * f, yaw: Math.atan2(tx, tz), hw: this.hw[i] + (this.hw[j] - this.hw[i]) * f };
  }

  // Nearest point on the loop. Searches around `hint` first, and the whole loop when that is far off.
  nearest(x: number, z: number, hint: number, out?: Near): Near {
    const o = out ?? ({} as Near);
    let best = -1;
    let bd = Infinity;
    const scan = (from: number, count: number): void => {
      for (let k = 0; k < count; k++) {
        const i = (((from + k) % this.n) + this.n) % this.n;
        const dx = x - this.px[i];
        const dz = z - this.pz[i];
        const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = i; }
      }
    };
    scan(hint - WINDOW, WINDOW * 2 + 1);
    const edge = (((best - hint + this.n * 2) % this.n) + this.n) % this.n;
    const atEdge = edge >= WINDOW - 2 && edge <= this.n - WINDOW + 2;
    if (bd > 60 * 60 || atEdge) scan(0, this.n);
    const a = best;
    const prev = (a + this.n - 1) % this.n;
    const next = (a + 1) % this.n;
    const dPrev = (x - this.px[prev]) ** 2 + (z - this.pz[prev]) ** 2;
    const dNext = (x - this.px[next]) ** 2 + (z - this.pz[next]) ** 2;
    // Project on the segment that the point lies beside.
    const lo = dNext < dPrev ? a : prev;
    const hi = (lo + 1) % this.n;
    const sx = this.px[hi] - this.px[lo];
    const sz = this.pz[hi] - this.pz[lo];
    const f = clamp(((x - this.px[lo]) * sx + (z - this.pz[lo]) * sz) / (sx * sx + sz * sz || 1), 0, 1);
    const cx = this.px[lo] + sx * f;
    const cz = this.pz[lo] + sz * f;
    const tx = this.tx[lo] + (this.tx[hi] - this.tx[lo]) * f;
    const tz = this.tz[lo] + (this.tz[hi] - this.tz[lo]) * f;
    const tl = Math.hypot(tx, tz) || 1;
    o.i = lo;
    o.f = f;
    o.tx = tx / tl;
    o.tz = tz / tl;
    o.nx = -o.tz;
    o.nz = o.tx;
    o.lat = (x - cx) * o.nx + (z - cz) * o.nz;
    o.dist = Math.hypot(x - cx, z - cz);
    o.s = (lo + f) * this.step;
    o.y = this.py[lo] + (this.py[hi] - this.py[lo]) * f;
    o.hw = this.hw[lo] + (this.hw[hi] - this.hw[lo]) * f;
    return o;
  }

  // Smallest turning radius along the loop, in metres.
  tightest(): number {
    let k = 0;
    for (let i = 0; i < this.n; i++) k = Math.max(k, Math.abs(this.curv[i]));
    return k > 0 ? 1 / k : Infinity;
  }
}

// Signed distance to move from `from` to `to` along a loop of `length`, the short way round.
export function loopDelta(from: number, to: number, length: number): number {
  let d = to - from;
  if (d > length / 2) d -= length;
  else if (d < -length / 2) d += length;
  return d;
}
