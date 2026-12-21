import { KIND, BOULDERS } from '../survival/town.ts';
import { TOWER } from '../survival/layout.ts';
import { IRON, SNOW, STEEL, shell, type Parts, type Slab, type Style } from './night/kit.ts';
import { glowAt } from './night/props.ts';
import { courses, deck } from './night/surface.ts';

const FRAME = 0x45372b;
const RIB = 0x2a2f35;

const mid = (b: Slab): [number, number] => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
const cap = (p: Parts, b: Slab, up = 0): void => void p.dull.block(b.x0 + 0.04, b.y1 + up, b.z0 + 0.04, b.x1 - 0.04, b.y1 + up + 0.05, b.z1 - 0.04, SNOW, 0.03);

// A shipping container: ribbed sides, corner castings, and a pair of doors with locking bars on one end.
function container(p: Parts, b: Slab): void {
  p.metal.block(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.color, 0.04);
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  for (let i = 1; i < len / 0.5; i++) {
    const c = (alongX ? b.x0 : b.z0) + i * 0.5;
    if (alongX) {
      shell(p.metal, [c - 0.04, b.y0 + 0.1, b.z0 - 0.025, c + 0.04, b.y1 - 0.1, b.z0], RIB, ['z1']);
      shell(p.metal, [c - 0.04, b.y0 + 0.1, b.z1, c + 0.04, b.y1 - 0.1, b.z1 + 0.025], RIB, ['z0']);
    } else {
      shell(p.metal, [b.x0 - 0.025, b.y0 + 0.1, c - 0.04, b.x0, b.y1 - 0.1, c + 0.04], RIB, ['x1']);
      shell(p.metal, [b.x1, b.y0 + 0.1, c - 0.04, b.x1 + 0.025, b.y1 - 0.1, c + 0.04], RIB, ['x0']);
    }
  }
  p.metal.block(b.x0 - 0.03, b.y0, b.z0 - 0.03, b.x1 + 0.03, b.y0 + 0.1, b.z1 + 0.03, IRON, 0.02);
  const door = alongX ? b.x1 : b.z1;
  const across = alongX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
  const wide = (alongX ? b.z1 - b.z0 : b.x1 - b.x0) / 2;
  for (const k of [-0.5, -0.15, 0.15, 0.5]) {
    const u = across + k * wide;
    if (alongX) p.metal.block(door - 0.005, b.y0 + 0.15, u - 0.025, door + 0.04, b.y1 - 0.15, u + 0.025, STEEL, 0.008);
    else p.metal.block(u - 0.025, b.y0 + 0.15, door - 0.005, u + 0.025, b.y1 - 0.15, door + 0.04, STEEL, 0.008);
  }
  cap(p, b);
}

// An ice block taller than a person, with a pale facet down each face.
function ice(p: Parts, b: Slab): void {
  p.dull.block(b.x0, 0, b.z0, b.x1, b.y1, b.z1, b.color, 0.1);
  shell(p.dull, [b.x0 + 0.1, 0.1, b.z0 - 0.02, b.x0 + 0.5, b.y1 - 0.3, b.z0], 0xdff3fb, ['z1']);
  shell(p.dull, [b.x1 - 0.5, 0.4, b.z1, b.x1 - 0.1, b.y1 - 0.1, b.z1 + 0.02], 0xdff3fb, ['z0']);
  cap(p, b);
}

function crypt(p: Parts, b: Slab, rnd: () => number, style: Style): void {
  courses(p, b, b.color, rnd, 0.4, style, 0.02);
  p.dull.block(b.x0 - 0.15, b.y1, b.z0 - 0.15, b.x1 + 0.15, b.y1 + 0.08, b.z1 + 0.15, 0x555a62, 0.03);
  cap(p, b, 0.08);
  const [cx] = mid(b);
  p.metal.block(cx - 0.45, 0, b.z1 - 0.02, cx + 0.45, 1.9, b.z1 + 0.04, 0x15181b, 0.03);
  p.metal.block(cx - 0.52, 1.9, b.z1 - 0.02, cx + 0.52, 2.02, b.z1 + 0.06, 0x555a62, 0.02);
}

function grave(p: Parts, b: Slab): void {
  const [cx, cz] = mid(b);
  p.dull.block(b.x0, 0, b.z0, b.x1, b.y1, b.z1, b.color, 0.06);
  p.dull.block(cx - 0.05, b.y1, cz - 0.04, cx + 0.05, b.y1 + 0.4, cz + 0.04, b.color, 0.01);
  p.dull.block(cx - 0.16, b.y1 + 0.2, cz - 0.04, cx + 0.16, b.y1 + 0.28, cz + 0.04, b.color, 0.01);
  cap(p, b);
}

// A pew: a seat on two ends, with a back rail.
function pew(p: Parts, b: Slab): void {
  p.dull.block(b.x0, 0.2, b.z0, b.x1, b.y1, b.z1, b.color, 0.02);
  for (const x of [b.x0 + 0.05, b.x1 - 0.12]) p.dull.block(x, 0, b.z0, x + 0.07, 0.2, b.z1, FRAME, 0.01);
}

function tank(p: Parts, b: Slab): void {
  const [cx, cz] = mid(b);
  p.metal.bar([cx, 0, cz], [cx, b.y1, cz], 0.72, 0.72, 12, b.color);
  for (const y of [0.4, 1.6, 2.8]) p.metal.bar([cx, y, cz], [cx, y + 0.08, cz], 0.76, 0.76, 12, IRON, false);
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
function bluff(p: Parts, b: Slab, rnd: () => number, style: Style): void {
  for (let i = 0; i < 3; i++) {
    const inset = i * 0.18;
    const y1 = b.y1 * ((i + 1) / 3);
    p.dull.block(b.x0 + inset, (b.y1 * i) / 3, b.z0 + inset, b.x1 - inset, y1, b.z1 - inset, b.color, 0.2, style.jitter(rnd) * 1.6);
  }
  p.dull.block(b.x0 + 0.3, b.y1, b.z0 + 0.3, b.x1 - 0.3, b.y1 + 0.05, b.z1 - 0.3, SNOW, 0.04);
}

function pier(p: Parts, b: Slab): void {
  deck(p, b, 0x6a5a46, 0x3e362e);
  for (const x of [b.x0 + 0.2, b.x1 - 0.2]) for (const z of [b.z0 + 0.2, b.z1 - 0.2]) p.dull.bar([x, 0, z], [x, b.y1 + 0.9, z], 0.12, 0.1, 6, FRAME);
}

function generator(p: Parts, b: Slab): void {
  p.metal.block(b.x0, 0.2, b.z0, b.x1, b.y1, b.z1, b.color, 0.05);
  p.metal.block(b.x0 - 0.05, 0, b.z0 - 0.05, b.x1 + 0.05, 0.22, b.z1 + 0.05, IRON, 0.04);
  p.metal.block(b.x0 + 0.2, b.y1, b.z0 + 0.2, b.x1 - 0.2, b.y1 + 0.25, b.z1 - 0.2, IRON, 0.04);
  p.metal.bar([b.x1 - 0.3, b.y1 + 0.25, b.z0 + 0.3], [b.x1 - 0.3, 4.3, b.z0 + 0.3], 0.07, 0.07, 8, IRON);
  for (let i = 0; i < 3; i++) p.glow.box(b.x0 - 0.012, 0.9, b.z0 + 0.25 + i * 0.3, b.x0 + 0.01, 1.0, b.z0 + 0.4 + i * 0.3, i === 1 ? 0xff5a3a : 0x6bff9a, glowAt(i === 1 ? 0xff5a3a : 0x6bff9a, 1));
}

// The tower: whitewashed courses at the foot and a red band, then the tapering shaft, the gallery and the lantern room on top.
function tower(p: Parts, b: Slab, rnd: () => number, style: Style): void {
  courses(p, b, b.color, rnd, 0.4, style, 0.02);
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
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.metal.bar([x + sx * 1.8, top + 0.12, z + sz * 1.8], [x + sx * 1.8, top + 1.1, z + sz * 1.8], 0.04, 0.04, 5, STEEL);
  p.glow.box(x - 0.9, top + 0.12, z - 0.9, x + 0.9, top + 1.8, z + 0.9, 0xffe7a8, glowAt(0xffe7a8, 0.75));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.metal.bar([x + sx * 0.9, top + 0.12, z + sz * 0.9], [x + sx * 0.9, top + 1.8, z + sz * 0.9], 0.045, 0.045, 4, 0x2a3138, false);
  p.metal.bar([x, top + 1.8, z], [x, top + 3.0, z], 1.15, 0.05, 10, 0x2a3138);
}

export function dress(p: Parts, b: Slab & { hidden?: boolean }, rnd: () => number, style: Style): void {
  const c = b.color;
  if (c === KIND.boxA || c === KIND.boxB) container(p, b);
  else if (c === KIND.pillar) ice(p, b);
  else if (c === KIND.crypt) crypt(p, b, rnd, style);
  else if (c === KIND.grave) grave(p, b);
  else if (c === KIND.pew) pew(p, b);
  else if (c === KIND.tank) tank(p, b);
  else if (c === KIND.hull) hull(p, b);
  else if (c === KIND.bluff) bluff(p, b, rnd, style);
  else if (c === KIND.pier) pier(p, b);
  else if (c === KIND.gen) generator(p, b);
  else if (c === KIND.tower || c === KIND.band) tower(p, b, rnd, style);
}

export function townExtras(p: Parts, rnd: () => number): void {
  shaft(p);
  for (const [x, z, s] of BOULDERS) {
    const w = s / 2;
    p.dull.block(x - w, 0, z - w, x + w, 1.0, z + w, 0x6d7584, 0.22, (rnd() - 0.5) * 0.2);
    p.dull.block(x - w * 0.7, 0.7, z - w * 0.6, x + w * 0.6, 1.4, z + w * 0.7, 0x7b8494, 0.18);
    p.dull.block(x - w * 0.6, 1.25, z - w * 0.5, x + w * 0.5, 1.5, z + w * 0.55, SNOW, 0.06);
  }
}
