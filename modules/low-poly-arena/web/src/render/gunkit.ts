// A held gun as a list of parts. A new weapon is a list in weapons/looks.ts, not new mesh code.
import { Group } from 'three';
import { BLACK, GREY, Kit, ORANGE, rail, STEEL, type Gun, type GunMaterials } from './guns.ts';

export type V3 = [number, number, number];

// The box every part sits in: front to back along z (the muzzle is at negative z), top and bottom along y, half width in x.
interface Span { z0: number; z1: number; top: number; bottom: number; w: number; color: number }

export type Part =
  | ({ part: 'receiver'; plate?: [number, number] } & Span)
  | ({ part: 'handguard'; ribs?: number; bands?: number[]; bandColor?: number; vents?: number; ventColor?: number } & Span)
  | ({ part: 'stock'; wood?: boolean } & Span)
  | { part: 'barrel'; z0: number; z1: number; y: number; r: number; color?: number; tip?: { kind: 'hider' | 'brake' | 'suppressor' | 'bore'; len: number; r: number } }
  | { part: 'grip'; top: [number, number]; bottom: [number, number]; guard?: [number, number, number]; bar?: boolean; color?: number }
  | { part: 'rail'; y: number; z0: number; z1: number }
  | { part: 'strip'; z0: number; z1: number; y0: number; y1: number; w: number; color: number; glow?: boolean }
  | { part: 'magazine'; kind: 'box' | 'drum' | 'cell' | 'rounds'; z0: number; z1: number; top: number; bottom: number; hw: number; color: number; trim?: number; glow?: number; x?: number; r?: number; well?: boolean }
  | { part: 'bipod'; z0: number; z1: number; y: number; spread: number; drop: number }
  | { part: 'sight'; kind: 'dot'; z: number; base: number; h: number; w: number; color: number }
  | { part: 'sight'; kind: 'ring'; z: number; base: number; yc: number; r: number; color: number }
  | { part: 'sight'; kind: 'iron'; front: number; rear: number; top: number; color: number }
  | { part: 'sight'; kind: 'scope'; y: number; z0: number; z1: number; r: number; lens: number }
  | { part: 'action'; kind: 'bolt' | 'slide' | 'pump' | 'string'; z0: number; z1: number; y0: number; y1: number; x: number; travel: number; color?: number }
  | { part: 'cylinder'; y: number; z0: number; z1: number; r: number }
  | { part: 'cluster'; z0: number; z1: number; r: number; offset: number; rings: number[] }
  | { part: 'limbs'; z: number; y: number; span: number; sweep: number }
  | { part: 'blade'; hilt: number; steel: number; len: number };

export interface GunLook {
  parts: Part[];
  leftHand: V3;
  rightHand: V3;
  port: V3;
}

interface Built { kit: Kit; mag: Kit | null; action: Kit | null; spin: Kit | null; travel: number; muzzle: number; sight: { y: number; z: number } | null }

export function receiver(k: Kit, p: Extract<Part, { part: 'receiver' }>): void {
  k.body.block(-p.w, p.bottom, p.z0, p.w, p.top, p.z1, p.color, 0.008);
  if (p.plate) k.metal.block(-p.w - 0.0015, p.top - 0.034, p.plate[0], p.w + 0.0015, p.top - 0.014, p.plate[1], BLACK, 0.003);
}

export function handguard(k: Kit, p: Extract<Part, { part: 'handguard' }>): void {
  k.body.block(-p.w, p.bottom, p.z0, p.w, p.top, p.z1, p.color, 0.011);
  const mid = (p.top + p.bottom) / 2;
  for (let i = 0; i < (p.ribs ?? 0); i++) k.dull.block(-p.w - 0.0015, mid - 0.01, p.z0 + 0.025 + i * 0.048, p.w + 0.0015, mid + 0.006, p.z0 + 0.053 + i * 0.048, BLACK, 0.004);
  for (const z of p.bands ?? []) k.accent.block(-p.w - 0.0015, p.bottom - 0.002, z, p.w + 0.0015, p.top - 0.004, z + 0.014, p.bandColor ?? ORANGE, 0.003);
  for (let i = 0; i < (p.vents ?? 0); i++) k.glow.box(-p.w - 0.0012, mid - 0.02, p.z0 + 0.025 + i * 0.045, p.w + 0.0012, mid, p.z0 + 0.045 + i * 0.045, p.ventColor ?? 0xff7a2a, 1.5);
}

export function stock(k: Kit, p: Extract<Part, { part: 'stock' }>): void {
  k.body.block(-p.w, p.bottom, p.z0, p.w, p.top, p.z1, p.color, 0.012);
  k.dull.block(-p.w - 0.002, p.bottom - 0.006, p.z1 - 0.022, p.w + 0.002, p.top + 0.004, p.z1 + 0.002, BLACK, 0.006);
}

export function barrel(k: Kit, p: Extract<Part, { part: 'barrel' }>): void {
  k.metal.bar([0, p.y, p.z0], [0, p.y, p.z1], p.r, p.r, 10, p.color ?? STEEL);
  if (!p.tip) return;
  const t = p.tip;
  const end = p.z1 - t.len;
  if (t.kind === 'brake') k.metal.block(-t.r - 0.002, p.y - t.r, end, t.r + 0.002, p.y + t.r, p.z1 + 0.01, BLACK, 0.004);
  else k.metal.bar([0, p.y, p.z1 + 0.01], [0, p.y, end], t.r, t.r, 10, BLACK);
  if (t.kind === 'hider') for (const f of [0.2, 0.5, 0.8]) k.metal.box(-t.r - 0.002, p.y - 0.008, p.z1 - t.len * f - 0.004, t.r + 0.002, p.y + 0.008, p.z1 - t.len * f + 0.004, STEEL);
}

export function grip(k: Kit, p: Extract<Part, { part: 'grip' }>): void {
  if (p.bar !== false) (p.color === undefined ? k.dull : k.body).bar([0, p.top[0], p.top[1]], [0, p.bottom[0], p.bottom[1]], 0.023, 0.019, 7, p.color ?? BLACK);
  if (p.guard) k.metal.bar([0, p.guard[0], p.guard[1]], [0, p.guard[0], p.guard[2]], 0.0035, 0.0035, 5, BLACK);
}

function sightOf(k: Kit, p: Extract<Part, { part: 'sight' }>): { y: number; z: number } {
  if (p.kind === 'dot') {
    const wy = p.base + 0.01;
    k.metal.block(-p.w, p.base, p.z - 0.03, p.w, p.base + 0.012, p.z + 0.03, BLACK, 0.003);
    for (const x of [-p.w - 0.0025, p.w - 0.0005]) k.metal.block(x, wy, p.z - 0.0125, x + 0.003, wy + p.h, p.z + 0.0125, BLACK, 0.001);
    k.metal.block(-p.w - 0.0025, wy + p.h - 0.0035, p.z - 0.0125, p.w + 0.0025, wy + p.h, p.z + 0.0125, BLACK, 0.001);
    const y = wy + p.h / 2;
    k.glow.block(-0.0009, y - 0.0009, p.z - 0.0001, 0.0009, y + 0.0009, p.z + 0.0001, p.color, 0.0001, 5);
    return { y, z: p.z };
  }
  if (p.kind === 'ring') {
    k.metal.block(-0.012, p.base, p.z - 0.025, 0.012, p.base + 0.014, p.z + 0.025, BLACK, 0.003);
    const n = 18;
    for (let i = 0; i < n; i++) {
      const [a, b] = [i, i + 1].map((q) => (q / n) * Math.PI * 2 - Math.PI / 2);
      k.metal.bar([Math.cos(a) * p.r, p.yc + Math.sin(a) * p.r, p.z], [Math.cos(b) * p.r, p.yc + Math.sin(b) * p.r, p.z], 0.0022, 0.0022, 5, BLACK);
    }
    k.glow.box(-0.0008, p.yc - 0.0008, p.z - 0.0005, 0.0008, p.yc + 0.0008, p.z + 0.0005, p.color, 1.3);
    return { y: p.yc, z: p.z };
  }
  if (p.kind === 'iron') {
    k.metal.block(-0.0035, p.top - 0.009, p.front - 0.01, 0.0035, p.top, p.front + 0.01, BLACK, 0.001);
    for (const x of [-0.009, 0.0055]) k.metal.block(x, p.top - 0.009, p.rear, x + 0.0035, p.top + 0.004, p.rear + 0.024, BLACK, 0.001);
    k.glow.box(-0.0009, p.top - 0.003, p.rear + 0.003, 0.0009, p.top - 0.0005, p.rear + 0.006, p.color, 1.4);
    return { y: p.top + 0.0015, z: p.front };
  }
  const zm = (p.z0 + p.z1) / 2;
  k.metal.bar([0, p.y, p.z0], [0, p.y, p.z1], p.r, p.r, 14, BLACK, false);
  k.metal.bar([0, p.y, p.z0 + 0.002], [0, p.y, p.z0 - 0.1], p.r, p.r * 1.85, 14, BLACK, false);
  k.metal.bar([0, p.y, p.z0 - 0.1], [0, p.y, p.z0 - 0.135], p.r * 1.85, p.r * 1.85, 14, BLACK, false);
  k.metal.bar([0, p.y, p.z1], [0, p.y, p.z1 + 0.06], p.r * 1.06, p.r * 1.45, 14, BLACK, false);
  k.metal.bar([0, p.y + p.r, zm], [0, p.y + p.r + 0.024, zm], 0.011, 0.011, 10, BLACK);
  k.metal.bar([p.r, p.y, zm], [p.r + 0.022, p.y, zm], 0.0105, 0.0105, 10, BLACK);
  for (const z of [zm - 0.08, zm + 0.08]) k.metal.block(-0.018, p.y - p.r - 0.044, z, 0.018, p.y - p.r - 0.012, z + 0.022, GREY, 0.003);
  // Glass closes both ends, set just inside the rim: an open tube shows the ground through its missing inside.
  k.glow.bar([0, p.y, p.z0 - 0.131], [0, p.y, p.z0 - 0.133], p.r * 1.84, p.r * 1.84, 14, p.lens);
  k.glow.bar([0, p.y, p.z1 + 0.056], [0, p.y, p.z1 + 0.058], p.r * 1.42, p.r * 1.42, 14, 0x16202b);
  return { y: p.y, z: zm };
}

function actionOf(p: Extract<Part, { part: 'action' }>): Kit {
  const a = new Kit();
  const c = p.color ?? STEEL;
  if (p.kind === 'bolt') a.metal.block(p.x, p.y0, p.z0, p.x + 0.02, p.y1, p.z1, c, 0.003);
  if (p.kind === 'slide') a.metal.block(-p.x, p.y0, p.z0, p.x, p.y1, p.z1, c, 0.005);
  if (p.kind === 'string') a.metal.block(-0.006, p.y0, p.z0, 0.006, p.y1, p.z1, 0xd9d4c4, 0.002);
  if (p.kind === 'pump') {
    a.body.block(-p.x, p.y0, p.z0, p.x, p.y1, p.z1, p.color ?? 0x7a4a28, 0.012);
    for (let i = 0; i < 5; i++) a.dull.block(-p.x - 0.0015, p.y0 + 0.004, p.z0 + 0.013 + i * 0.03, p.x + 0.0015, p.y1 - 0.002, p.z0 + 0.023 + i * 0.03, 0x54311a, 0.003);
  }
  return a;
}

function magazineOf(p: Extract<Part, { part: 'magazine' }>): Kit {
  const m = new Kit();
  if (p.kind === 'box' || p.kind === 'cell') {
    m.dull.block(-p.hw, p.bottom, p.z0, p.hw, p.top, p.z1, p.color, 0.004);
    if (p.kind === 'box' && p.trim !== undefined) m.accent.block(-p.hw - 0.002, p.bottom - 0.01, p.z0 - 0.004, p.hw + 0.002, p.bottom + 0.004, p.z1 + 0.004, p.trim, 0.004);
    if (p.kind === 'cell' && p.glow !== undefined) m.glow.box(-p.hw - 0.0008, p.bottom + 0.02, p.z0 + 0.018, p.hw + 0.0008, p.top - 0.025, p.z1 - 0.018, p.glow, 1.5);
  }
  if (p.kind === 'drum') {
    const y = (p.top + p.bottom) / 2;
    const z = (p.z0 + p.z1) / 2;
    const x = p.x ?? 0;
    const r = p.r ?? 0.062;
    m.dull.bar([x - p.hw, y, z], [x + p.hw, y, z], r, r, 14, p.color);
    if (p.trim !== undefined) for (const s of [-1, 1]) m.accent.bar([x + s * p.hw, y, z], [x + s * (p.hw + 0.006), y, z], r * 0.7, r * 0.7, 12, p.trim);
  }
  if (p.kind === 'rounds') {
    m.accent.bar([0, p.top, p.z0], [0, p.top, p.z0 - 0.013], p.r ?? 0.027, p.r ?? 0.027, 8, p.trim ?? 0xd2a13a);
  }
  return m;
}

function build(look: GunLook): Built {
  const out: Built = { kit: new Kit(), mag: null, action: null, spin: null, travel: 0, muzzle: 0, sight: null };
  const k = out.kit;
  for (const p of look.parts) {
    switch (p.part) {
      case 'receiver': receiver(k, p); break;
      case 'handguard': handguard(k, p); break;
      case 'stock': stock(k, p); break;
      case 'barrel': barrel(k, p); out.muzzle = Math.min(out.muzzle, p.z1 - (p.tip?.len ?? 0)); break;
      case 'grip': grip(k, p); break;
      case 'rail': rail(k.metal, p.y, p.z0, p.z1); break;
      case 'strip': if (p.glow) k.glow.box(-p.w, p.y0, p.z0, p.w, p.y1, p.z1, p.color, 1.5); else k.accent.block(-p.w, p.y0, p.z0, p.w, p.y1, p.z1, p.color, 0.003); break;
      case 'magazine': out.mag = magazineOf(p); if (p.well) k.body.block(-0.022, p.top - 0.003, p.z0 - 0.012, 0.022, p.top + 0.02, p.z1 + 0.012, GREY, 0.004); break;
      case 'bipod': for (const s of [-1, 1]) k.metal.bar([s * 0.014, p.y, p.z0], [s * (0.014 + p.spread), p.y - p.drop, p.z1], 0.004, 0.004, 5, BLACK); break;
      case 'sight': out.sight = sightOf(k, p); break;
      case 'action': out.action = actionOf(p); out.travel = p.travel; break;
      case 'cylinder': cylinder(k, p); break;
      case 'cluster': out.spin = cluster(p); out.muzzle = Math.min(out.muzzle, p.z1 - 0.04); break;
      case 'limbs': limbs(k, p); break;
      case 'blade': blade(k, p); out.muzzle = -0.42; break;
    }
  }
  return out;
}

function cylinder(k: Kit, p: Extract<Part, { part: 'cylinder' }>): void {
  k.metal.bar([0, p.y, p.z0], [0, p.y, p.z1], p.r, p.r, 8, 0x4f565e);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.dull.bar([Math.cos(a) * p.r * 0.88, p.y + Math.sin(a) * p.r * 0.88, p.z0 + 0.007], [Math.cos(a) * p.r * 0.88, p.y + Math.sin(a) * p.r * 0.88, p.z1], 0.0055, 0.0055, 5, BLACK);
  }
}

function cluster(p: Extract<Part, { part: 'cluster' }>): Kit {
  const spin = new Kit();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const [x, y] = [Math.cos(a) * p.offset, Math.sin(a) * p.offset];
    spin.metal.bar([x, y, p.z0], [x, y, p.z1], p.r, p.r, 8, 0x4a5058);
    spin.metal.bar([x, y, p.z1 + 0.02], [x, y, p.z1 + 0.04], p.r * 1.4, p.r * 1.4, 8, BLACK);
  }
  for (const z of p.rings) spin.metal.bar([0, 0, z], [0, 0, z + 0.025], 0.037, 0.037, 12, GREY);
  return spin;
}

function limbs(k: Kit, p: Extract<Part, { part: 'limbs' }>): void {
  k.metal.bar([-p.span, p.y, p.z], [p.span, p.y, p.z], 0.01, 0.01, 8, 0x4a5058);
  for (const s of [-1, 1]) {
    k.body.bar([s * p.span, p.y, p.z], [s * (p.span + 0.07), p.y, p.z + p.sweep], 0.009, 0.006, 8, 0x7b6a52);
    k.metal.bar([s * (p.span + 0.07), p.y, p.z + p.sweep], [0, p.y + 0.008, p.z + p.sweep * 0.86], 0.0016, 0.0016, 4, 0xd9d4c4, false);
  }
  k.metal.block(-0.03, p.y - 0.024, p.z - 0.02, 0.03, p.y + 0.022, p.z + 0.04, BLACK, 0.004);
}

function blade(k: Kit, p: Extract<Part, { part: 'blade' }>): void {
  k.body.bar([0, 0, 0], [0, 0, 0.13], 0.017, 0.015, 8, p.hilt);
  for (let i = 0; i < 4; i++) k.dull.bar([0, 0, 0.02 + i * 0.03], [0, 0, 0.03 + i * 0.03], 0.0185, 0.0185, 8, 0x1f1a16);
  k.accent.block(-0.034, -0.012, -0.03, 0.034, 0.012, 0, 0x9a6b2e, 0.003);
  k.accent.bar([0, 0, 0.13], [0, 0, 0.15], 0.021, 0.021, 8, 0x9a6b2e);
  k.metal.block(-0.0055, -0.022, -p.len + 0.09, 0.0055, 0.024, -0.03, p.steel, 0.002);
  k.metal.block(-0.0045, -0.014, -p.len + 0.03, 0.0045, 0.02, -p.len + 0.09, p.steel, 0.003);
  k.metal.block(-0.0025, 0.002, -p.len, 0.0025, 0.018, -p.len + 0.03, 0xe8eef4, 0.001);
  k.glow.box(-0.0015, 0.024, -p.len + 0.1, 0.0015, 0.027, -0.05, 0x7fe6ff, 1.0);
}

// Builds the held gun from its look; the sight point comes from the sight part so the aim cannot drift from the model.
export function buildGun(look: GunLook, m: GunMaterials): Gun {
  const b = build(look);
  const group = b.kit.group(m);
  const mag = b.mag ? b.mag.group(m) : null;
  const action = b.action ? b.action.group(m) : null;
  const spin = b.spin ? new Group().add(b.spin.group(m)) : undefined;
  for (const g of [mag, action, spin]) if (g) group.add(g);
  const sight = b.sight ?? { y: 0.05, z: -0.2 };
  return { group, mag, action, travel: b.travel, muzzle: b.muzzle, sight: sight.y, sightZ: sight.z, leftHand: look.leftHand, rightHand: look.rightHand, port: look.port, spin: spin as Group | undefined };
}
