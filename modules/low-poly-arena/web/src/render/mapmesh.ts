import { Color, type BufferGeometry } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { PALETTE, groundAt, type Box, type World } from '../world.ts';
import { isSurvivalMap } from '../survival/layout.ts';
import { crateLite, concreteWall, containerShell, gantrySlab, hollowLog } from './arenaparts.ts';
import { HOLLOW_BARK, HOLLOWS } from '../forestcover.ts';
import { GeoBuilder } from './geo.ts';
import { separate } from './separate.ts';
import { buildStationMeshes } from './stationmesh.ts';
import { buildGateMeshes } from './gatemesh.ts';
import { BOMB_MAP } from '../bomb/map.ts';

// Everything built, sorted by how it takes light: dull, metal, or giving off light itself.
export interface MapMeshes { dull: BufferGeometry; metal: BufferGeometry; glow: BufferGeometry }

export interface Parts { dull: GeoBuilder; metal: GeoBuilder; glow: GeoBuilder }

const DARK = 0x2b3038;
const CONCRETE = 0xa7a69f;
const AMBER = 0xffa63d;
const WARN = 0xe0a62a;
const CYAN = 0x4fe6ff;

export function wedge(g: GeoBuilder, r: World['ramps'][number], hex: number): void {
  const base = new Color(hex);
  const { x0, x1, z0, z1, yHi, yLo } = r;
  const p = (x: number, y: number, z: number): number[] => [x, y, z];
  g.inside = [(x0 + x1) / 2, yLo + (yHi - yLo) * 0.3, (z0 + z1) / 2];
  const side = base.clone().multiplyScalar(0.85);
  if (r.axis === 'z') {
    const hz = r.hiAt;
    const lz = r.hiAt === z0 ? z1 : z0;
    g.quad(p(x0, yHi, hz), p(x0, yLo, lz), p(x1, yLo, lz), p(x1, yHi, hz), base);
    for (const x of [x0, x1]) g.tri(p(x, yLo, hz), p(x, yLo, lz), p(x, yHi, hz), side);
    g.quad(p(x0, yLo, hz), p(x0, yHi, hz), p(x1, yHi, hz), p(x1, yLo, hz), side);
  } else {
    const hx = r.hiAt;
    const lx = r.hiAt === x0 ? x1 : x0;
    g.quad(p(hx, yHi, z0), p(hx, yHi, z1), p(lx, yLo, z1), p(lx, yLo, z0), base);
    for (const z of [z0, z1]) g.tri(p(hx, yLo, z), p(hx, yHi, z), p(lx, yLo, z), side);
    g.quad(p(hx, yLo, z0), p(hx, yLo, z1), p(hx, yHi, z1), p(hx, yHi, z0), side);
  }
  g.inside = null;
}

// Treads across a ramp, and a kerb along each side.
function rampTrim(p: Parts, r: World['ramps'][number], rails: number): void {
  const along = r.axis;
  const lo = along === 'z' ? (r.hiAt === r.z0 ? r.z1 : r.z0) : r.hiAt === r.x0 ? r.x1 : r.x0;
  const len = Math.abs(lo - r.hiAt);
  const sign = Math.sign(lo - r.hiAt);
  const [s0, s1] = along === 'z' ? [r.x0, r.x1] : [r.z0, r.z1];
  const n = Math.round(len / 0.62);
  const y = (t: number): number => r.yHi + (r.yLo - r.yHi) * t;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const c = r.hiAt + sign * len * t;
    const h = y(t);
    if (along === 'z') p.metal.box(s0 + 0.15, h - 0.04, c - 0.035, s1 - 0.15, h + 0.018, c + 0.035, rails);
    else p.metal.box(c - 0.035, h - 0.04, s0 + 0.15, c + 0.035, h + 0.018, s1 - 0.15, rails);
  }
  for (const s of [s0 + 0.05, s1 - 0.05]) {
    const a = along === 'z' ? [s, r.yHi - 0.02, r.hiAt] : [r.hiAt, r.yHi - 0.02, s];
    const b = along === 'z' ? [s, r.yLo - 0.02, lo] : [lo, r.yLo - 0.02, s];
    p.metal.bar(a, b, 0.05, 0.05, 6, rails);
  }
}

// Concrete tiles over the whole map, with a drain grate here and there.
export function tiles(p: Parts, half: number, rnd: () => number, tint?: (x: number, z: number) => [number, number, number]): void {
  const n = 16;
  const s = (half * 2) / n;
  const gap = 0.025;
  const base = new Color(0x8f8d86);
  const flat = (x0: number, z0: number, x1: number, z1: number, y: number, c: Color): void => p.dull.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], c);
  flat(-half, -half, half, half, -0.02, new Color(0x3d3c39));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x0 = -half + i * s;
      const z0 = -half + j * s;
      const tile = base.clone().multiplyScalar(0.92 + rnd() * 0.15);
      const t = tint?.(x0 + s / 2, z0 + s / 2);
      if (t) tile.multiply(new Color(t[0], t[1], t[2]));
      flat(x0 + gap, z0 + gap, x0 + s - gap, z0 + s - gap, 0, tile);
      if (rnd() < 0.12) {
        const cx = x0 + s / 2;
        const cz = z0 + s / 2;
        p.metal.block(cx - 0.45, -0.02, cz - 0.45, cx + 0.45, 0.012, cz + 0.45, 0x5d6165, 0.01);
        for (let k = -3; k <= 3; k++) p.metal.box(cx - 0.36, 0.012, cz + k * 0.11 - 0.025, cx + 0.36, 0.016, cz + k * 0.11 + 0.025, DARK);
      }
    }
  }
}

// Paint: a ring road around the deck and a warning border at its foot.
function arenaPaint(p: Parts): void {
  const flat = (x0: number, z0: number, x1: number, z1: number, y: number, c: Color): void => p.dull.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], c);
  const paint = (x0: number, z0: number, x1: number, z1: number, hex: number): void => flat(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), 0.008, new Color(hex).multiplyScalar(0.8));
  for (const k of [-1, 1]) {
    for (const [a, b] of [[-19.6, -2.6], [2.6, 19.6]]) {
      paint(a, k * 19.6, b, k * 19.42, 0xc9c6bb);
      paint(k * 19.6, a, k * 19.42, b, 0xc9c6bb);
    }
    for (let t = -8.6; t < 8.5; t += 0.9) {
      if (Math.abs(t + 0.22) < 2.4) continue;
      paint(t, k * 8.95, t + 0.45, k * 8.55, WARN);
      paint(k * 8.95, t, k * 8.55, t + 0.45, WARN);
    }
    for (let t = 20.6; t < 28; t += 1.6) {
      paint(-0.09, k * t, 0.09, k * (t + 0.8), 0xc9c6bb);
      paint(k * t, -0.09, k * (t + 0.8), 0.09, 0xc9c6bb);
    }
  }
}

function crate(p: Parts, b: Box, teal: boolean): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const w = 0.12;
  if (teal) {
    p.metal.block(x0 + 0.03, y0, z0 + 0.03, x1 - 0.03, y1, z1 - 0.03, 0x2f7f78, 0.05);
    for (const y of [y0 + 0.08, y1 - 0.2]) p.metal.block(x0 - 0.01, y, z0 - 0.01, x1 + 0.01, y + 0.12, z1 + 0.01, DARK, 0.025);
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const my = (y0 + y1) / 2;
    for (const s of [-1, 1]) {
      p.glow.box(cx - 0.22, my - 0.03, s > 0 ? z1 - 0.032 : z0 + 0.02, cx + 0.22, my + 0.03, s > 0 ? z1 - 0.02 : z0 + 0.032, CYAN, 0.8);
      p.glow.box(s > 0 ? x1 - 0.032 : x0 + 0.02, my - 0.03, cz - 0.22, s > 0 ? x1 - 0.02 : x0 + 0.032, my + 0.03, cz + 0.22, CYAN, 0.8);
    }
    return;
  }
  const board = 0xa9713d;
  const frame = 0x83532b;
  const rows = Math.max(3, Math.round((y1 - y0) / 0.24));
  for (let i = 0; i < rows; i++) {
    const a = y0 + ((y1 - y0) * i) / rows;
    const c = y0 + ((y1 - y0) * (i + 1)) / rows;
    p.dull.block(x0 + 0.045, a + 0.008, z0 + 0.045, x1 - 0.045, c - 0.008, z1 - 0.045, board, 0.012, ((i * 7) % 5) * 0.05 - 0.1);
  }
  const deck = Math.round((x1 - x0) / 0.3);
  for (let i = 0; i < deck; i++) {
    const a = x0 + 0.05 + ((x1 - x0 - 0.1) * i) / deck;
    p.dull.block(a + 0.006, y1 - 0.04, z0 + 0.05, a + (x1 - x0 - 0.1) / deck - 0.006, y1 - 0.005, z1 - 0.05, board, 0.01, ((i * 5) % 4) * 0.06 - 0.06);
  }
  for (const x of [x0, x1 - w]) for (const z of [z0, z1 - w]) p.dull.block(x, y0, z, x + w, y1, z + w, frame, 0.015);
  for (const y of [y0, y1 - w]) {
    for (const z of [z0, z1 - w]) p.dull.block(x0 + w, y, z + 0.004, x1 - w, y + w, z + w - 0.004, frame, 0.015, 0.06);
    for (const x of [x0, x1 - w]) p.dull.block(x + 0.004, y, z0 + w, x + w - 0.004, y + w, z1 - w, frame, 0.015, 0.06);
  }
}

function pillar(p: Parts, b: Box): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  p.dull.block(x0, y0, z0, x1, y1, z1, CONCRETE, 0.09, -0.08);
  p.metal.block(x0 - 0.08, y0, z0 - 0.08, x1 + 0.08, y0 + 0.3, z1 + 0.08, DARK, 0.04);
  if (y1 - y0 < 4) return;
  p.metal.block(x0 - 0.08, y1 - 0.24, z0 - 0.08, x1 + 0.08, y1 + 0.02, z1 + 0.08, DARK, 0.04);
  p.glow.box(x0 - 0.03, y1 - 0.5, z0 - 0.03, x1 + 0.03, y1 - 0.42, z1 + 0.03, AMBER, 1.6);
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) p.metal.block(cx - 0.05, y0 + 0.3, cz - 0.05, cx + 0.05, y0 + 1.5, cz + 0.05, WARN, 0.02);
}

function barrier(p: Parts, b: Box): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const alongX = x1 - x0 > z1 - z0;
  const len = alongX ? x1 - x0 : z1 - z0;
  const n = Math.max(1, Math.round(len / 2));
  for (let i = 0; i < n; i++) {
    const a = (len * i) / n + 0.015;
    const c = (len * (i + 1)) / n - 0.015;
    const tone = ((i * 3) % 4) * 0.03 - 0.04;
    if (alongX) {
      p.dull.block(x0 + a, y0, z0 + 0.12, x0 + c, y1, z1 - 0.12, CONCRETE, 0.06, tone);
      p.dull.block(x0 + a, y0, z0, x0 + c, y0 + 0.5, z1, CONCRETE, 0.1, tone);
      p.dull.block(x0 + a + 0.2, y1 - 0.42, z0 + 0.105, x0 + c - 0.2, y1 - 0.3, z1 - 0.105, WARN, 0.01, -0.15);
    } else {
      p.dull.block(x0 + 0.12, y0, z0 + a, x1 - 0.12, y1, z0 + c, CONCRETE, 0.06, tone);
      p.dull.block(x0, y0, z0 + a, x1, y0 + 0.5, z0 + c, CONCRETE, 0.1, tone);
      p.dull.block(x0 + 0.105, y1 - 0.42, z0 + a + 0.2, x1 - 0.105, y1 - 0.3, z0 + c - 0.2, WARN, 0.01, -0.15);
    }
  }
}

function rail(p: Parts, b: Box): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const alongX = x1 - x0 > z1 - z0;
  const len = alongX ? x1 - x0 : z1 - z0;
  const n = Math.max(1, Math.round(len / 1.45));
  const put = (a: number, c: number, ya: number, yb: number, thick: number, hex: number, cut: number): void => {
    const m = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
    if (alongX) p.metal.block(x0 + a, ya, m - thick, x0 + c, yb, m + thick, hex, cut);
    else p.metal.block(m - thick, ya, z0 + a, m + thick, yb, z0 + c, hex, cut);
  };
  // Bars, not a plate: shots and sight pass between them.
  for (const h of [0.34, 0.64]) put(0, len, y0 + (y1 - y0) * h - 0.025, y0 + (y1 - y0) * h + 0.025, 0.03, 0x59636d, 0.01);
  for (let i = 0; i <= n; i++) put(Math.max(0, (len * i) / n - 0.06), Math.min(len, (len * i) / n + 0.06), y0, y1 - 0.02, 0.1, DARK, 0.02);
  put(0, len, y1 - 0.1, y1, 0.13, WARN, 0.03);
  put(0, len, y0, y0 + 0.08, 0.12, DARK, 0.02);
}

function deck(p: Parts, b: Box): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  p.dull.box(x0 + 0.05, y0 + 0.12, z0 + 0.05, x1 - 0.05, y1 - 0.02, z1 - 0.05, 0x6f7479);
  const n = 8;
  const s = (x1 - x0) / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) p.dull.block(x0 + i * s + 0.015, y1 - 0.04, z0 + j * s + 0.015, x0 + (i + 1) * s - 0.015, y1, z0 + (j + 1) * s - 0.015, 0x8d9296, 0.012, (((i * 5 + j * 3) % 4) - 1.5) * 0.03);
  for (const k of [0, 1]) {
    p.metal.block(x0 - 0.04, y0, k ? z1 - 0.12 : z0 - 0.04, x1 + 0.04, y1 - 0.06, k ? z1 + 0.04 : z0 + 0.12, 0x4a525b, 0.04);
    p.metal.block(k ? x1 - 0.12 : x0 - 0.04, y0, z0 - 0.04, k ? x1 + 0.04 : x0 + 0.12, y1 - 0.06, z1 + 0.04, 0x4a525b, 0.04);
    const e = 0.05;
    p.glow.box(x0 + 0.4, y0 + 0.28, k ? z1 + 0.04 : z0 - e, x1 - 0.4, y0 + 0.34, k ? z1 + e : z0 - 0.04, CYAN, 0.9);
    p.glow.box(k ? x1 + 0.04 : x0 - e, y0 + 0.28, z0 + 0.4, k ? x1 + e : x0 - 0.04, y0 + 0.34, z1 - 0.4, CYAN, 0.9);
  }
  for (const t of [-5, -2.5, 0, 2.5, 5]) {
    p.metal.box(t - 0.1, y0 - 0.04, z0 + 0.2, t + 0.1, y0 + 0.14, z1 - 0.2, 0x4a525b);
    if (t === 0) continue;
    p.glow.box(t - 0.05, y0 - 0.09, -5.5, t + 0.05, y0 - 0.05, -2, 0xfff0d2, 2.2);
    p.glow.box(t - 0.05, y0 - 0.09, 2, t + 0.05, y0 - 0.05, 5.5, 0xfff0d2, 2.2);
  }
}

// The outer wall seen from inside: panels between buttresses, a kick plate, a light strip and a capped top.
function perimeter(p: Parts, b: Box, at: number): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const inner = alongX ? (b.z0 + b.z1 > 0 ? b.z0 : b.z1) : b.x0 + b.x1 > 0 ? b.x0 : b.x1;
  const s = -Math.sign(inner);
  const half = Math.abs(inner);
  p.dull.box(b.x0, b.y0, b.z0, b.x1, b.y1 - 0.2, b.z1, 0x8b8d8c);
  const put = (g: GeoBuilder, a: number, c: number, ya: number, yb: number, deep: number, hex: number, cut: number, shade = 0): void => {
    const d0 = Math.min(inner - s * 0.02, inner + s * deep);
    const d1 = Math.max(inner - s * 0.02, inner + s * deep);
    if (alongX) g.block(a, ya, d0, c, yb, d1, hex, cut, shade);
    else g.block(d0, ya, a, d1, yb, c, hex, cut, shade);
  };
  const bays = 8;
  const w = (half * 2) / bays;
  for (let i = 0; i < bays; i++) {
    const a = -half + i * w;
    const tone = (((i + at) * 5) % 4) * 0.025 - 0.04;
    for (const [y0, y1] of [[0.75, 3.2], [3.75, 6.2]]) {
      put(p.dull, a + 0.42, a + w / 2 - 0.05, y0, y1, 0.05, 0x9a9b98, 0.04, tone);
      put(p.dull, a + w / 2 + 0.05, a + w - 0.42, y0, y1, 0.05, 0x9a9b98, 0.04, tone - 0.03);
    }
    put(p.dull, a - 0.32, a + 0.32, 0, 6.8, 0.05, 0x7b7e80, 0.08);
    put(p.glow, a + 0.5, a + w - 0.5, 3.42, 3.52, 0.05, (i + at) % 2 ? AMBER : 0xffe2b0, 0.01, 1.5);
    if ((i + at) % 3 === 1) {
      // A vent with slats.
      put(p.metal, a + 2.6, a + 4.2, 1.3, 2.5, 0.1, 0x50575e, 0.03);
      for (let k = 0; k < 6; k++) put(p.metal, a + 2.72, a + 4.08, 1.42 + k * 0.17, 1.5 + k * 0.17, 0.13, DARK, 0.01);
    }
    if ((i + at) % 4 === 2) {
      // A banner over the upper panels.
      put(p.dull, a + w / 2 - 0.9, a + w / 2 + 0.9, 3.9, 6.35, 0.075, at % 2 ? 0x1f7f78 : 0xb4532a, 0.01);
      put(p.dull, a + w / 2 - 0.9, a + w / 2 + 0.9, 5.15, 5.4, 0.085, 0xe9e4d6, 0.01);
      put(p.metal, a + w / 2 - 1, a + w / 2 + 1, 6.33, 6.42, 0.12, DARK, 0.02);
    }
  }
  put(p.metal, -half, half, 0, 0.5, 0.09, 0x474d54, 0.04);
  put(p.metal, -half, half, 3.28, 3.66, 0.04, 0x3a4047, 0.01);
  const top = 0.28;
  if (alongX) p.metal.block(b.x0 - 0.1, b.y1 - 0.2, b.z0 - 0.1, b.x1 + 0.1, b.y1 + top - 0.2, b.z1 + 0.1, 0x565d65, 0.05);
  else p.metal.block(b.x0 - 0.1, b.y1 - 0.2, b.z0, b.x1 + 0.1, b.y1 + top - 0.201, b.z1, 0x565d65, 0.05);
}

// Floodlight masts behind the corners, out of reach.
function masts(p: Parts, half: number): void {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * (half + 3.2);
      const z = sz * (half + 3.2);
      p.metal.bar([x, 0, z], [x, 15, z], 0.28, 0.16, 8, 0x5d646b);
      p.metal.block(x - 1.5, 14.6, z - 0.18, x + 1.5, 14.9, z + 0.18, DARK, 0.04);
      for (let i = -1; i <= 1; i++) {
        p.metal.block(x + i * 1.05 - 0.42, 14.9, z - 0.28, x + i * 1.05 + 0.42, 15.6, z + 0.28, 0x3a4047, 0.06);
        const face = z - sz * 0.29;
        p.glow.box(x + i * 1.05 - 0.34, 14.98, Math.min(face, face - sz * 0.02), x + i * 1.05 + 0.34, 15.52, Math.max(face, face - sz * 0.02), 0xfff1d6, 3.5);
      }
    }
  }
}

function pads(p: Parts, world: World): void {
  for (const s of world.spawns) {
    const ring = (r: number, w: number, y: number, hex: number, g: GeoBuilder, bright: number): void => {
      const c = new Color(hex).multiplyScalar(bright);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const b = ((i + 1) / 24) * Math.PI * 2;
        const at = (k: number, t: number): number[] => [s.x + Math.cos(t) * k, s.y + y, s.z + Math.sin(t) * k];
        g.inside = [s.x, s.y - 50, s.z];
        g.quad(at(r, a), at(r + w, a), at(r + w, b), at(r, b), c);
        g.inside = null;
      }
    };
    ring(0, 0.95, 0.011, 0x3b4248, p.dull, 1);
    ring(0.95, 0.07, 0.013, 0x35d6c0, p.glow, 0.9);
  }
}

function forestBuildings(p: Parts, world: World, rnd: () => number): void {
  for (const h of HOLLOWS) if (!h.stone) for (const s of [1, -1]) hollowLog(p, h.x * s, h.z * s, h.alongX, groundAt(world, h.x * s, h.z * s));
  for (const b of world.boxes) {
    if (b.ramp || b.hidden || b.color === HOLLOW_BARK) continue;
    const w = b.x1 - b.x0;
    const d = b.z1 - b.z0;
    const h = b.y1 - b.y0;
    const tone = (rnd() - 0.5) * 0.1;
    // Walls read as stacked logs, floors and roofs as boards.
    if (h > 0.55 && (w < 0.4 || d < 0.4) && Math.max(w, d) > 0.5) {
      const n = Math.max(1, Math.round(h / 0.27));
      for (let i = 0; i < n; i++) {
        const y0 = b.y0 + (h * i) / n;
        p.dull.block(b.x0, y0, b.z0, b.x1, y0 + h / n, b.z1, b.color, 0.07, tone + ((i * 7) % 5) * 0.05 - 0.1);
      }
    } else if (h < 0.55 && Math.min(w, d) > 1.2) {
      const n = Math.max(2, Math.round(w / 0.36));
      for (let i = 0; i < n; i++) p.dull.block(b.x0 + (w * i) / n, b.y0, b.z0, b.x0 + (w * (i + 1)) / n - 0.012, b.y1, b.z1, b.color, 0.02, tone + ((i * 5) % 7) * 0.035 - 0.1);
    } else p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.color, 0.03, tone);
  }
}

export function arenaBuildings(p: Parts, world: World, spawnPads = true): void {
  let wall = 0;
  for (const b of world.boxes) {
    if (b.ramp || b.hidden) continue;
    if (b.y1 === 7) perimeter(p, b, wall++);
    else if (b.color === PALETTE.crate) crate(p, b, false);
    else if (b.color === PALETTE.crateTeal) crate(p, b, true);
    else if (b.color === PALETTE.container || b.color === PALETTE.containerRed) containerShell(p, b, b.color);
    else if (b.color === PALETTE.crateLite) crateLite(p, b);
    else if (b.color === PALETTE.gantry) gantrySlab(p, b);
    else if (b.color === PALETTE.bunker || b.color === PALETTE.parapet) concreteWall(p, b, b.color === PALETTE.parapet);
    else if (b.color === PALETTE.pillar) pillar(p, b);
    else if (b.color === PALETTE.concrete) barrier(p, b);
    else if (b.color === PALETTE.rail) rail(p, b);
    else if (b.color === PALETTE.deck) deck(p, b);
    else p.dull.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.color, 0.04);
  }
  masts(p, world.half);
  if (spawnPads) pads(p, world);
}

export function buildMap(world: World): MapMeshes {
  if (world.id === BOMB_MAP) return apart(buildGateMeshes(world));
  return apart(isSurvivalMap(world.id) ? buildStationMeshes(world) : buildOpenMap(world));
}

// Trim drawn flush with a wall flickers against it, so every map goes through this once.
export function apart(m: MapMeshes): MapMeshes {
  separate([m.dull, m.metal, m.glow]);
  return m;
}

function buildOpenMap(world: World): MapMeshes {
  const rnd = mulberry32(42);
  const p: Parts = { dull: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder() };
  if (world.terrain) forestBuildings(p, world, rnd);
  else {
    tiles(p, world.half, rnd);
    arenaPaint(p);
    arenaBuildings(p, world);
  }
  for (const r of world.ramps) {
    wedge(p.dull, r, world.terrain ? r.color : 0x7f858a);
    rampTrim(p, r, world.terrain ? 0x4c3a29 : 0x4a525b);
  }
  return { dull: p.dull.build(), metal: p.metal.build(), glow: p.glow.build() };
}
