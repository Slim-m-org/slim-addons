import { Color, Vector3, type BufferAttribute, type SkinnedMesh } from 'three';
import type { Palette } from './foekinds.ts';

// A body's baked colours, sorted into what they are, so that a foe's dye can be put on its cloth alone and its wounds and grime on all of it.
const SKIN = new Set(['9f9b72', '8e8662', '909b75', 'aa9b7a', 'b4aa89']);
const BLOOD = new Set(['4d0d00', '380000', '650d0d', '7a160d']);
const DARKEST = 0.02;
// How much of a cloth's own tone is kept when it is dyed, so that its folds and stains still show.
const KEEP = 0.3;
const CELL = 0.07;
export const MUD = 0.5;

const SKIN_T = 0;
const BLOOD_T = 1;
const CLOTH_T = 2;
const DARK_T = 3;

export interface Coloured {
  stuff: Uint8Array;
  base: Uint8Array;
  // Rest position of every vertex in the model's own frame, in metres.
  rest: Float32Array;
}

const lum = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const hash = (a: number, b: number, c: number, d: number): number => {
  let h = 2166136261;
  h = Math.imul(h ^ (a + 4096), 16777619) >>> 0;
  h = Math.imul(h ^ (b + 4096), 16777619) >>> 0;
  h = Math.imul(h ^ (c + 4096), 16777619) >>> 0;
  h = Math.imul(h ^ (d + 4096), 16777619) >>> 0;
  h ^= h >>> 15;
  return (Math.imul(h, 2246822507) >>> 0) / 4294967296;
};

// Reads what a body's colours are made of, once.
export function sortColours(mesh: SkinnedMesh): Coloured {
  const attr = mesh.geometry.getAttribute('color') as BufferAttribute;
  const n = attr.count;
  const stuff = new Uint8Array(n);
  const rest = new Float32Array(n * 3);
  const base = new Uint8Array(n * 4);
  const c = new Color();
  const p = new Vector3();
  for (let i = 0; i < n; i++) {
    c.setRGB(attr.getX(i), attr.getY(i), attr.getZ(i));
    const hex = c.getHexString();
    stuff[i] = SKIN.has(hex) ? SKIN_T : BLOOD.has(hex) ? BLOOD_T : lum(attr.getX(i), attr.getY(i), attr.getZ(i)) < DARKEST ? DARK_T : CLOTH_T;
    base.set([Math.round(attr.getX(i) * 255), Math.round(attr.getY(i) * 255), Math.round(attr.getZ(i) * 255), 255], i * 4);
    mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
    rest.set([p.x, p.y, p.z], i * 3);
  }
  return { stuff, base, rest };
}

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
export const BLOODS = [new Color(0x4e0f0b), new Color(0x3a0b09), new Color(0x651510)];
const tint = new Color();
const dye = new Color();

// How many of a body's vertices a variant wounds, as a share.
export const woundRate = (variant: number): number => 0.06 + 0.02 * (variant % 4);

export const woundAt = (x: number, y: number, z: number, seed: number, variant: number): boolean => hash(Math.round(x / CELL), Math.round(y / CELL), Math.round(z / CELL), seed) < woundRate(variant);

// The bytes of a colour attribute for one foe: skin tinted, cloth dyed towards the variant's colour, seeded wounds, and grime on the lowest of it.
export function colourise(body: Coloured, palette: Palette, variant: number, seed: number): Uint8Array {
  const out = body.base.slice();
  tint.set(palette.skin);
  dye.set(palette.cloth[variant % palette.cloth.length]);
  const dyeLum = Math.max(1e-3, lum(dye.r, dye.g, dye.b));
  for (let i = 0; i < body.stuff.length; i++) {
    const at = i * 4;
    let r = out[at] / 255;
    let g = out[at + 1] / 255;
    let b = out[at + 2] / 255;
    const kind = body.stuff[i];
    if (kind === SKIN_T) {
      r *= tint.r;
      g *= tint.g;
      b *= tint.b;
    } else if (kind === CLOTH_T) {
      const k = (1.25 * lum(r, g, b)) / dyeLum;
      r = mix(dye.r * k, r, KEEP);
      g = mix(dye.g * k, g, KEEP);
      b = mix(dye.b * k, b, KEEP);
    }
    const x = body.rest[i * 3];
    const y = body.rest[i * 3 + 1];
    const z = body.rest[i * 3 + 2];
    if (kind !== DARK_T && kind !== BLOOD_T) {
      if (woundAt(x, y, z, seed, variant)) {
        const w = BLOODS[Math.floor(hash(Math.round(x / CELL), Math.round(y / CELL), Math.round(z / CELL), seed + 7919) * BLOODS.length)];
        r = w.r;
        g = w.g;
        b = w.b;
      }
    }
    const mud = Math.max(0, 1 - y / MUD);
    const dirt = 1 - 0.3 * mud * (0.6 + 0.4 * hash(Math.round(x / 0.05), Math.round(z / 0.05), 0, seed));
    out[at] = Math.round(Math.min(1, r * dirt) * 255);
    out[at + 1] = Math.round(Math.min(1, g * dirt) * 255);
    out[at + 2] = Math.round(Math.min(1, b * dirt) * 255);
  }
  return out;
}
