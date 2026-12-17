import {
  Color, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Quaternion, Sphere, Vector3, type BufferGeometry,
} from 'three';
import type { ForestProps, Rock } from '../forest.ts';
import type { Terrain } from '../terrain.ts';
import { mulberry32 } from '../util.ts';
import type { World } from '../world.ts';
import { GeoBuilder } from './geo.ts';

const GRASS_PER_M2 = 2.4;
const CHUNK = 20;
const UP = new Vector3(0, 1, 0);

function ring(x: number, y: number, z: number, r: number, n: number, off: number, wobble: (i: number) => number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + off) / n) * Math.PI * 2;
    const k = r * wobble(i);
    out.push([x + Math.cos(a) * k, y + (wobble(i) - 1) * r * 0.5, z + Math.sin(a) * k]);
  }
  return out;
}

function tube(g: GeoBuilder, from: [number, number, number], to: [number, number, number], r0: number, r1: number, n: number, hex: number): void {
  const one = (): number => 1;
  const a = ring(...from, r0, n, 0, one);
  const b = ring(...to, r1, n, 0, one);
  const base = new Color(hex);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    g.inside = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    g.quad(a[i], a[j], b[j], b[i], base.clone().multiplyScalar(0.88 + ((i * 5) % 4) * 0.07));
  }
  g.inside = null;
}

// Unit trees: one metre tall and wide, scaled per instance. Trunks and leaves are apart so that only leaves take the tint.
function pine(seed: number): { wood: BufferGeometry; leaf: BufferGeometry } {
  const rnd = mulberry32(seed);
  const wood = new GeoBuilder();
  tube(wood, [0, -0.06, 0], [0, 0.94, 0], 0.028, 0.006, 8, 0x6a4c36);
  for (let i = 0; i < 7; i++) {
    const a = rnd() * 6.28;
    const y = 0.16 + rnd() * 0.12;
    tube(wood, [0, y, 0], [Math.cos(a) * 0.09, y + 0.012, Math.sin(a) * 0.09], 0.005, 0.002, 4, 0x5b4231);
  }
  const leaf = new GeoBuilder();
  const tiers = 8;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = 0.27 + f * 0.6;
    const r = 0.2 * (1 - f) ** 0.85 + 0.035;
    const tall = 0.17 - f * 0.05;
    const n = 12;
    const jag = Array.from({ length: n }, (_, i) => (i & 1 ? 0.72 : 1) * (0.88 + rnd() * 0.24));
    const rim = ring(0, y, 0, r, n, rnd(), (i) => jag[i]);
    const tone = new Color(0x2f6b3c).lerp(new Color(0x6ea04d), f * 0.55);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const shade = tone.clone().multiplyScalar(0.84 + rnd() * 0.26);
      leaf.tri(rim[j], rim[i], [0, y + tall, 0], shade);
      leaf.tri(rim[i], rim[j], [0, y + tall * 0.28, 0], shade.clone().multiplyScalar(0.55));
    }
  }
  return { wood: wood.build(), leaf: leaf.build() };
}

function blob(g: GeoBuilder, cx: number, cy: number, cz: number, r: number, hex: number, rnd: () => number): void {
  const n = 8;
  const rings = [-0.8, -0.25, 0.35, 0.85].map((k) => ring(cx, cy + k * r * 0.8, cz, r * Math.sqrt(1 - k * k), n, rnd(), () => 0.88 + rnd() * 0.24));
  const base = new Color(hex);
  const tint = (): Color => base.clone().multiplyScalar(0.82 + rnd() * 0.3);
  g.inside = [cx, cy, cz];
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      g.tri(rings[k][i], rings[k][j], rings[k + 1][i], tint());
      g.tri(rings[k][j], rings[k + 1][j], rings[k + 1][i], tint());
    }
  }
  for (let i = 0; i < n; i++) {
    g.tri(rings[0][i], rings[0][(i + 1) % n], [cx, cy - r * 0.85, cz], tint().multiplyScalar(0.7));
    g.tri(rings[3][i], rings[3][(i + 1) % n], [cx, cy + r * 0.85, cz], tint().multiplyScalar(1.08));
  }
  g.inside = null;
}

function birch(): { wood: BufferGeometry; leaf: BufferGeometry } {
  const rnd = mulberry32(5);
  const wood = new GeoBuilder();
  tube(wood, [0, -0.06, 0], [0, 0.85, 0], 0.024, 0.008, 8, 0xd9d4c6);
  for (let i = 0; i < 7; i++) {
    const y = 0.06 + i * 0.075;
    const r = 0.0244 - 0.0176 * (y + 0.06);
    tube(wood, [0, y, 0], [0, y + 0.006, 0], r, r, 8, 0x3b3833);
  }
  const leaf = new GeoBuilder();
  for (const [x, y, z, r] of [[0, 0.62, 0, 0.17], [0.1, 0.72, 0.06, 0.13], [-0.1, 0.74, -0.04, 0.13], [0.02, 0.86, 0, 0.13], [-0.03, 0.58, 0.11, 0.1]]) blob(leaf, x, y, z, r, 0x93ad45, rnd);
  return { wood: wood.build(), leaf: leaf.build() };
}

function snag(): BufferGeometry {
  const g = new GeoBuilder();
  tube(g, [0, -0.1, 0], [0, 1, 0], 0.05, 0.016, 7, 0x8d8172);
  for (const [a, y, l] of [[0.4, 0.5, 0.22], [2.6, 0.66, 0.2], [4.4, 0.8, 0.15], [1.5, 0.88, 0.12]]) tube(g, [0, y, 0], [Math.cos(a) * l, y + 0.1, Math.sin(a) * l], 0.016, 0.005, 5, 0x7d7264);
  return g.build();
}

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

function addGround(g: GeoBuilder, t: Terrain): void {
  const rnd = mulberry32(11);
  const lush = new Color(0x5f8a45);
  const dry = new Color(0x8f9a52);
  const soil = new Color(0x86704f);
  const bed = new Color(0x9a9079);
  const point = (i: number, j: number): number[] => [i * t.cell - t.extent, t.at(i, j), j * t.cell - t.extent];
  const paint = (a: number[], b: number[], c: number[]): Color => {
    const x = (a[0] + b[0] + c[0]) / 3;
    const z = (a[2] + b[2] + c[2]) / 3;
    const span = Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1]);
    const patch = 0.5 + 0.5 * Math.sin(x * 0.13 + 1.3 * Math.sin(z * 0.09)) * Math.cos(z * 0.11);
    const col = lush.clone().lerp(dry, patch * 0.6);
    const creek = Math.abs(z - 6 * Math.sin(x * 0.05));
    if (creek < 5.5) col.lerp(bed, 0.85 * (1 - creek / 7));
    if (span > 0.75) col.lerp(soil, Math.min(0.75, (span - 0.75) * 1.1));
    return col.multiplyScalar(0.93 + rnd() * 0.14);
  };
  for (let j = 0; j + 1 < t.n; j++) {
    for (let i = 0; i + 1 < t.n; i++) {
      const a = point(i, j);
      const b = point(i + 1, j);
      const c = point(i, j + 1);
      const d = point(i + 1, j + 1);
      g.tri(a, c, b, paint(a, b, c));
      g.tri(b, c, d, paint(b, c, d));
    }
  }
}

function tuft(): BufferGeometry {
  const g = new GeoBuilder();
  const low = new Color(0x587f3d);
  const high = new Color(0xa3b860);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28 + 0.3;
    const x = Math.cos(a) * 0.09;
    const z = Math.sin(a) * 0.09;
    const w = 0.022;
    const tall = 0.2 + ((i * 3) % 5) * 0.03;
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

interface GrassChunk { mesh: InstancedMesh; x: number; z: number; full: number }

export class ForestView {
  readonly group = new Group();
  private readonly chunks: GrassChunk[] = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly tint = new Color();

  constructor(private readonly world: World) {
    const props = world.forest!;
    const solid = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const g = new GeoBuilder();
    addGround(g, world.terrain!);
    const ground = new Mesh(g.build(), solid);
    ground.receiveShadow = true;
    ground.castShadow = true;
    const s = new GeoBuilder();
    for (const r of props.rocks) addRock(s, r);
    addLogs(s, props);
    const stones = new Mesh(s.build(), solid);
    stones.castShadow = stones.receiveShadow = true;
    this.group.add(ground, stones);

    const pines = [pine(1), pine(2), pine(3)];
    const all = props.trees;
    pines.forEach((p, i) => this.plant(all.filter((t, k) => t.kind === 0 && (k >> 1) % 3 === i), p, solid));
    this.plant(all.filter((t) => t.kind === 1), birch(), solid);
    this.plant(all.filter((t) => t.kind === 2), { wood: snag(), leaf: null }, solid);
    this.bushes(props, solid);
    this.grass(world);
  }

  private instances(geo: BufferGeometry, mat: MeshLambertMaterial, n: number): InstancedMesh {
    const mesh = new InstancedMesh(geo, mat, n);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  private plant(trees: ForestProps['trees'], geo: { wood: BufferGeometry; leaf: BufferGeometry | null }, mat: MeshLambertMaterial): void {
    if (trees.length === 0) return;
    const wood = this.instances(geo.wood, mat, trees.length);
    const leaf = geo.leaf ? this.instances(geo.leaf, mat, trees.length) : null;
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

  private bushes(props: ForestProps, mat: MeshLambertMaterial): void {
    const rnd = mulberry32(9);
    const g = new GeoBuilder();
    for (const [x, y, z, r] of [[0, 0.42, 0, 0.6], [0.5, 0.32, 0.15, 0.42], [-0.42, 0.34, 0.25, 0.44], [0.05, 0.3, -0.5, 0.4]]) blob(g, x, y, z, r, 0x52793a, rnd);
    const mesh = this.instances(g.build(), mat, props.bushes.length);
    props.bushes.forEach((b, i) => {
      this.q.setFromAxisAngle(UP, b.turn);
      mesh.setMatrixAt(i, this.m.compose(new Vector3(b.x, b.y, b.z), this.q, new Vector3(b.s, b.s, b.s)));
      mesh.setColorAt(i, this.tint.setRGB(b.tone, 1, b.tone * 0.9));
    });
  }

  private grass(world: World): void {
    const t = world.terrain!;
    const rnd = mulberry32(77);
    const geo = tuft();
    const mat = new MeshLambertMaterial({ vertexColors: true });
    const full = Math.round(CHUNK * CHUNK * GRASS_PER_M2);
    for (let cx = -world.half; cx < world.half; cx += CHUNK) {
      for (let cz = -world.half; cz < world.half; cz += CHUNK) {
        const mesh = new InstancedMesh(geo, mat, full);
        mesh.receiveShadow = true;
        let n = 0;
        for (let i = 0; i < full; i++) {
          const x = cx + rnd() * CHUNK;
          const z = cz + rnd() * CHUNK;
          const k = 0.7 + rnd() * 0.7;
          const spin = rnd() * 6.28;
          if (Math.abs(z - 6 * Math.sin(x * 0.05)) < 4.5) continue;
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

  // `density` is the share of tufts drawn; `reach` how far away they are still drawn.
  update(x: number, z: number, density: number, reach: number): void {
    for (const c of this.chunks) {
      c.mesh.visible = density > 0 && Math.hypot(c.x - x, c.z - z) < reach + CHUNK * 0.7;
      c.mesh.count = Math.round(c.full * density);
    }
  }
}
