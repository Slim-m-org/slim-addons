import { creekZ, riverGround, riverSurface, SHORE_TOP, valleyOpen } from './creek.ts';
import { addCover, BASTION, COVER_PADS, HOLLOWS, STAND, THICKET_H, THICKET_R, thicketBushes, thicketSpots, trenchDrop, type Thicket } from './forestcover.ts';
import { SHOTGUN, SNIPER } from './combat.ts';
import { Terrain } from './terrain.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { addCentered, addRamp, indexBoxes, type Box, type PickupDef, type Ramp, type Spawn, type World } from './world.ts';

export interface Tree { x: number; y: number; z: number; kind: 0 | 1 | 2; h: number; r: number; turn: number; tone: number }
export interface Rock { x: number; y: number; z: number; w: number; d: number; h: number; seed: number }
export interface Log { x: number; y: number; z: number; len: number; alongX: boolean }
export interface Bush { x: number; y: number; z: number; s: number; turn: number; tone: number }
export interface ForestProps { trees: Tree[]; rocks: Rock[]; logs: Log[]; bushes: Bush[]; thickets: Thicket[] }

const HALF = 100;
const EXTENT = 170;
const WOOD = 0x7d5f42;
const WOOD_DARK = 0x5d4631;
const ROOF = 0x6b4034;

interface Pad { x: number; z: number; r: number }

const TOWER = { x: -40, z: 52 };
const CABIN = { x: 30, z: 24 };
// Everything is mirrored through the centre, so neither side of a duel has the better ground.
const PADS: Pad[] = [{ ...TOWER, r: 15 }, { ...CABIN, r: 7 }, ...COVER_PADS];

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

function hills(x: number, z: number): number {
  const wave = (a: number, b: number): number => 2.1 * Math.sin(a * 0.052 + 0.7) * Math.cos(b * 0.047 + 0.3) + 1.1 * Math.sin(a * 0.11 + b * 0.083) + 0.35 * Math.sin(a * 0.31) * Math.sin(b * 0.27 + 1);
  const rolling = (wave(x, z) + wave(-x, -z)) / 2;
  const side = z < 0 ? -1 : 1;
  const ridge = 6 * Math.exp(-(((Math.abs(z) - 50) / 17) ** 2)) * (0.7 + 0.3 * Math.cos(x * side * 0.055 + 0.8));
  const creek = -3.2 * Math.exp(-(((z - creekZ(x)) / 9) ** 2));
  const edge = Math.max(Math.abs(x), Math.abs(z)) - (HALF - 3);
  return rolling + ridge + creek + trenchDrop(x, z) + trenchDrop(-x, -z) + 20 * smooth(edge / 34) * (1 - valleyOpen(x, z));
}

function shaped(x: number, z: number): number {
  let h = hills(x, z);
  for (const p of PADS) {
    for (const s of [1, -1]) {
      const d = Math.hypot(x - p.x * s, z - p.z * s);
      h += (hills(p.x, p.z) - h) * (1 - smooth((d - p.r) / 8));
    }
  }
  return riverGround(x, z, h);
}

// A lookout: legs, a railed deck under a roof, and a ramp up from the side away from the creek.
function tower(acc: { boxes: Box[]; ramps: Ramp[] }, x: number, z: number, g: number, s: number): void {
  const b = acc.boxes;
  const deck = g + 4.2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addCentered(b, x + sx * 2.5, z + sz * 2.5, 0.3, 0.3, 8, WOOD_DARK, g - 0.5);
  addCentered(b, x, z, 5.6, 5.6, 0.25, WOOD, deck - 0.25);
  addCentered(b, x, z, 6.6, 6.6, 0.3, ROOF, g + 7.5);
  addCentered(b, x, z, 4, 4, 0.5, ROOF, g + 7.8);
  addCentered(b, x, z - s * 2.7, 5.4, 0.15, 1.0, WOOD, deck);
  for (const sx of [-1, 1]) addCentered(b, x + sx * 2.7, z, 0.15, 5.4, 1.0, WOOD, deck);
  for (const sx of [-1, 1]) addCentered(b, x + sx * 1.9, z + s * 2.7, 1.6, 0.15, 1.0, WOOD, deck);
  const hi = z + s * 2.8;
  const lo = hi + s * 9;
  addRamp(acc, { x0: x - 1.05, x1: x + 1.05, z0: Math.min(hi, lo), z1: Math.max(hi, lo), axis: 'z', hiAt: hi, yHi: deck, yLo: g, color: WOOD });
}

// Four walls with a window in each long side, a doorway away from the creek, and a roof.
function cabin(b: Box[], x: number, z: number, g: number, s: number): void {
  const y0 = g - 0.5;
  const wall = (cx: number, cz: number, w: number, d: number, from: number, to: number): void => addCentered(b, cx, cz, w, d, to - from, WOOD, from);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) wall(x + sx * 3.4, z + sz * 1.75, 0.3, 1.7, y0, g + 2.7);
    wall(x + sx * 3.4, z, 0.3, 1.8, y0, g + 1.05);
    wall(x + sx * 3.4, z, 0.3, 1.8, g + 2.1, g + 2.7);
  }
  for (const sx of [-1, 1]) wall(x + sx * 2.2, z - s * 2.45, 2.1, 0.3, y0, g + 2.7);
  wall(x, z - s * 2.45, 2.3, 0.3, y0, g + 1.05);
  wall(x, z - s * 2.45, 2.3, 0.3, g + 2.1, g + 2.7);
  for (const sx of [-1, 1]) wall(x + sx * 2.1, z + s * 2.45, 2.3, 0.3, y0, g + 2.7);
  wall(x, z + s * 2.45, 1.9, 0.3, g + 2.3, g + 2.7);
  addCentered(b, x, z, 7.8, 6, 0.25, ROOF, g + 2.7);
  addCentered(b, x, z, 7.8, 3.6, 0.45, ROOF, g + 2.95);
  addCentered(b, x, z, 7.8, 1.4, 0.4, ROOF, g + 3.4);
}

export function buildForest(): World {
  const rnd = mulberry32(20261217);
  const terrain = new Terrain(EXTENT, 2, shaped);
  const ground = (x: number, z: number): number => terrain.height(x, z);
  const boxes: Box[] = [];
  const ramps: Ramp[] = [];
  const props: ForestProps = { trees: [], rocks: [], logs: [], bushes: [], thickets: [] };

  for (const [x0, x1, z0, z1] of [[-HALF - 2, HALF + 2, -HALF - 2, -HALF], [-HALF - 2, HALF + 2, HALF, HALF + 2], [-HALF - 2, -HALF, -HALF, HALF], [HALF, HALF + 2, -HALF, HALF]]) {
    boxes.push({ x0, x1, z0, z1, y0: -20, y1: 60, color: 0, hidden: true });
  }
  const spawns: Spawn[] = [];
  for (const s of [1, -1]) {
    tower({ boxes, ramps }, TOWER.x * s, TOWER.z * s, ground(TOWER.x * s, TOWER.z * s), s);
    cabin(boxes, CABIN.x * s, CABIN.z * s, ground(CABIN.x * s, CABIN.z * s), s);
    for (const [x, z] of [[-72, 82], [-44, 88], [-14, 84], [16, 88], [46, 82], [74, 86]]) {
      spawns.push({ x: x * s, y: ground(x * s, z * s), z: z * s, yaw: Math.atan2(x * s, z * s) });
    }
  }

  const taken: Array<{ x: number; z: number; r: number }> = [];
  const claim = (x: number, z: number, r: number): void => {
    for (const s of [1, -1]) taken.push({ x: x * s, z: z * s, r });
  };
  for (const s of spawns) taken.push({ x: s.x, z: s.z, r: 2.2 });
  claim(TOWER.x, TOWER.z, 5.5);
  claim(TOWER.x, TOWER.z + 8, 5.5);
  claim(CABIN.x, CABIN.z, 6);
  addCover({ boxes, ramps, ground });
  for (const h of HOLLOWS) {
    claim(h.x, h.z, 3.4);
    for (const e of [-1, 1]) claim(h.x + (h.alongX ? e * 4.4 : 0), h.z + (h.alongX ? 0 : e * 4.4), 1.8);
  }
  claim(STAND.x, STAND.z, 4.2);
  claim(STAND.x, STAND.z + 5.2, 3.4);
  claim(BASTION.x, BASTION.z, 4.4);
  claim(BASTION.x, BASTION.z + 6, 3.8);
  const free = (x: number, z: number, r: number): boolean => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r) && Math.hypot(x, z) > r * 2;
  const dry = (x: number, z: number, r: number, above: number): boolean => {
    for (let k = 0; k < 9; k++) {
      const [px, pz] = k === 8 ? [x, z] : [x + Math.cos(k * 0.785) * (r + 0.5), z + Math.sin(k * 0.785) * (r + 0.5)];
      // Past the walls the valley is not mirrored, so the twin is tested too.
      for (const s of [1, -1]) if (Math.abs(pz * s - creekZ(px * s)) < 20 && ground(px * s, pz * s) < riverSurface(px * s) + above) return false;
    }
    return true;
  };
  // Anything that would stand in the river is carried up the nearer bank, past whatever is already there.
  const ashore = (x: number, z: number, r: number, above = 0.2): [number, number] => {
    const side = z >= creekZ(x) ? 1 : -1;
    for (let step = 0; step < 60; step++) {
      const pz = z + side * step * 0.5;
      if (dry(x, pz, r, above) && (step === 0 || free(x, pz, r))) return [x, pz];
    }
    return [x, z];
  };
  const place = (count: number, r: number, reach: number, keep: (x: number, z: number) => number, put: (x: number, z: number) => void): void => {
    for (let made = 0, tries = 0; made < count && tries < count * 40; tries++) {
      const x = (rnd() * 2 - 1) * reach;
      const z = rnd() * reach;
      if (rnd() > keep(x, z) || !free(x, z, r)) continue;
      claim(x, z, r);
      // The claim stays where the spot was drawn, so everything placed after it lands where it always has.
      put(...ashore(x, z, r));
      made++;
    }
  };

  for (const s of [1, -1]) taken.push({ x: 0, z: 78 * s, r: 1 });
  place(34, 1.8, HALF - 5, () => 1, (x, z) => {
    const w = 1.6 + rnd() * 2.2;
    const d = 1.6 + rnd() * 2.2;
    const h = 1.0 + rnd() * 1.5;
    const seed = Math.floor(rnd() * 1e9);
    for (const s of [1, -1]) {
      const y = ground(x * s, z * s);
      props.rocks.push({ x: x * s, y, z: z * s, w, d, h, seed });
      boxes.push({ x0: x * s - w / 2, x1: x * s + w / 2, z0: z * s - d / 2, z1: z * s + d / 2, y0: y - 1.5, y1: y + h * 0.6, color: 0, hidden: true });
      boxes.push({ x0: x * s - w * 0.37, x1: x * s + w * 0.37, z0: z * s - d * 0.37, z1: z * s + d * 0.37, y0: y, y1: y + h, color: 0, hidden: true });
    }
  });
  place(16, 2.8, HALF - 8, () => 1, (x, z) => {
    const len = 4 + rnd() * 2.5;
    const alongX = rnd() < 0.7;
    for (const s of [1, -1]) {
      const y = ground(x * s, z * s);
      props.logs.push({ x: x * s, y, z: z * s, len, alongX });
      const [w, d] = alongX ? [len, 0.9] : [0.9, len];
      addCentered(boxes, x * s, z * s, w, d, 1.75, 0, y - 0.9);
      boxes[boxes.length - 1].hidden = true;
    }
  });

  const clump = (x: number, z: number): number => 0.3 + 0.7 * smooth(0.5 + 0.9 * Math.sin(x * 0.09 + 2) * Math.cos(z * 0.08) + 0.3 * Math.sin(x * 0.21 + z * 0.17));
  // Each lookout keeps a lane of thinner trees towards the other one, or its view would be a wall of pine.
  const lane = (x: number, z: number): boolean => {
    const len = Math.hypot(TOWER.x, TOWER.z);
    return [1, -1].some((s) => {
      const dx = x - TOWER.x * s;
      const dz = z - TOWER.z * s;
      const along = (-dx * TOWER.x * s - dz * TOWER.z * s) / len;
      const aside = Math.abs(dx * TOWER.z * s - dz * TOWER.x * s) / len;
      return along > -4 && along < 110 && aside < 6 + along * 0.1;
    });
  };
  const tree = (x: number, z: number, solid: boolean): void => {
    const roll = rnd();
    const kind = roll < 0.74 ? 0 : roll < 0.95 ? 1 : 2;
    const h = kind === 0 ? 10 + rnd() * 8 : kind === 1 ? 8 + rnd() * 4 : 5 + rnd() * 3;
    const r = kind === 0 ? 0.26 + h * 0.011 : 0.2 + rnd() * 0.08;
    const turn = rnd() * 6.28;
    const tone = 0.82 + rnd() * 0.36;
    for (const s of [1, -1]) {
      const y = ground(x * s, z * s);
      props.trees.push({ x: x * s, y, z: z * s, kind, h, r, turn, tone });
      if (solid) boxes.push({ x0: x * s - r, x1: x * s + r, z0: z * s - r, z1: z * s + r, y0: y - 1, y1: y + h * 0.85, color: 0, hidden: true });
    }
  };
  place(225, 1.5, HALF - 2, (x, z) => (Math.abs(z - creekZ(x)) < 7 ? 0.08 : lane(x, z) ? 0.07 : clump(x, z)), (x, z) => tree(x, z, true));
  place(230, 1.6, EXTENT - 8, (x, z) => (Math.max(Math.abs(x), Math.abs(z)) > HALF + 4 ? 1 : 0), (x, z) => tree(x, z, false));
  place(110, 1.0, HALF - 4, (x, z) => 1.1 - clump(x, z), (x, z) => {
    const size = 0.8 + rnd() * 0.7;
    const turn = rnd() * 6.28;
    const tone = 0.85 + rnd() * 0.3;
    for (const s of [1, -1]) props.bushes.push({ x: x * s, y: ground(x * s, z * s), z: z * s, s: size, turn, tone });
  });

  for (const [sx, sz] of thicketSpots()) {
    if (!free(sx, sz, THICKET_R)) continue;
    claim(sx, sz, THICKET_R);
    // A thicket is cover, so it stands above the bank that follows the water, where its twin stands at the same height.
    const [x, z] = ashore(sx, sz, THICKET_R, SHORE_TOP);
    for (const s of [1, -1]) props.thickets.push({ x: x * s, y: ground(x * s, z * s), z: z * s, r: THICKET_R, h: THICKET_H });
    for (const b of thicketBushes({ x, y: 0, z, r: THICKET_R, h: THICKET_H }, rnd)) {
      for (const s of [1, -1]) props.bushes.push({ x: b.x * s, y: ground(b.x * s, b.z * s), z: b.z * s, s: b.s, turn: b.turn, tone: b.tone });
    }
  }

  const pickups: PickupDef[] = [];
  for (const s of [1, -1]) {
    pickups.push({ kind: 0, x: CABIN.x * s, y: ground(CABIN.x * s, CABIN.z * s), z: CABIN.z * s });
    pickups.push({ kind: 1, x: TOWER.x * s, y: ground(TOWER.x * s, TOWER.z * s), z: TOWER.z * s });
  }
  pickups.push({ kind: 0, x: 0, y: ground(0, 0), z: 0 });

  return {
    id: 1, name: 'Pine Ridge', loadout: [SNIPER, SHOTGUN], scoreLimit: 7, matchMs: 600000, duel: true, sight: 150, spawnFar: 130, navSpacing: 4, tall: true,
    boxes, ramps, spawns, pickups, ziplines: [], half: HALF, terrain, forest: props, ...indexBoxes(boxes, HALF),
  };
}
