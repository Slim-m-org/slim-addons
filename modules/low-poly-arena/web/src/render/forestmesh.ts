import {
  Color, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Quaternion, Sphere, Vector3, type BufferGeometry, type Material,
} from 'three';
import type { ForestProps, Rock } from '../forest.ts';
import type { Terrain } from '../terrain.ts';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { World } from '../world.ts';
import { GeoBuilder } from './geo.ts';
import { dress } from './surface.ts';
import { creekOf, type CreekWater } from '../creekwater.ts';
import { Water, streamGeometry } from './water.ts';
import { birch, blob, pine, snag, soften } from './trees.ts';

const GRASS_PER_M2 = 6;
const CHUNK = 20;
const UP = new Vector3(0, 1, 0);

function addRock(g: GeoBuilder, r: Rock): void {
  const rnd = mulberry32(r.seed);
  const base = new Color(0x8b8f8e).lerp(new Color(0x77705f), rnd() * 0.5);
  const moss = new Color(0x6c8a4a);
  const level = (y: number, k: number): number[][] => {
    const pts: number[][] = [];
    const hw = (r.w / 2) * k;
    const hd = (r.d / 2) * k;
    const c = 0.3;
    for (const [sx, sz] of [[1, 1 - c], [1 - c, 1], [c - 1, 1], [-1, 1 - c], [-1, c - 1], [c - 1, -1], [1 - c, -1], [1, c - 1]]) {
      pts.push([r.x + sx * hw * (0.95 + rnd() * 0.05), y + (rnd() - 0.5) * 0.12, r.z + sz * hd * (0.95 + rnd() * 0.05)]);
    }
    return pts;
  };
  const rings = [level(r.y - 1, 1.04), level(r.y + r.h * 0.3, 1), level(r.y + r.h * 0.62, 0.95), level(r.y + r.h * 0.97, 0.7)];
  g.inside = [r.x, r.y + r.h * 0.3, r.z];
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      g.tri(rings[k][i], rings[k][j], rings[k + 1][i], base.clone().multiplyScalar(0.8 + rnd() * 0.3));
      g.tri(rings[k][j], rings[k + 1][j], rings[k + 1][i], base.clone().multiplyScalar(0.8 + rnd() * 0.3));
    }
  }
  for (let i = 0; i < 8; i++) g.tri(rings[3][i], rings[3][(i + 1) % 8], [r.x, r.y + r.h, r.z], base.clone().lerp(moss, 0.35 + rnd() * 0.4).multiplyScalar(0.95 + rnd() * 0.2));
  g.inside = null;
}

// A trunk that stands in the water keeps its collision, so it gets a bank of stones and mud to stand on.
function addIslets(g: GeoBuilder, props: ForestProps, creek: CreekWater): void {
  const rnd = mulberry32(88);
  const mud = new Color(0x5a5238);
  for (const t of props.trees) {
    const d = creek.depthAt(t.x, t.z);
    if (!(d > 0.05)) continue;
    const top = creek.surfaceAt(t.x) + 0.16;
    const rim = t.r + 0.8;
    const ring = (k: number): number[] => [t.x + Math.cos(k * 0.785) * rim * (0.9 + rnd() * 0.2), top, t.z + Math.sin(k * 0.785) * rim * (0.9 + rnd() * 0.2)];
    const pts = Array.from({ length: 8 }, (_, k) => ring(k));
    g.inside = null;
    for (let k = 0; k < 8; k++) {
      g.tri([t.x, top + 0.03, t.z], pts[(k + 1) % 8], pts[k], mud.clone().multiplyScalar(0.9 + rnd() * 0.2));
      const low = [pts[k][0] * 1.0, top - 0.7, pts[k][2]];
      const low2 = [pts[(k + 1) % 8][0], top - 0.7, pts[(k + 1) % 8][2]];
      g.tri(pts[k], pts[(k + 1) % 8], low, mud.clone().multiplyScalar(0.8));
      g.tri(pts[(k + 1) % 8], low2, low, mud.clone().multiplyScalar(0.75));
      if (k % 2 === 0) blob(g, pts[k][0], top + 0.05, pts[k][2], 0.28 + rnd() * 0.2, 0x8f8f86, rnd);
    }
  }
}

function addLogs(g: GeoBuilder, props: ForestProps): void {
  for (const l of props.logs) {
    const n = 9;
    const r = 0.45;
    const y = l.y + 0.4;
    const at = (end: number, k: number): number[][] => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const u = Math.cos(a) * r * k;
      const v = y + Math.sin(a) * r * k;
      return l.alongX ? [l.x + end, v, l.z + u] : [l.x + u, v, l.z + end];
    });
    const a = at(-l.len / 2, 1);
    const b = at(l.len / 2, 1);
    const bark = new Color(0x6b523c);
    const moss = new Color(0x64803f);
    g.inside = [l.x, y, l.z];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const top = Math.sin(((i + 0.5) / n) * Math.PI * 2) > 0.5;
      g.quad(a[i], a[j], b[j], b[i], (top ? bark.clone().lerp(moss, 0.55) : bark).clone().multiplyScalar(0.88 + ((i * 7) % 5) * 0.06));
      for (const [pts, end] of [[a, -l.len / 2], [b, l.len / 2]] as const) {
        const mid = l.alongX ? [l.x + end * 1.001, y, l.z] : [l.x, y, l.z + end * 1.001];
        g.tri(pts[i], pts[j], mid, new Color(0xc0a073).multiplyScalar(0.9 + (i & 1) * 0.12));
      }
    }
    g.inside = null;
  }
}

const creekAt = (x: number): number => 6 * Math.sin(x * 0.05);
const smooth01 = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

function addGround(g: GeoBuilder, t: Terrain, creek: CreekWater): BufferGeometry {
  const lush = new Color(0x58803c);
  const dry = new Color(0x8d934f);
  const needles = new Color(0x74603f);
  const soil = new Color(0x7a6448);
  const gravel = new Color(0x8b8470);
  const mud = new Color(0x3d4a3c);
  const bank = new Color(0x7b7556);
  const wet = new Color(0x4f5640);
  const wave = (a: number, b: number): number => 0.5 + 0.5 * Math.sin(a * 0.13 + 1.3 * Math.sin(b * 0.09)) * Math.cos(b * 0.11);
  const paint = (x: number, z: number): Color => {
    const [, up] = t.normal(x, z);
    const col = lush.clone().lerp(dry, wave(x, z) * 0.6);
    col.lerp(needles, Math.max(0, wave(x * 2.3 + 40, z * 2.1) - 0.62) * 1.3);
    col.lerp(soil, Math.min(0.85, Math.max(0, 0.93 - up) * 7));
    const d = creek.depthAt(x, z);
    if (Number.isNaN(d)) return col.lerp(gravel, 0.7 * (1 - smooth01((Math.abs(z - creekAt(x)) - 1.5) / 2)));
    if (d < -3) return col;
    if (d > 0) return col.lerpColors(gravel, mud, Math.min(1, d / 0.9));
    // Above the waterline: wet mud, then pebbly bank, then grass.
    const away = creek.awayAt(x, z);
    const low = 1 - smooth01((-d - 0.1) / 1.1);
    return col.lerp(bank, 0.75 * low * (1 - smooth01((away - 0.3) / 1.6))).lerp(wet, 0.8 * (1 - smooth01(-d / 0.45)) * (1 - smooth01(away / 0.9)));
  };
  const paints: Color[] = [];
  for (let j = 0; j < t.n; j++) for (let i = 0; i < t.n; i++) paints.push(paint(i * t.cell - t.extent, j * t.cell - t.extent));
  const point = (i: number, j: number): number[] => [i * t.cell - t.extent, t.at(i, j), j * t.cell - t.extent];
  for (let j = 0; j + 1 < t.n; j++) {
    for (let i = 0; i + 1 < t.n; i++) {
      const [here, east, south, far] = [point(i, j), point(i + 1, j), point(i, j + 1), point(i + 1, j + 1)];
      const k = j * t.n + i;
      const [ca, cb, cc, cd] = [paints[k], paints[k + 1], paints[k + t.n], paints[k + t.n + 1]];
      g.tri(here, south, east, ca, [ca, cc, cb]);
      g.tri(east, south, far, cb, [cb, cc, cd]);
    }
  }
  const geo = g.build();
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, ...t.normal(p.getX(i), p.getZ(i)));
  return geo;
}

function tuft(): BufferGeometry {
  const g = new GeoBuilder();
  const low = new Color(0x3f6429);
  const high = new Color(0x93ac55);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28 + 0.3;
    const x = Math.cos(a) * 0.09;
    const z = Math.sin(a) * 0.09;
    const w = 0.019;
    const tall = 0.2 + ((i * 3) % 5) * 0.045;
    const p = [x - Math.sin(a) * w, -0.03, z + Math.cos(a) * w];
    const q = [x + Math.sin(a) * w, -0.03, z - Math.cos(a) * w];
    const tip = [x * 2.1, tall, z * 2.1];
    // Both sides are real faces: a double-sided material would flip the normal and draw the back black.
    g.tri(p, q, tip, low, [low, low, high]);
    g.tri(q, p, tip, low, [low, low, high]);
  }
  const geo = g.build();
  // Blades borrow the ground's upward normal, so they light like the ground instead of flickering.
  const n = geo.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return geo;
}

function flower(): BufferGeometry {
  const g = new GeoBuilder();
  g.bar([0, 0, 0], [0.01, 0.26, 0], 0.006, 0.004, 3, 0x4f7a35, false);
  const petal = new Color(1, 1, 1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283;
    const b = a + 0.8;
    const p = [0.01 + Math.cos(a) * 0.045, 0.275, Math.sin(a) * 0.045];
    const q = [0.01 + Math.cos(b) * 0.045, 0.275, Math.sin(b) * 0.045];
    g.tri([0.01, 0.26, 0], q, p, petal);
    g.tri([0.01, 0.26, 0], p, q, petal);
  }
  return g.build();
}

interface GrassChunk { mesh: InstancedMesh; x: number; z: number; full: number }

export class ForestView {
  readonly group = new Group();
  readonly water: Water;
  readonly creek: CreekWater;
  readonly ground: Mesh;
  private readonly chunks: GrassChunk[] = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly tint = new Color();
  private readonly leaves: MeshLambertMaterial;

  constructor(world: World) {
    const props = world.forest!;
    const solid = dress(new MeshLambertMaterial({ vertexColors: true }), { grain: 0.3 });
    this.leaves = dress(new MeshLambertMaterial({ vertexColors: true }), { sway: 0.009, through: 0.4 });
    const creek = creekOf(world.terrain!);
    this.creek = creek;
    const ground = (this.ground = new Mesh(addGround(new GeoBuilder(), world.terrain!, creek), dress(new MeshLambertMaterial({ vertexColors: true }), { grain: 0.55 })));
    ground.receiveShadow = true;
    ground.castShadow = true;
    const s = new GeoBuilder();
    for (const r of props.rocks) addRock(s, r);
    addLogs(s, props);
    addIslets(s, props, creek);
    const stones = new Mesh(s.build(), solid);
    stones.castShadow = stones.receiveShadow = true;
    this.water = new Water(streamGeometry(creek, world.terrain!), creek);
    this.group.add(ground, stones);

    const pines = [pine(1), pine(2), pine(3)];
    const all = props.trees;
    pines.forEach((p, i) => this.plant(all.filter((t, k) => t.kind === 0 && (k >> 1) % 3 === i), p, solid));
    this.plant(all.filter((t) => t.kind === 1), birch(), solid);
    this.plant(all.filter((t) => t.kind === 2), { wood: snag(), leaf: null }, solid);
    this.bushes(props);
    this.pebbles(world, solid);
    this.grass(world);
    this.flowers(world);
  }

  private instances(geo: BufferGeometry, mat: Material, n: number): InstancedMesh {
    const mesh = new InstancedMesh(geo, mat, n);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  private plant(trees: ForestProps['trees'], geo: { wood: BufferGeometry; leaf: BufferGeometry | null }, mat: Material): void {
    if (trees.length === 0) return;
    const wood = this.instances(geo.wood, mat, trees.length);
    const leaf = geo.leaf ? this.instances(geo.leaf, this.leaves, trees.length) : null;
    trees.forEach((t, i) => {
      this.q.setFromAxisAngle(UP, t.turn);
      // The trunk is drawn as wide as the box that stops bullets.
      const wide = t.kind === 0 ? t.r / 0.026 : t.kind === 1 ? t.r / 0.023 : t.r / 0.045;
      wood.setMatrixAt(i, this.m.compose(new Vector3(t.x, t.y, t.z), this.q, new Vector3(wide, t.h, wide)));
      const crown = t.kind === 0 ? t.h * 0.85 : t.h;
      leaf?.setMatrixAt(i, this.m.compose(new Vector3(t.x, t.y, t.z), this.q, new Vector3(crown, t.h, crown)));
      leaf?.setColorAt(i, this.tint.setRGB(t.tone, 0.94 + (t.tone - 1) * 0.5, t.tone * 0.94));
    });
  }

  private bushes(props: ForestProps): void {
    const list = props.bushes.filter((b) => !(this.creek.depthAt(b.x, b.z) > -0.5));
    const rnd = mulberry32(9);
    const g = new GeoBuilder();
    for (const [x, y, z, r] of [[0, 0.42, 0, 0.6], [0.5, 0.32, 0.15, 0.42], [-0.42, 0.34, 0.25, 0.44], [0.05, 0.3, -0.5, 0.4]]) blob(g, x, y, z, r, 0x52793a, rnd);
    const mesh = this.instances(soften(g.build(), () => 0.1, 0.5), dress(new MeshLambertMaterial({ vertexColors: true }), { sway: 0.03, through: 0.45 }), list.length);
    list.forEach((b, i) => {
      this.q.setFromAxisAngle(UP, b.turn);
      mesh.setMatrixAt(i, this.m.compose(new Vector3(b.x, b.y, b.z), this.q, new Vector3(b.s, b.s, b.s)));
      mesh.setColorAt(i, this.tint.setRGB(b.tone, 1, b.tone * 0.9));
    });
  }

  // Small stones along the stream and loose in the woods.
  private pebbles(world: World, mat: Material): void {
    const rnd = mulberry32(31);
    const g = new GeoBuilder();
    blob(g, 0, 0.1, 0, 0.5, 0xa3a097, rnd);
    const n = 900;
    const mesh = this.instances(g.build(), mat, n);
    for (let i = 0; i < n; i++) {
      const x = (rnd() * 2 - 1) * world.half;
      const z = i < n * 0.75 ? creekAt(x) + (rnd() + rnd() + rnd() - 1.5) * 8 : (rnd() * 2 - 1) * world.half;
      const s = 0.07 + rnd() ** 3 * 0.42;
      this.q.setFromAxisAngle(UP, rnd() * 6.28);
      mesh.setMatrixAt(i, this.m.compose(new Vector3(x, world.terrain!.height(x, z), z), this.q, new Vector3(s * (1 + rnd() * 0.6), s * 0.7, s)));
      const t = 0.7 + rnd() * 0.45;
      mesh.setColorAt(i, this.tint.setRGB(t, t, t * 0.97));
    }
  }

  private flowers(world: World): void {
    const rnd = mulberry32(57);
    const n = 1500;
    const mesh = new InstancedMesh(flower(), dress(new MeshLambertMaterial({ vertexColors: true }), { sway: 0.5 }), n);
    const kinds = [0xf6f1e2, 0xf2c641, 0xb48be0, 0xf08a6b];
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < n; i++) {
      if (i % 12 === 0) {
        cx = (rnd() * 2 - 1) * (world.half - 4);
        do cz = (rnd() * 2 - 1) * (world.half - 4); while (Math.abs(cz - creekAt(cx)) < 8);
      }
      const x = cx + (rnd() - 0.5) * 5;
      const z = cz + (rnd() - 0.5) * 5;
      const s = 0.8 + rnd() * 0.7;
      this.q.setFromAxisAngle(UP, rnd() * 6.28);
      mesh.setMatrixAt(i, this.m.compose(new Vector3(x, world.terrain!.height(x, z), z), this.q, new Vector3(s, s, s)));
      mesh.setColorAt(i, this.tint.setHex(kinds[Math.floor(i / 12) % 4]));
    }
    mesh.receiveShadow = true;
    this.blooms = mesh;
    this.group.add(mesh);
  }

  private blooms: InstancedMesh | null = null;

  private grass(world: World): void {
    const t = world.terrain!;
    const rnd = mulberry32(77);
    const geo = tuft();
    const mat = dress(new MeshLambertMaterial({ vertexColors: true }), { sway: 0.75, through: 0.5 });
    const full = Math.round(CHUNK * CHUNK * GRASS_PER_M2);
    for (let cx = -world.half; cx < world.half; cx += CHUNK) {
      for (let cz = -world.half; cz < world.half; cz += CHUNK) {
        const mesh = new InstancedMesh(geo, mat, full);
        mesh.receiveShadow = true;
        let n = 0;
        for (let i = 0; i < full; i++) {
          const x = cx + rnd() * CHUNK;
          const z = cz + rnd() * CHUNK;
          const k = 0.65 + rnd() * rnd() * 1.3;
          const spin = rnd() * 6.28;
          const wet = this.creek.depthAt(x, z);
          if (wet > -0.7 || (Number.isNaN(wet) && Math.abs(z - creekAt(x)) < 2.4 - rnd() * 0.8)) continue;
          if (world.query(x, z, x, z).some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y0 < t.height(x, z) + 0.4)) continue;
          this.q.setFromAxisAngle(UP, spin);
          mesh.setMatrixAt(n++, this.m.compose(new Vector3(x, t.height(x, z), z), this.q, new Vector3(k, k, k)));
        }
        const mx = cx + CHUNK / 2;
        const mz = cz + CHUNK / 2;
        mesh.boundingSphere = new Sphere(new Vector3(mx, t.height(mx, mz), mz), CHUNK);
        this.group.add(mesh);
        this.chunks.push({ mesh, x: mx, z: mz, full: n });
      }
    }
  }

  // `density` is the share of tufts drawn close by; it thins with distance, out to `reach`.
  update(x: number, z: number, density: number, reach: number): void {
    if (this.blooms) this.blooms.visible = density > 0;
    for (const c of this.chunks) {
      const d = Math.max(0, Math.hypot(c.x - x, c.z - z) - CHUNK * 0.7);
      c.mesh.visible = density > 0 && d < reach;
      c.mesh.count = Math.round(c.full * density * Math.max(0.3, 1 - d / (reach * 0.8)));
    }
  }
}
