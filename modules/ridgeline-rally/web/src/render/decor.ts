import { Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry } from 'three';
import { VERGE } from '../kart.ts';
import type { Track } from '../track.ts';
import type { TrackDef } from '../trackdefs.ts';
import { mulberry32 } from '../util.ts';
import { MeshBuilder, shade } from './geo.ts';
import { CLOUD_Y, WATER_Y, type Terrain } from './terrain.ts';

const CONTAINER = [0xd8392f, 0x2f6fb5, 0xe8892b, 0x3f9d5a, 0xeeeeee, 0xe9c63a, 0x7a4fb0];

interface Ctx { t: Track; terrain: Terrain; rnd: () => number; b: MeshBuilder }

function pine(c: Ctx, x: number, y: number, z: number, s: number): void {
  const b = c.b;
  const tone = 0.85 + c.rnd() * 0.3;
  b.box(x, y, z, 0.5 * s, 1.6 * s, 0.5 * s, 0, 0x5a4030);
  b.cone(x, y + 1.2 * s, z, 2.3 * s, 3.4 * s, 6, shade(0x2f6b3f, tone));
  b.cone(x, y + 3.2 * s, z, 1.7 * s, 3.0 * s, 6, shade(0x3a7a48, tone));
  b.cone(x, y + 5.0 * s, z, 1.1 * s, 2.4 * s, 6, shade(0x4a8d55, tone), 0xe8f2ea);
}

function rock(c: Ctx, x: number, y: number, z: number, s: number): void {
  const tone = 0.8 + c.rnd() * 0.35;
  c.b.cone(x, y - 0.4, z, 2.2 * s, 2.6 * s, 5, shade(0x86807a, tone), shade(0xa7a29b, tone));
  c.b.cone(x + 1.3 * s, y - 0.4, z + 0.6 * s, 1.3 * s, 1.5 * s, 5, shade(0x756f69, tone));
}

function lamp(c: Ctx, x: number, y: number, z: number, yaw: number): void {
  c.b.box(x, y, z, 0.25, 7, 0.25, yaw, 0x3a424d);
  c.b.box(x, y + 6.8, z, 1.6, 0.25, 0.45, yaw, 0x3a424d, 0xfff3b0);
}

function containers(c: Ctx, x: number, y: number, z: number, yaw: number): void {
  const count = 2 + Math.floor(c.rnd() * 4);
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  for (let i = 0; i < count; i++) {
    const high = 1 + Math.floor(c.rnd() * 3);
    for (let h = 0; h < high; h++) {
      const col = CONTAINER[Math.floor(c.rnd() * CONTAINER.length)];
      c.b.box(x + dx * i * 6.6, y + h * 2.7, z + dz * i * 6.6, 2.6, 2.6, 6.1, yaw, col, shade(col, 1.12));
    }
  }
}

function warehouse(c: Ctx, x: number, y: number, z: number, yaw: number, w: number, d: number): void {
  const wall = [0xc9ccd2, 0xb8c4cf, 0xd2c6b0][Math.floor(c.rnd() * 3)];
  c.b.box(x, y, z, w, 9, d, yaw, wall, 0x6b7380);
  c.b.box(x, y + 9, z, w + 1.2, 1.2, d + 1.2, yaw, 0x59616f, 0x7a8391);
}

function crane(c: Ctx, x: number, y: number, z: number, yaw: number): void {
  const b = c.b;
  const red = 0xd8392f;
  const along = (a: number, o: number): { x: number; z: number } => ({ x: x + Math.sin(yaw) * a + Math.cos(yaw) * o, z: z + Math.cos(yaw) * a - Math.sin(yaw) * o });
  for (const a of [-7, 7]) for (const o of [-4, 4]) {
    const p = along(a, o);
    b.box(p.x, y, p.z, 1.1, 24, 1.1, yaw, 0xe9c63a);
  }
  const top = along(0, 0);
  b.box(top.x, y + 24, top.z, 18, 1.8, 11, yaw, red, shade(red, 1.2));
  const arm = along(0, 24);
  b.box(arm.x, y + 22.4, arm.z, 3.2, 2.4, 40, yaw + Math.PI / 2, red, shade(red, 1.2));
  const cab = along(-3, 8);
  b.box(cab.x, y + 20, cab.z, 3.2, 3.4, 3.2, yaw, 0x2d3440, 0x59616f);
}

function boat(c: Ctx, x: number, z: number, yaw: number, s: number): void {
  const b = c.b;
  const col = CONTAINER[Math.floor(c.rnd() * CONTAINER.length)];
  b.box(x, WATER_Y - 0.5, z, 5 * s, 2.2 * s, 14 * s, yaw, col, 0xf1f1f1);
  b.box(x - Math.sin(yaw) * 2 * s, WATER_Y + 1.7 * s, z - Math.cos(yaw) * 2 * s, 3.4 * s, 2.6 * s, 4 * s, yaw, 0xf5f5f5, 0x6a7380);
  b.box(x + Math.sin(yaw) * 5.5 * s, WATER_Y + 1.7 * s, z + Math.cos(yaw) * 5.5 * s, 0.4 * s, 4 * s, 0.4 * s, yaw, 0x3a424d);
}

function scatter(c: Ctx, tries: number, lo: number, hi: number, place: (x: number, y: number, z: number, edge: number) => void): void {
  const T = c.terrain;
  const w = (T.cols - 1) * 12;
  const d = (T.rows - 1) * 12;
  for (let i = 0; i < tries; i++) {
    const x = T.minX + c.rnd() * w;
    const z = T.minZ + c.rnd() * d;
    const edge = T.edgeAt(x, z);
    if (edge < lo || edge > hi) continue;
    place(x, T.heightAt(x, z), z, edge);
  }
}

function mountains(b: MeshBuilder, rnd: () => number, cx: number, cz: number, harbour: boolean): void {
  const n = harbour ? 9 : 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.3;
    const r = harbour ? 1500 + rnd() * 300 : 1000 + rnd() * 500;
    const h = harbour ? 40 + rnd() * 70 : 220 + rnd() * 260;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    const body = harbour ? 0x7a9a78 : 0x7d8aa3;
    b.cone(x, -30, z, h * 1.1, h + 30, 7, body, harbour ? body : 0xf2f5fa);
    if (!harbour) b.cone(x, h * 0.55, z, h * 0.32, h * 0.45, 7, 0xf2f5fa, 0xffffff);
  }
}

// The landscape's props for a track's theme: trees and rocks on the mountain, containers, cranes and boats in the harbour.
export class Decor {
  readonly group = new Group();
  private water: Mesh | null = null;
  private readonly waterBase: Float32Array | null = null;

  constructor(t: Track, def: TrackDef, terrain: Terrain) {
    const rnd = mulberry32(def.seed);
    const b = new MeshBuilder();
    const c: Ctx = { t, terrain, rnd, b };
    const harbour = def.theme === 'harbour';
    let cx = 0; let cz = 0;
    for (let i = 0; i < t.n; i++) { cx += t.px[i] / t.n; cz += t.pz[i] / t.n; }
    mountains(b, rnd, cx, cz, harbour);
    if (!harbour) {
      scatter(c, 6000, VERGE + 9, 190, (x, y, z) => {
        const slope = Math.abs(terrain.heightAt(x + 5, z) - terrain.heightAt(x - 5, z)) + Math.abs(terrain.heightAt(x, z + 5) - terrain.heightAt(x, z - 5));
        if (y > 2 && y < 72 && slope < 9 && rnd() < 0.55) pine(c, x, y, z, 0.8 + rnd() * 0.9);
      });
      scatter(c, 2500, VERGE + 3, 120, (x, y, z) => {
        if (y > -6 && rnd() < 0.25) rock(c, x, y, z, 0.7 + rnd() * 1.6);
      });
      for (let i = 0; i < t.n; i += 6) {
        if (Math.abs(t.curv[i]) < 0.03) continue;
        const side = t.curv[i] > 0 ? -1 : 1;
        const l = side * (t.hw[i] + VERGE + 1.6);
        c.b.box(t.px[i] + t.nx[i] * l, t.py[i], t.pz[i] + t.nz[i] * l, 0.2, 2.2, 0.2, 0, 0x3a424d);
        c.b.box(t.px[i] + t.nx[i] * l, t.py[i] + 1.6, t.pz[i] + t.nz[i] * l, 2.4, 1.3, 0.2, Math.atan2(t.tx[i], t.tz[i]), 0xf2c230, 0xf2c230);
      }
    } else {
      for (let i = 0; i < t.n; i += 11) {
        const side = (i / 11) % 2 === 0 ? 1 : -1;
        const l = side * (t.hw[i] + VERGE + 1.2);
        lamp(c, t.px[i] + t.nx[i] * l, t.py[i], t.pz[i] + t.nz[i] * l, Math.atan2(t.tx[i], t.tz[i]));
      }
      for (let i = 4; i < t.n; i += 23 + Math.floor(rnd() * 14)) {
        const side = rnd() < 0.5 ? 1 : -1;
        const l = side * (t.hw[i] + VERGE + 6 + rnd() * 12);
        const x = t.px[i] + t.nx[i] * l;
        const z = t.pz[i] + t.nz[i] * l;
        if (terrain.edgeAt(x, z) < VERGE + 3 || terrain.heightAt(x, z) < 0) continue;
        containers(c, x, terrain.heightAt(x, z), z, Math.atan2(t.tx[i], t.tz[i]));
      }
      scatter(c, 900, VERGE + 18, 44, (x, y, z, edge) => {
        if (y > 0 && edge > 24 && rnd() < 0.012) warehouse(c, x, y, z, Math.floor(rnd() * 4) * 1.5708, 22 + rnd() * 14, 16 + rnd() * 10);
      });
      scatter(c, 800, VERGE + 14, 40, (x, y, z) => {
        const shore = terrain.heightAt(x + 40, z) < 0 || terrain.heightAt(x - 40, z) < 0;
        if (y > 0 && y < 1.2 && shore && rnd() < 0.015) crane(c, x, y, z, rnd() * 6.28);
      });
      scatter(c, 3000, 60, 190, (x, y, z) => {
        if (y < -5 && rnd() < 0.012) boat(c, x, z, rnd() * 6.28, 0.8 + rnd() * 0.9);
      });
    }
    this.group.add(new Mesh(b.build(), new MeshLambertMaterial({ vertexColors: true, flatShading: true })));
    if (harbour) {
      const g = new PlaneGeometry(2600, 2600, 90, 90);
      g.rotateX(-Math.PI / 2);
      this.waterBase = new Float32Array(g.attributes.position.array as Float32Array);
      this.water = new Mesh(g, new MeshLambertMaterial({ color: new Color(0x2f8bb0), transparent: true, opacity: 0.9, flatShading: true, side: DoubleSide }));
      this.water.position.set(cx, WATER_Y, cz);
      this.water.frustumCulled = false;
      this.group.add(this.water);
    } else {
      const clouds = new Mesh(new PlaneGeometry(3600, 3600), new MeshBasicMaterial({ color: 0xf3f6fb, transparent: true, opacity: 0.92 }));
      clouds.rotation.x = -Math.PI / 2;
      clouds.position.set(cx, CLOUD_Y, cz);
      this.group.add(clouds);
    }
  }

  update(time: number): void {
    if (!this.water || !this.waterBase) return;
    const pos = this.water.geometry.attributes.position;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const x = this.waterBase[i];
      const z = this.waterBase[i + 2];
      arr[i + 1] = Math.sin(x * 0.045 + time * 1.3) * 0.28 + Math.cos(z * 0.05 + time * 1.0) * 0.24;
    }
    pos.needsUpdate = true;
  }
}
