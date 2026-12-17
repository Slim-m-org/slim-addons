import { Color, type BufferGeometry } from 'three';
import { mulberry32 } from '../util.ts';
import { PALETTE, type World } from '../world.ts';
import { GeoBuilder } from './geo.ts';

function wedge(g: GeoBuilder, r: World['ramps'][number], hex: number): void {
  const base = new Color(hex);
  const { x0, x1, z0, z1, yHi, yLo } = r;
  const p = (x: number, y: number, z: number): number[] => [x, y, z];
  const hiHigh = r.axis === 'z' ? (r.hiAt === z0 ? 0 : 1) : r.hiAt === x0 ? 0 : 1;
  const top = base.clone().multiplyScalar(1.1);
  const side = base.clone().multiplyScalar(0.85);
  const back = base.clone().multiplyScalar(0.95);
  if (r.axis === 'z') {
    const hz = hiHigh === 0 ? z0 : z1;
    const lz = hiHigh === 0 ? z1 : z0;
    g.quad(p(x0, yHi, hz), p(x0, yLo, lz), p(x1, yLo, lz), p(x1, yHi, hz), top);
    g.tri(p(x0, yLo, hz), p(x0, yLo, lz), p(x0, yHi, hz), side);
    g.tri(p(x1, yLo, lz), p(x1, yLo, hz), p(x1, yHi, hz), side);
    g.quad(p(x0, yLo, hz), p(x0, yHi, hz), p(x1, yHi, hz), p(x1, yLo, hz), back);
  } else {
    const hx = hiHigh === 0 ? x0 : x1;
    const lx = hiHigh === 0 ? x1 : x0;
    g.quad(p(hx, yHi, z0), p(hx, yHi, z1), p(lx, yLo, z1), p(lx, yLo, z0), top);
    g.tri(p(hx, yLo, z0), p(hx, yHi, z0), p(lx, yLo, z0), side);
    g.tri(p(lx, yLo, z1), p(hx, yHi, z1), p(hx, yLo, z1), side);
    g.quad(p(hx, yLo, z0), p(hx, yLo, z1), p(hx, yHi, z1), p(hx, yHi, z0), back);
  }
}

function floor(g: GeoBuilder, half: number, rnd: () => number): void {
  const n = 16;
  const s = (half * 2) / n;
  const a = new Color(0x9a9483);
  const b = new Color(0x8a8575);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x0 = -half + i * s;
      const z0 = -half + j * s;
      const c = ((i + j) & 1 ? a : b).clone().multiplyScalar(0.96 + rnd() * 0.08);
      const p = (x: number, z: number): number[] => [x, 0, z];
      if ((i * 7 + j * 3) & 1) {
        g.tri(p(x0, z1(z0, s)), p(x0 + s, z1(z0, s)), p(x0 + s, z0), c);
        g.tri(p(x0, z1(z0, s)), p(x0 + s, z0), p(x0, z0), c.clone().multiplyScalar(0.97));
      } else {
        g.tri(p(x0, z0), p(x0, z1(z0, s)), p(x0 + s, z1(z0, s)), c);
        g.tri(p(x0, z0), p(x0 + s, z1(z0, s)), p(x0 + s, z0), c.clone().multiplyScalar(1.03));
      }
    }
  }
}

const z1 = (z0: number, s: number): number => z0 + s;

function details(g: GeoBuilder, world: World): void {
  for (const b of world.boxes) {
    if (b.ramp) continue;
    const w = b.x1 - b.x0;
    const d = b.z1 - b.z0;
    const h = b.y1 - b.y0;
    if (b.color === PALETTE.crate || b.color === PALETTE.crateTeal) {
      g.box(b.x0 + 0.12, b.y1, b.z0 + 0.12, b.x1 - 0.12, b.y1 + 0.03, b.z1 - 0.12, b.color, 0.12);
      g.box(b.x0 - 0.02, b.y0 + h * 0.4, b.z0 - 0.02, b.x1 + 0.02, b.y0 + h * 0.55, b.z1 + 0.02, 0x3a3a45, -0.15);
    } else if (b.color === PALETTE.container || b.color === PALETTE.containerRed) {
      const along = w > d ? 'x' : 'z';
      const n = Math.floor((along === 'x' ? w : d) / 0.9);
      for (let i = 1; i < n; i++) {
        const t = (i / n) * (along === 'x' ? w : d);
        if (along === 'x') g.box(b.x0 + t - 0.05, b.y0, b.z0 - 0.04, b.x0 + t + 0.05, b.y1, b.z1 + 0.04, b.color, -0.18);
        else g.box(b.x0 - 0.04, b.y0, b.z0 + t - 0.05, b.x1 + 0.04, b.y1, b.z0 + t + 0.05, b.color, -0.18);
      }
    } else if (b.color === PALETTE.pillar && h >= 4) {
      g.box(b.x0 - 0.12, b.y0, b.z0 - 0.12, b.x1 + 0.12, b.y0 + 0.35, b.z1 + 0.12, 0x504a60, 0);
      g.box(b.x0 - 0.12, b.y1 - 0.3, b.z0 - 0.12, b.x1 + 0.12, b.y1 + 0.02, b.z1 + 0.12, 0xe8c34d, 0);
    } else if (b.color === PALETTE.concrete) {
      g.box(b.x0 - 0.03, b.y1 - 0.12, b.z0 - 0.03, b.x1 + 0.03, b.y1, b.z1 + 0.03, 0xd5cfc0, 0.05);
    }
  }
  for (const b of world.boxes) {
    if (b.y1 !== 7) continue;
    const alongX = b.x1 - b.x0 > b.z1 - b.z0;
    const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
    const zIn = alongX ? ((b.z0 + b.z1) / 2 > 0 ? b.z0 : b.z1) : 0;
    const xIn = alongX ? 0 : ((b.x0 + b.x1) / 2 > 0 ? b.x0 : b.x1);
    const side = alongX ? Math.sign(-(b.z0 + b.z1)) : Math.sign(-(b.x0 + b.x1));
    const lo = alongX ? b.x0 + 1.5 : b.z0 + 1.5;
    const span = len - 3;
    const strip = (y0: number, y1: number, hex: number, shade: number): void => {
      if (alongX) g.box(lo, y0, Math.min(zIn, zIn + side * 0.08), lo + span, y1, Math.max(zIn, zIn + side * 0.08), hex, shade);
      else g.box(Math.min(xIn, xIn + side * 0.08), y0, lo, Math.max(xIn, xIn + side * 0.08), y1, lo + span, hex, shade);
    };
    strip(0, 1.1, 0x59638a, 0);
    strip(3.3, 3.75, 0xe8c34d, 0);
    strip(6.55, 7, 0xb6bcdc, 0.05);
    for (let t = 4; t < span; t += 8) {
      const o = lo + t;
      if (alongX) g.box(o - 0.08, 1.1, Math.min(zIn, zIn + side * 0.12), o + 0.08, 6.55, Math.max(zIn, zIn + side * 0.12), 0x6f78a0, -0.1);
      else g.box(Math.min(xIn, xIn + side * 0.12), 1.1, o - 0.08, Math.max(xIn, xIn + side * 0.12), 6.55, o + 0.08, 0x6f78a0, -0.1);
    }
  }
  for (const s of world.spawns) {
    const c = new Color(0x3fae9d);
    const r = 1.1;
    const pts: number[][] = [];
    for (let i = 0; i < 6; i++) pts.push([s.x + Math.cos((i * Math.PI) / 3) * r, s.y + 0.02, s.z + Math.sin((i * Math.PI) / 3) * r]);
    for (let i = 0; i < 6; i++) g.tri([s.x, s.y + 0.02, s.z], pts[(i + 1) % 6], pts[i], c.clone().multiplyScalar(i & 1 ? 1 : 0.9));
  }
}

export function buildMapGeometry(world: World): BufferGeometry {
  const rnd = mulberry32(42);
  const g = new GeoBuilder();
  if (!world.terrain) floor(g, world.half, rnd);
  for (const b of world.boxes) {
    if (!b.ramp && !b.hidden) g.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.color, (rnd() - 0.5) * 0.08);
  }
  for (const r of world.ramps) {
    g.inside = [(r.x0 + r.x1) / 2, r.yLo + (r.yHi - r.yLo) * 0.3, (r.z0 + r.z1) / 2];
    wedge(g, r, r.color);
    g.inside = null;
  }
  if (!world.terrain) details(g, world);
  return g.build();
}

export interface BackdropLook { ground: number; level: number; zenith: number; horizon: number; segments: number; far: number }

export function buildBackdrop(look: BackdropLook): { sky: BufferGeometry; land: BufferGeometry; clouds: BufferGeometry } {
  const rnd = mulberry32(7);
  const land = new GeoBuilder();
  const ground = new Color(look.ground);
  const R = 900;
  land.quad([-R, look.level, -R], [-R, look.level, R], [R, look.level, R], [R, look.level, -R], ground);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + rnd() * 0.2;
    const dist = (150 + rnd() * 90) * look.far;
    const h = (28 + rnd() * 50) * look.far;
    const r = 30 + rnd() * 30;
    const cx = Math.cos(a) * dist;
    const cz = Math.sin(a) * dist;
    const sides = 5;
    const col = new Color().setHSL(0.58 + rnd() * 0.06, 0.25, 0.42 + rnd() * 0.12);
    const ring: number[][] = [];
    for (let k = 0; k < sides; k++) ring.push([cx + Math.cos((k / sides) * Math.PI * 2) * r, 0, cz + Math.sin((k / sides) * Math.PI * 2) * r]);
    for (let k = 0; k < sides; k++) {
      const shade = col.clone().multiplyScalar(0.8 + ((k * 37) % 5) * 0.08);
      land.tri(ring[k], ring[(k + 1) % sides], [cx, h, cz], shade);
    }
    const snow = new Color(0xf2f6ff);
    const cap = 0.78;
    for (let k = 0; k < sides; k++) {
      const a0 = ring[k];
      const a1 = ring[(k + 1) % sides];
      const lerp3 = (p: number[]): number[] => [cx + (p[0] - cx) * (1 - cap) * 1.04, h * cap, cz + (p[2] - cz) * (1 - cap) * 1.04];
      land.tri(lerp3(a0), lerp3(a1), [cx, h + 0.4, cz], snow.clone().multiplyScalar(0.9 + (k & 1) * 0.1));
    }
  }
  const sky = new GeoBuilder();
  const zen = new Color(look.zenith);
  const hor = new Color(look.horizon);
  const rings = Math.round(look.segments * 0.45);
  const seg = look.segments;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < seg; s++) {
      const el0 = (r / rings) * (Math.PI / 2);
      const el1 = ((r + 1) / rings) * (Math.PI / 2);
      const az0 = (s / seg) * Math.PI * 2;
      const az1 = ((s + 1) / seg) * Math.PI * 2;
      const P = (el: number, az: number): number[] => [Math.cos(az) * Math.cos(el) * 700, Math.sin(el) * 700 - 20, Math.sin(az) * Math.cos(el) * 700];
      const col = (el: number): Color => hor.clone().lerp(zen, Math.pow(el / (Math.PI / 2), 0.7));
      sky.quadBlend(P(el0, az0), P(el0, az1), P(el1, az1), P(el1, az0), col(el0), col(el0), col(el1), col(el1));
    }
  }
  const clouds = new GeoBuilder();
  for (let i = 0; i < 12; i++) {
    const cx = (rnd() - 0.5) * 700;
    const cz = (rnd() - 0.5) * 700;
    const cy = 90 + rnd() * 60;
    for (let k = 0; k < 4; k++) {
      const w = 22 + rnd() * 26;
      const ox = cx + (k - 1.5) * w * 0.7;
      clouds.box(ox - w / 2, cy, cz - w * 0.3, ox + w / 2, cy + 4 + rnd() * 3, cz + w * 0.3, 0xffffff, rnd() * 0.05 - 0.05);
    }
  }
  return { sky: sky.build(), land: land.build(), clouds: clouds.build() };
}
