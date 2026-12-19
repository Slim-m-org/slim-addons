import { Color } from 'three';
import { KIND } from '../survival/town.ts';
import { BOULDERS } from '../survival/town.ts';
import { TOWER } from '../survival/layout.ts';
import type { Parts, Slab } from './stationmesh.ts';

const SNOW = 0xe8eef8;
const FRAME = 0x45372b;
const IRON = 0x2e3338;

const mid = (b: Slab): [number, number] => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
const cap = (p: Parts, b: Slab, up = 0): void => void p.dull.block(b.x0 + 0.04, b.y1 + up, b.z0 + 0.04, b.x1 - 0.04, b.y1 + up + 0.08, b.z1 - 0.04, SNOW, 0.05);

// A box with a rib every half metre along its long sides: a shipping container.
function container(p: Parts, b: Slab): void {
  p.metal.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.color, 0.04);
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  for (let i = 1; i < len / 0.5; i++) {
    const c = (alongX ? b.x0 : b.z0) + i * 0.5;
    if (alongX) for (const z of [b.z0 - 0.025, b.z1 + 0.025]) p.metal.block(c - 0.04, b.y0 + 0.1, z - 0.025, c + 0.04, b.y1 - 0.1, z + 0.025, 0x2a2f35, 0.01);
    else for (const x of [b.x0 - 0.025, b.x1 + 0.025]) p.metal.block(x - 0.025, b.y0 + 0.1, c - 0.04, x + 0.025, b.y1 - 0.1, c + 0.04, 0x2a2f35, 0.01);
  }
  p.metal.block(b.x0 - 0.03, b.y0, b.z0 - 0.03, b.x1 + 0.03, b.y0 + 0.1, b.z1 + 0.03, IRON, 0.02);
  cap(p, b);
}

// An ice block taller than a person, with a pale facet down each face.
function ice(p: Parts, b: Slab): void {
  p.dull.block(b.x0, 0, b.z0, b.x1, b.y1, b.z1, b.color, 0.1);
  p.dull.block(b.x0 + 0.1, 0.1, b.z0 - 0.02, b.x0 + 0.5, b.y1 - 0.3, b.z0 + 0.02, 0xdff3fb, 0.03);
  p.dull.block(b.x1 - 0.5, 0.4, b.z1 - 0.02, b.x1 - 0.1, b.y1 - 0.1, b.z1 + 0.02, 0xdff3fb, 0.03);
  cap(p, b);
}

function crypt(p: Parts, b: Slab, rnd: () => number): void {
  const n = Math.round(b.y1 / 0.4);
  for (let i = 0; i < n; i++) p.dull.block(b.x0, (b.y1 * i) / n, b.z0, b.x1, (b.y1 * (i + 1)) / n - 0.01, b.z1, b.color, 0.02, (rnd() - 0.5) * 0.05);
  p.dull.block(b.x0 - 0.15, b.y1, b.z0 - 0.15, b.x1 + 0.15, b.y1 + 0.2, b.z1 + 0.15, 0x555a62, 0.04);
  cap(p, b, 0.2);
  const [cx] = mid(b);
  p.metal.block(cx - 0.45, 0, b.z1 - 0.02, cx + 0.45, 1.9, b.z1 + 0.04, 0x15181b, 0.03);
}

function grave(p: Parts, b: Slab): void {
  const [cx, cz] = mid(b);
  p.dull.block(b.x0, 0, b.z0, b.x1, b.y1, b.z1, b.color, 0.06);
  p.dull.block(cx - 0.05, b.y1, cz - 0.04, cx + 0.05, b.y1 + 0.5, cz + 0.04, b.color, 0.01);
  p.dull.block(cx - 0.2, b.y1 + 0.25, cz - 0.04, cx + 0.2, b.y1 + 0.33, cz + 0.04, b.color, 0.01);
  cap(p, b);
}

function pew(p: Parts, b: Slab): void {
  p.dull.block(b.x0, 0.2, b.z0, b.x1, b.y1, b.z1, b.color, 0.02);
  for (const x of [b.x0 + 0.05, b.x1 - 0.12]) p.dull.block(x, 0, b.z0, x + 0.07, 0.2, b.z1, FRAME, 0.01);
}

function tank(p: Parts, b: Slab): void {
  const [cx, cz] = mid(b);
  p.metal.bar([cx, 0, cz], [cx, b.y1, cz], 0.72, 0.72, 12, b.color);
  for (const y of [0.4, 1.6, 2.8]) p.metal.bar([cx, y, cz], [cx, y + 0.08, cz], 0.76, 0.76, 12, IRON);
  p.metal.bar([cx, b.y1, cz], [cx, b.y1 + 0.6, cz], 0.1, 0.1, 6, IRON);
}

// A boat out of the water on trestles: a dark hull with a pale band and a stump of mast.
function hull(p: Parts, b: Slab): void {
  const [cx, cz] = mid(b);
  p.dull.block(b.x0, b.y0 + 0.5, b.z0, b.x1, b.y1, b.z1, b.color, 0.35);
  p.dull.block(b.x0 + 0.1, b.y1 - 0.5, b.z0 - 0.02, b.x1 - 0.1, b.y1 - 0.3, b.z1 + 0.02, 0xd8d2c4, 0.02);
  for (const z of [b.z0 + 0.3, b.z1 - 0.3]) p.dull.block(b.x0 + 0.1, 0, z - 0.1, b.x1 - 0.1, b.y0 + 0.5, z + 0.1, FRAME, 0.02);
  p.dull.bar([cx, b.y1, cz], [cx, b.y1 + 2.2, cz], 0.07, 0.05, 6, 0x6a5742);
  cap(p, b);
}

// Layers of broken rock stepping in towards a snow-capped top.
function bluff(p: Parts, b: Slab, rnd: () => number): void {
  for (let i = 0; i < 3; i++) {
    const inset = i * 0.18;
    const y1 = b.y1 * ((i + 1) / 3);
    p.dull.block(b.x0 + inset, (b.y1 * i) / 3, b.z0 + inset, b.x1 - inset, y1, b.z1 - inset, b.color, 0.2, (rnd() - 0.5) * 0.25);
  }
  p.dull.block(b.x0 + 0.3, b.y1, b.z0 + 0.3, b.x1 - 0.3, b.y1 + 0.05, b.z1 - 0.3, SNOW, 0.06);
}

function pier(p: Parts, b: Slab): void {
  p.dull.block(b.x0, 0, b.z0, b.x1, b.y1 - 0.02, b.z1, 0x3e362e, 0.03);
  const n = Math.round((b.x1 - b.x0) / 0.3);
  for (let i = 0; i < n; i++) {
    const a = b.x0 + ((b.x1 - b.x0) * i) / n;
    p.dull.quad([a, b.y1, b.z0], [a, b.y1, b.z1], [a + (b.x1 - b.x0) / n - 0.02, b.y1, b.z1], [a + (b.x1 - b.x0) / n - 0.02, b.y1, b.z0], new Color(0x6a5a46).multiplyScalar(0.9 + ((i * 7) % 5) * 0.035));
  }
  for (const x of [b.x0 + 0.2, b.x1 - 0.2]) for (const z of [b.z0 + 0.2, b.z1 - 0.2]) p.dull.bar([x, 0, z], [x, b.y1 + 0.9, z], 0.12, 0.1, 6, FRAME);
}

function generator(p: Parts, b: Slab): void {
  p.metal.block(b.x0, 0.2, b.z0, b.x1, b.y1, b.z1, b.color, 0.05);
  p.metal.block(b.x0 - 0.05, 0, b.z0 - 0.05, b.x1 + 0.05, 0.22, b.z1 + 0.05, IRON, 0.04);
  p.metal.block(b.x0 + 0.2, b.y1, b.z0 + 0.2, b.x1 - 0.2, b.y1 + 0.25, b.z1 - 0.2, IRON, 0.04);
  p.metal.bar([b.x1 - 0.3, b.y1 + 0.25, b.z0 + 0.3], [b.x1 - 0.3, 4.3, b.z0 + 0.3], 0.07, 0.07, 8, IRON);
  for (let i = 0; i < 3; i++) p.glow.box(b.x0 - 0.012, 0.9, b.z0 + 0.25 + i * 0.3, b.x0 + 0.01, 1.0, b.z0 + 0.4 + i * 0.3, i === 1 ? 0xff5a3a : 0x6bff9a, 1.6);
}

// The tower: whitewashed courses at the foot, a red band, then the tapering shaft, the gallery and the lantern room on top.
function tower(p: Parts, b: Slab, rnd: () => number): void {
  const n = Math.max(1, Math.round((b.y1 - b.y0) / 0.4));
  for (let i = 0; i < n; i++) p.dull.block(b.x0, b.y0 + ((b.y1 - b.y0) * i) / n, b.z0, b.x1, b.y0 + ((b.y1 - b.y0) * (i + 1)) / n - 0.008, b.z1, b.color, 0.02, (rnd() - 0.5) * 0.16);
}

function shaft(p: Parts): void {
  const { x, z } = TOWER;
  const top = 12.5;
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const y0 = 4.0 + ((top - 4.0) * i) / bands;
    const y1 = 4.0 + ((top - 4.0) * (i + 1)) / bands;
    const r = (k: number): number => 1.95 - 0.7 * ((k - 4.0) / (top - 4.0));
    p.dull.bar([x, y0, z], [x, y1, z], r(y0), r(y1), 14, i % 2 === 1 ? 0xb23a32 : 0xe9e4d6);
  }
  p.metal.bar([x, top, z], [x, top + 0.12, z], 2.1, 2.1, 14, IRON);
  p.metal.block(x - 1.9, top, z - 1.9, x + 1.9, top + 0.12, z + 1.9, IRON, 0.03);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.metal.bar([x + sx * 1.8, top + 0.12, z + sz * 1.8], [x + sx * 1.8, top + 1.1, z + sz * 1.8], 0.04, 0.04, 5, 0x6d7782);
  p.glow.box(x - 0.9, top + 0.12, z - 0.9, x + 0.9, top + 1.8, z + 0.9, 0xffe7a8, 3.2);
  p.metal.bar([x, top + 1.8, z], [x, top + 3.0, z], 1.15, 0.05, 10, 0x2a3138);
}

export function dress(p: Parts, b: Slab & { color: number; hidden?: boolean }, rnd: () => number): void {
  const c = b.color;
  if (c === KIND.boxA || c === KIND.boxB) container(p, b);
  else if (c === KIND.pillar) ice(p, b);
  else if (c === KIND.crypt) crypt(p, b, rnd);
  else if (c === KIND.grave) grave(p, b);
  else if (c === KIND.pew) pew(p, b);
  else if (c === KIND.tank) tank(p, b);
  else if (c === KIND.hull) hull(p, b);
  else if (c === KIND.bluff) bluff(p, b, rnd);
  else if (c === KIND.pier) pier(p, b);
  else if (c === KIND.gen) generator(p, b);
  else if (c === KIND.tower || c === KIND.band) tower(p, b, rnd);
}

export function townExtras(p: Parts, rnd: () => number): void {
  shaft(p);
  for (const [x, z, s] of BOULDERS) {
    const w = s / 2;
    p.dull.block(x - w, 0, z - w, x + w, 1.0, z + w, 0x6d7584, 0.22, (rnd() - 0.5) * 0.2);
    p.dull.block(x - w * 0.7, 0.7, z - w * 0.6, x + w * 0.6, 1.4, z + w * 0.7, 0x7b8494, 0.18);
    p.dull.block(x - w * 0.6, 1.25, z - w * 0.5, x + w * 0.5, 1.5, z + w * 0.55, SNOW, 0.08);
  }
}
