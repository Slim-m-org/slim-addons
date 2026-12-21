import { kindOf } from './boxkind.ts';
import { creekZ } from './creek.ts';
import { CreekWater } from './creekwater.ts';
import type { Terrain } from './terrain.ts';
import type { Surface } from './surfaces.ts';
import { PALETTE, type Box, type World } from './world.ts';
import { YARD_SURFACE } from './yardsurface.ts';

// What a box is made of and what the ground between boxes is, per map: the registry hands these to the footstep and the dust.
export interface Material { ofBox(b: Box): Surface; ground(w: World, x: number, z: number): Surface }

const METAL_KINDS = new Set(['container', 'rail', 'deck', 'roof', 'ramp']);

export const ARENA_MATERIAL: Material = {
  ofBox(b) {
    const k = kindOf(b);
    if ((k && METAL_KINDS.has(k)) || b.color === PALETTE.crateTeal) return 'metal';
    return k === 'crate' ? 'wood' : 'stone';
  },
  ground: () => 'stone',
};

export const YARD_MATERIAL: Material = { ofBox: (b) => YARD_SURFACE.get(b.color) ?? 'stone', ground: () => 'earth' };

const creeks = new WeakMap<Terrain, CreekWater>();
const creekOf = (t: Terrain): CreekWater => creeks.get(t) ?? creeks.set(t, new CreekWater(t)).get(t)!;

export const FOREST_MATERIAL: Material = {
  ofBox(b) {
    if (!b.hidden) return 'wood';
    // Trunks are tall and logs are round; whatever else is unseen is rock.
    const tall = b.y1 - b.y0;
    return tall > 4 || Math.abs(tall - 1.75) < 0.01 ? 'wood' : 'stone';
  },
  ground(w, x, z) {
    if (w.terrain && creekOf(w.terrain).wet(x, z)) return 'water';
    return Math.abs(z - creekZ(x)) < 4.5 ? 'earth' : 'grass';
  },
};
