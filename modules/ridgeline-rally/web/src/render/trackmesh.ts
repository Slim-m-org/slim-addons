import { CanvasTexture, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, BoxGeometry, Object3D, SRGBColorSpace } from 'three';
import { VERGE } from '../kart.ts';
import type { Track } from '../track.ts';
import type { TrackDef } from '../trackdefs.ts';
import { MeshBuilder, shade } from './geo.ts';

const BOX_LANES = [-4.5, 0, 4.5];
const WALL_H = 1.15;
const WALL_T = 0.7;

function strip(b: MeshBuilder, t: Track, a: (i: number) => number, c: (i: number) => number, dy: number, color: (i: number) => number | null, skip = 1): void {
  const at = (i: number, lat: number, col: number): number => b.vert(t.px[i] + t.nx[i] * lat, t.py[i] + dy, t.pz[i] + t.nz[i] * lat, col);
  for (let i = 0; i < t.n; i += skip) {
    const j = (i + skip) % t.n;
    const col = color(i);
    if (col === null) continue;
    b.quad(at(i, a(i), col), at(i, c(i), col), at(j, c(j), col), at(j, a(j), col));
  }
}

function wall(b: MeshBuilder, t: Track, side: number, lat: (i: number) => number, color: (i: number) => number, topColor: (i: number) => number): void {
  const p = (i: number, l: number, y: number, col: number): number => b.vert(t.px[i] + t.nx[i] * l, t.py[i] + y, t.pz[i] + t.nz[i] * l, col);
  for (let i = 0; i < t.n; i++) {
    const j = (i + 1) % t.n;
    const li = lat(i);
    const lj = lat(j);
    const o = side * WALL_T;
    const col = color(i);
    b.quad(p(i, li, 0, col), p(j, lj, 0, col), p(j, lj, WALL_H, col), p(i, li, WALL_H, col));
    b.quad(p(i, li + o, 0, shade(col, 0.85)), p(j, lj + o, 0, shade(col, 0.85)), p(j, lj + o, WALL_H, shade(col, 0.85)), p(i, li + o, WALL_H, shade(col, 0.85)));
    const top = topColor(i);
    b.quad(p(i, li, WALL_H, top), p(j, lj, WALL_H, top), p(j, lj + o, WALL_H, top), p(i, li + o, WALL_H, top));
  }
}

function bannerTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#16202b';
  g.fillRect(0, 0, 512, 96);
  const tile = 12;
  for (let y = 0; y < 96; y += tile) for (let x = 0; x < 512; x += tile) {
    if (y < tile || y >= 96 - tile) {
      g.fillStyle = (x / tile + y / tile) % 2 ? '#ffffff' : '#16202b';
      g.fillRect(x, y, tile, tile);
    }
  }
  g.fillStyle = '#ffd24a';
  g.font = 'bold 52px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('START / FINISH', 256, 50);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function arrowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#ff8a1f';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#ffe36b';
  for (let k = 0; k < 3; k++) {
    const y = 14 + k * 38;
    g.beginPath();
    g.moveTo(14, y + 28);
    g.lineTo(64, y);
    g.lineTo(114, y + 28);
    g.lineTo(114, y + 40);
    g.lineTo(64, y + 12);
    g.lineTo(14, y + 40);
    g.closePath();
    g.fill();
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

// The road and everything on it: asphalt, markings, kerbs, verge, walls, the start gantry, boost pads and item boxes.
export class TrackMesh {
  readonly group = new Group();
  private readonly cubes: InstancedMesh;
  private readonly cores: InstancedMesh;
  private readonly spots: Array<{ x: number; y: number; z: number }> = [];
  private readonly dummy = new Object3D();
  private readonly colors = [new Color(0xffd24a), new Color(0x4ad6ff), new Color(0xff6aa8), new Color(0x8dff6a)];

  constructor(private readonly t: Track, private readonly def: TrackDef) {
    const harbour = def.theme === 'harbour';
    const b = new MeshBuilder();
    const hw = (i: number): number => t.hw[i];
    const dunes = def.theme === 'dunes';
    const asphalt = harbour ? 0x4a4d54 : dunes ? 0x4a443f : 0x3d3f47;
    strip(b, t, (i) => -hw(i), (i) => hw(i), 0, (i) => shade(asphalt, 0.94 + 0.08 * ((i >> 2) % 2)));
    const verge = harbour ? 0x8b9096 : dunes ? 0xc7a468 : 0x8a7f63;
    strip(b, t, (i) => hw(i) + 1.4, (i) => hw(i) + VERGE, -0.03, () => verge);
    strip(b, t, (i) => -hw(i) - VERGE, (i) => -hw(i) - 1.4, -0.03, () => verge);
    strip(b, t, (i) => hw(i), (i) => hw(i) + 1.4, 0.07, (i) => ((i >> 1) % 2 ? 0xf2f2f2 : 0xd8392f));
    strip(b, t, (i) => -hw(i) - 1.4, (i) => -hw(i), 0.07, (i) => ((i >> 1) % 2 ? 0xf2f2f2 : 0xd8392f));
    const road = new Mesh(b.build(), new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }));
    this.group.add(road);

    const m = new MeshBuilder();
    strip(m, t, (i) => -hw(i) + 0.55, (i) => -hw(i) + 0.95, 0.045, () => 0xffffff);
    strip(m, t, (i) => hw(i) - 0.95, (i) => hw(i) - 0.55, 0.045, () => 0xffffff);
    strip(m, t, () => -0.18, () => 0.18, 0.045, (i) => ((i >> 2) % 2 ? 0xf2d34a : null), 1);
    const marks = new Mesh(m.build(), new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.group.add(marks);

    const w = new MeshBuilder();
    const wallColor = (i: number): number => (harbour ? ((i >> 2) % 2 ? 0xf0f0f0 : 0xdc3b30) : dunes ? ((i >> 2) % 2 ? 0xe8d6b4 : 0xb5532f) : 0xb9bec6);
    const wallTop = (i: number): number => (harbour || dunes ? wallColor(i) : 0xe6e9ee);
    wall(w, t, 1, (i) => hw(i) + VERGE, wallColor, wallTop);
    wall(w, t, -1, (i) => -hw(i) - VERGE, wallColor, wallTop);
    this.group.add(new Mesh(w.build(), new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })));

    this.addGantry();
    this.addPads();
    const total = def.boxes.length * BOX_LANES.length;
    this.cubes = new InstancedMesh(new BoxGeometry(1.7, 1.7, 1.7), new MeshLambertMaterial({ color: 0x7fc4ff, transparent: true, opacity: 0.78, emissive: 0x2a6fb0, emissiveIntensity: 0.9, depthWrite: false }), total);
    this.cores = new InstancedMesh(new BoxGeometry(0.9, 0.9, 0.9), new MeshBasicMaterial({}), total);
    this.cubes.frustumCulled = false;
    this.cores.frustumCulled = false;
    def.boxes.forEach((f, row) => BOX_LANES.forEach((lat, lane) => {
      const p = t.at(f * t.length, lat);
      this.spots.push({ x: p.x, y: p.y + 1.7, z: p.z });
      this.cores.setColorAt(row * BOX_LANES.length + lane, this.colors[(row + lane) % this.colors.length]);
    }));
    this.group.add(this.cubes, this.cores);
  }

  // The whole gantry, so a close phone camera can hide the beam and lettering that sit behind the HUD.
  readonly gantrySign = new Group();
  gantryAt(): { x: number; y: number; z: number } {
    const t = this.t;
    return { x: t.px[0], y: t.py[0] + 6.1, z: t.pz[0] };
  }

  private addGantry(): void {
    const t = this.t;
    const hw = t.hw[0];
    const b = new MeshBuilder();
    const pole = 0x2d3440;
    const px = (lat: number): { x: number; z: number } => ({ x: t.px[0] + t.nx[0] * lat, z: t.pz[0] + t.nz[0] * lat });
    const yaw = Math.atan2(t.tx[0], t.tz[0]);
    const y0 = t.py[0];
    for (const side of [-1, 1]) {
      const p = px(side * (hw + 2.6));
      b.box(p.x, y0, p.z, 1.1, 8.4, 1.1, yaw, pole, 0x59616f);
    }
    const mid = px(0);
    b.box(mid.x, y0 + 7.6, mid.z, (hw + 2.6) * 2 + 1.1, 0.9, 1.1, yaw, pole, 0x59616f);
    this.gantrySign.add(new Mesh(b.build(), new MeshLambertMaterial({ vertexColors: true })));
    const banner = new Mesh(new PlaneGeometry((hw + 2.6) * 2, 2.6), new MeshBasicMaterial({ map: bannerTexture() }));
    banner.position.set(mid.x, y0 + 6.1, mid.z);
    banner.rotation.y = yaw + Math.PI;
    this.gantrySign.add(banner);
    const back = new Mesh(new PlaneGeometry((hw + 2.6) * 2, 2.6), new MeshBasicMaterial({ color: 0x16202b }));
    back.position.copy(banner.position);
    back.rotation.y = yaw;
    back.translateZ(0.02);
    this.gantrySign.add(back);
    this.group.add(this.gantrySign);
    const c = new MeshBuilder();
    const cells = 10;
    const len = 1.8;
    const cell = (hw * 2) / cells;
    for (let r = 0; r < 2; r++) for (let k = 0; k < cells; k++) {
      const lat = -hw + cell * (k + 0.5);
      const p = px(lat);
      c.box(p.x + t.tx[0] * (r - 0.5) * len, y0 + 0.02, p.z + t.tz[0] * (r - 0.5) * len, cell, 0.03, len, yaw, (k + r) % 2 ? 0xf5f5f5 : 0x17191e);
    }
    this.group.add(new Mesh(c.build(), new MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
  }

  private addPads(): void {
    const tex = arrowTexture();
    const mat = new MeshBasicMaterial({ map: tex, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    for (const [f, lat] of this.def.pads) {
      const at = this.t.at(f * this.t.length, lat * this.t.at(f * this.t.length).hw);
      const mesh = new Mesh(new PlaneGeometry(6.4, 10), mat);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.set(-Math.PI / 2, at.yaw + Math.PI, 0);
      mesh.position.set(at.x, at.y + 0.1, at.z);
      this.group.add(mesh);
    }
  }

  // Spins the item boxes and hides the ones somebody has taken.
  update(time: number, mask: number): void {
    const d = this.dummy;
    const m = new Matrix4();
    this.spots.forEach((s, i) => {
      const on = (mask & (1 << i)) !== 0;
      const k = on ? 1 : 0.0001;
      d.position.set(s.x, s.y + Math.sin(time * 2 + i) * 0.18, s.z);
      d.rotation.set(time * 0.7 + i, time * 1.1, 0);
      d.scale.setScalar(k);
      d.updateMatrix();
      this.cubes.setMatrixAt(i, d.matrix);
      d.rotation.set(-time * 1.3, time * 0.9 + i, 0.5);
      d.scale.setScalar(on ? 1 + Math.sin(time * 5 + i) * 0.12 : 0.0001);
      d.updateMatrix();
      m.copy(d.matrix);
      this.cores.setMatrixAt(i, m);
    });
    this.cubes.instanceMatrix.needsUpdate = true;
    this.cores.instanceMatrix.needsUpdate = true;
    if (this.cores.instanceColor) this.cores.instanceColor.needsUpdate = true;
  }
}
