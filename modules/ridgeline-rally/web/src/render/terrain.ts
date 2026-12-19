import { BufferAttribute, BufferGeometry, Mesh, MeshLambertMaterial } from 'three';
import { VERGE } from '../kart.ts';
import type { Track } from '../track.ts';
import type { TrackDef } from '../trackdefs.ts';
import { smoothstep } from '../util.ts';
import { clamp, mulberry32 } from '../../../../../web-shared/src/util.ts';
import { mix, noise2, shade } from './geo.ts';

const CELL = 12;
const MARGIN = 380;
const BED = VERGE + 10;
const FALL = 55;
export const WATER_Y = -1.4;
export const CLOUD_Y = -2;

// The ground around a road: carved flat under the road and rising or falling away to the theme's own landscape.
export class Terrain {
  readonly mesh: Mesh;
  readonly minX: number;
  readonly minZ: number;
  readonly cols: number;
  readonly rows: number;
  private readonly h: Float32Array;
  private readonly noise = noise2(11);
  private readonly noise2 = noise2(29);

  constructor(private readonly track: Track, private readonly def: TrackDef) {
    let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (let i = 0; i < track.n; i++) {
      minX = Math.min(minX, track.px[i]); maxX = Math.max(maxX, track.px[i]);
      minZ = Math.min(minZ, track.pz[i]); maxZ = Math.max(maxZ, track.pz[i]);
    }
    this.minX = Math.floor((minX - MARGIN) / CELL) * CELL;
    this.minZ = Math.floor((minZ - MARGIN) / CELL) * CELL;
    this.cols = Math.ceil((maxX + MARGIN - this.minX) / CELL) + 1;
    this.rows = Math.ceil((maxZ + MARGIN - this.minZ) / CELL) + 1;
    this.h = new Float32Array(this.cols * this.rows);
    this.dist = new Float32Array(this.cols * this.rows);
    const near = { y: 0, d: 0, hw: 0 };
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = this.minX + c * CELL;
        const z = this.minZ + r * CELL;
        this.closest(x, z, near);
        this.dist[r * this.cols + c] = near.d - near.hw;
        this.h[r * this.cols + c] = this.compute(x, z, near);
      }
    }
    this.mesh = this.build();
  }

  readonly dist: Float32Array;

  private closest(x: number, z: number, out: { y: number; d: number; hw: number }): void {
    const t = this.track;
    let best = Infinity;
    let bi = 0;
    for (let i = 0; i < t.n; i++) {
      const dx = x - t.px[i];
      const dz = z - t.pz[i];
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    out.d = Math.sqrt(best);
    out.y = t.py[bi];
    out.hw = t.hw[bi];
  }

  private landscape(x: number, z: number, d: number): number {
    if (this.def.theme === 'harbour') {
      const shore = 46 + this.noise(x / 60, z / 60) * 26;
      return -10 + 10.6 * (1 - smoothstep(shore, shore + 36, d));
    }
    if (this.def.theme === 'dunes') {
      const ridge = 1 - Math.abs(this.noise(x / 130, z / 130) * 2 - 1);
      return 4 + 24 * ridge * ridge + this.noise2(x / 45, z / 45) * 5;
    }
    const n1 = this.noise(x / 170, z / 170);
    const n2 = this.noise2(x / 60, z / 60);
    const ridge = 1 - Math.abs(n1 * 2 - 1);
    return -14 + 100 * ridge * ridge + n2 * 14;
  }

  private compute(x: number, z: number, near: { y: number; d: number; hw: number }): number {
    const edge = near.d - near.hw;
    const bed = near.y - 0.35;
    if (edge <= BED) return bed;
    const t = smoothstep(BED, BED + FALL, edge);
    return bed + (this.landscape(x, z, edge) - bed) * t;
  }

  // How far a point is from the edge of the road, from the nearest grid cell.
  edgeAt(x: number, z: number): number {
    const c = clamp(Math.round((x - this.minX) / CELL), 0, this.cols - 1);
    const r = clamp(Math.round((z - this.minZ) / CELL), 0, this.rows - 1);
    return this.dist[r * this.cols + c];
  }

  heightAt(x: number, z: number): number {
    const fx = clamp((x - this.minX) / CELL, 0, this.cols - 1.001);
    const fz = clamp((z - this.minZ) / CELL, 0, this.rows - 1.001);
    const c = Math.floor(fx);
    const r = Math.floor(fz);
    const u = fx - c;
    const v = fz - r;
    const g = (cc: number, rr: number): number => this.h[rr * this.cols + cc];
    return (g(c, r) * (1 - u) + g(c + 1, r) * u) * (1 - v) + (g(c, r + 1) * (1 - u) + g(c + 1, r + 1) * u) * v;
  }

  private colorFor(x: number, z: number, y: number, slope: number, edge: number): number {
    const jitter = (this.noise2(x / 9, z / 9) - 0.5) * 0.18;
    if (this.def.theme === 'harbour') {
      if (y < WATER_Y - 3) return shade(0x2b5568, 1 + jitter);
      if (y < WATER_Y + 0.4) return shade(0xd3c08f, 1 + jitter);
      if (edge < BED) return shade(0x8f949a, 1 + jitter * 0.6);
      if (slope > 0.5) return shade(0x6d6a63, 1 + jitter);
      return mix(shade(0x9a9ea3, 1 + jitter * 0.7), shade(0x7e9a5a, 1 + jitter), smoothstep(8, 50, edge) * 0.55);
    }
    if (this.def.theme === 'dunes') {
      if (edge < BED) return shade(0xc9a26a, 1 + jitter * 0.6);
      if (slope > 0.5) return shade(0xa8603a, 1 + jitter * 1.3);
      return mix(shade(0xe0bf86, 1 + jitter), shade(0xd0a05e, 1 + jitter), clamp(y / 30, 0, 1));
    }
    if (y > 84) return shade(0xf2f5f8, 1 + jitter * 0.4);
    if (edge < BED) return shade(0x7a8a55, 1 + jitter * 0.6);
    if (slope > 0.62) return shade(y > 60 ? 0x8a8780 : 0x7c6f60, 1 + jitter * 1.4);
    if (y < 0) return shade(0x5f7a58, 1 + jitter);
    return mix(shade(0x6f9a4e, 1 + jitter), shade(0x9aa860, 1 + jitter), clamp(y / 70, 0, 1));
  }

  private build(): Mesh {
    const rnd = mulberry32(5);
    const cols = this.cols;
    const rows = this.rows;
    const px = new Float32Array(cols * rows);
    const pz = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const far = this.dist[i] > BED + 6;
        px[i] = this.minX + c * CELL + (far ? (rnd() - 0.5) * 7 : 0);
        pz[i] = this.minZ + r * CELL + (far ? (rnd() - 0.5) * 7 : 0);
      }
    }
    const tris = (cols - 1) * (rows - 1) * 2;
    const pos = new Float32Array(tris * 9);
    const col = new Float32Array(tris * 9);
    let o = 0;
    const put = (a: number, b: number, cc: number): void => {
      const ids = [a, b, cc];
      const ax = (px[a] + px[b] + px[cc]) / 3;
      const az = (pz[a] + pz[b] + pz[cc]) / 3;
      const ay = (this.h[a] + this.h[b] + this.h[cc]) / 3;
      const ux = px[b] - px[a]; const uy = this.h[b] - this.h[a]; const uz = pz[b] - pz[a];
      const vx = px[cc] - px[a]; const vy = this.h[cc] - this.h[a]; const vz = pz[cc] - pz[a];
      const nx = uy * vz - uz * vy; const ny = uz * vx - ux * vz; const nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      const slope = Math.sqrt(Math.max(0, 1 - (Math.abs(ny) / len) ** 2));
      const edge = (this.dist[a] + this.dist[b] + this.dist[cc]) / 3;
      const hex = this.colorFor(ax, az, ay, slope, edge);
      const rr = ((hex >> 16) & 255) / 255; const gg = ((hex >> 8) & 255) / 255; const bb = (hex & 255) / 255;
      for (const i of ids) {
        pos[o] = px[i]; pos[o + 1] = this.h[i]; pos[o + 2] = pz[i];
        col[o] = rr; col[o + 1] = gg; col[o + 2] = bb;
        o += 3;
      }
    };
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        // Upward-facing winding: z grows with the row.
        if ((r + c) % 2 === 0) { put(a, d, b); put(b, d, e); } else { put(a, d, e); put(a, e, b); }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('color', new BufferAttribute(col, 3));
    const mesh = new Mesh(g, new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    mesh.frustumCulled = false;
    return mesh;
  }
}
