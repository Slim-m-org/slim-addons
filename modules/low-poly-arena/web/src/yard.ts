import { lineOfSight, raycastWorld } from './combat.ts';
import { SCORE_LIMIT, MATCH_MS } from './consts.ts';
import { sneaks } from './yardsneak.ts';
import { addCentered, addRailBoxes, addRamp, indexBoxes, openRails, paneBox, type Box, type PickupDef, type Ramp, type Spawn, type World, type Zipline } from './world.ts';

export const YARD_HALF = 24;
// The salt floor of the yard; the sunken channels are the only low ground.
export const SLAB = 1;
// How far in from the pit's edge the wall face stands, for the solid rim and the drawn one.
export const RIM_FACE = 0.4;
export const L1 = 4.4;
export const L2 = 8.2;
// A rider hangs about 2.1 m under a cable, and has to clear the railings, so it runs this far over the deck at each end.
const CABLE = 3.5;
const BAY = SLAB + 4.6;
const PIPES = 3.4;
const HOPPERS = SLAB + 5.8;
const POST = 0x6b4a36;

// Tags that tell the mesh and the footsteps what a box is; physics never reads them.
export const Y = {
  slab: 0xd8cdb4, rim: 0xc4a98a, core: 0x8a5a45, deck: 0x6c6f6a, rail: 0xd3a03a, post: 0x5b5148, tank: 0x9a6f55, hopper: 0xa8654a,
  pipe: 0x7a6a5c, shed: 0x8c8f8a, crate: 0xb98a52, salt: 0xf0ebe0, conv: 0x4a5560, dock: 0x9d9588, beam: 0x51473f, ramp: 0x8d9189, container: 0x9a4d38,
};

type Acc = { boxes: Box[]; ramps: Ramp[] };

const box = (b: Box[], x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: number): void => {
  b.push({ x0, x1, z0, z1, y0, y1, color });
};

// Floor strips with holes cut out for the channels.
function slab(b: Box[], holes: Array<[number, number, number, number]>): void {
  const H = YARD_HALF;
  const xs = [...new Set([-H, H, ...holes.flatMap((h) => [h[0], h[1]])])].sort((p, q) => p - q);
  const zs = [...new Set([-H, H, ...holes.flatMap((h) => [h[2], h[3]])])].sort((p, q) => p - q);
  for (let j = 0; j + 1 < zs.length; j++) {
    let run: number | null = null;
    for (let i = 0; i + 1 < xs.length; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2;
      const cz = (zs[j] + zs[j + 1]) / 2;
      const hole = holes.some((h) => cx > h[0] && cx < h[1] && cz > h[2] && cz < h[3]);
      if (!hole && run === null) run = xs[i];
      if ((hole || i + 2 === xs.length) && run !== null) {
        box(b, run, hole ? xs[i] : xs[i + 1], zs[j], zs[j + 1], 0, SLAB, Y.slab);
        run = null;
      }
    }
  }
}

function rim(b: Box[]): void {
  const t = 2;
  const H = YARD_HALF;
  const F = H - RIM_FACE;
  const h = 9.6;
  box(b, -H - t, H + t, -H - t, -F, 0, h, Y.rim);
  box(b, -H - t, H + t, F, H + t, 0, h, Y.rim);
  box(b, -H - t, -F, -F, F, 0, h, Y.rim);
  box(b, F, H + t, -F, F, 0, h, Y.rim);
  for (const [x0, x1, z0, z1] of [[-H - t, H + t, -H - t, -F], [-H - t, H + t, F, H + t], [-H - t, -F, -F, F], [F, H + t, -F, F]]) b.push(paneBox(x0, x1, z0, z1, h - 0.5));
}

// The tall processing structure: a kiln core with a gallery round it at L1 and a narrower one at L2.
function kiln(b: Box[]): void {
  box(b, -2.5, 2.5, -2.5, 2.5, SLAB, 10.5, Y.core);
  // Nobody is meant to stand on the core, so a pane over it keeps them off its top.
  b.push(paneBox(-2.5, 2.5, -2.5, 2.5, 10));
  const ring = (o: number, y0: number, y1: number): void => {
    box(b, -o, o, -o, -2.5, y0, y1, Y.deck);
    box(b, -o, o, 2.5, o, y0, y1, Y.deck);
    box(b, -o, -2.5, -2.5, 2.5, y0, y1, Y.deck);
    box(b, 2.5, o, -2.5, 2.5, y0, y1, Y.deck);
  };
  ring(7.5, L1 - 0.3, L1);
  ring(4, L2 - 0.3, L2);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addCentered(b, sx * 7.0, sz * 7.0, 0.7, 0.7, L1 - 0.3 - SLAB, Y.post, SLAB);
      addCentered(b, sx * 3.75, sz * 3.75, 0.5, 0.5, L2 - 0.3 - L1, Y.beam, L1);
    }
  }
  for (const [x, z] of [[-7, 0], [7, 0], [0, -7]]) addCentered(b, x, z, 0.7, 0.7, L1 - 0.3 - SLAB, Y.post, SLAB);
  // The two pipes that climb its corners, as far as the first gallery so they never pinch a walkway.
  for (const s of [-2.85, 2.85]) b.push({ x0: s - 0.2, x1: s + 0.2, z0: s - 0.2, z1: s + 0.2, y0: SLAB, y1: L1 - 0.5, color: Y.pipe, hidden: true });
  // Low rails along the outer edge of each gallery, open where something joins it.
  const rail = (x0: number, x1: number, z0: number, z1: number, y: number): void => box(b, x0, x1, z0, z1, y, y + 0.9, Y.rail);
  const T = 0.15;
  rail(-7.5, 7.5, -7.5, -7.5 + T, L1);
  rail(7.5 - T, 7.5, -7.5, -1.2, L1);
  rail(7.5 - T, 7.5, 0.4, 3.4, L1);
  rail(7.5 - T, 7.5, 5.6, 7.5, L1);
  rail(-7.5, -7.5 + T, -7.5, -5.6, L1);
  rail(-7.5, -7.5 + T, -3.4, 7.5, L1);
  rail(-7.5, -2, 7.5 - T, 7.5, L1);
  rail(2, 7.5, 7.5 - T, 7.5, L1);
  rail(-1.5, 4, -4, -4 + T, L2);
  rail(4 - T, 4, -4, 4, L2);
  rail(-4, 1.5, 4 - T, 4, L2);
  rail(-4, -4 + T, 0.5, 4, L2);
}

// Stairs: south from the ground, then along the north and south of the gallery up to the top.
function stairs(w: Acc): void {
  stair(w, { x0: -1.8, x1: 1.8, z0: 7.5, z1: 15, axis: 'z', hiAt: 7.5, yHi: L1, yLo: SLAB, color: Y.ramp });
  stair(w, { x0: -4, x1: 4.8, z0: -6, z1: -4.1, axis: 'x', hiAt: -4, yHi: L2, yLo: L1, color: Y.ramp });
  stair(w, { x0: -4.8, x1: 4, z0: 4.1, z1: 6, axis: 'x', hiAt: 4, yHi: L2, yLo: L1, color: Y.ramp });
}

// Crates that climb the kiln by mantle alone: ground to L1 on the east, L1 to the top on the west.
function climbs(b: Box[]): void {
  box(b, 8.8, 10, -1.0, 0.2, SLAB, SLAB + 1.2, Y.crate);
  box(b, 7.5, 8.8, -1.0, 0.2, SLAB, SLAB + 2.4, Y.crate);
  box(b, -6.5, -5.3, -0.5, 0.6, L1, L1 + 1.2, Y.crate);
  box(b, -5.3, -4.1, -1.7, -0.5, L1, L1 + 2.4, Y.crate);
  box(b, -5.2, -4.0, -2.9, -1.7, L1, L1 + 3.6, Y.crate);
}

// North-west: the pump house, a walk-in room with a roof at L1 and a hatch in it.
function pumpHouse(w: Acc): void {
  const b = w.boxes;
  const wall = (x0: number, x1: number, z0: number, z1: number): void => box(b, x0, x1, z0, z1, SLAB, L1 - 0.3, Y.shed);
  wall(-24, -20, -15, -14.5);
  wall(-18, -14, -15, -14.5);
  wall(-24, -17.5, -3.5, -3);
  wall(-15.5, -14, -3.5, -3);
  wall(-14.5, -14, -14.5, -10);
  wall(-14.5, -14, -8, -3.5);
  const roof = (x0: number, x1: number, z0: number, z1: number): void => box(b, x0, x1, z0, z1, L1 - 0.3, L1, Y.deck);
  roof(-24, -14, -15, -9.5);
  roof(-24, -14, -7.5, -3);
  roof(-24, -19.5, -9.5, -7.5);
  roof(-17.5, -14, -9.5, -7.5);
  box(b, -24, -14, -15, -14.85, L1, L1 + 0.9, Y.rail);
  box(b, -14.15, -14, -15, -5.6, L1, L1 + 0.9, Y.rail);
  box(b, -14.15, -14, -3.4, -3.0, L1, L1 + 0.9, Y.rail);
  box(b, -24, -23.85, -15, -3, L1, L1 + 0.9, Y.rail);
  box(b, -21.6, -19.4, -13.4, -10.6, SLAB, SLAB + 1.4, Y.tank);
  box(b, -17.2, -15.4, -13.6, -11.8, SLAB, SLAB + 1.2, Y.tank);
  box(b, -22.6, -20.6, -7.0, -5.0, SLAB, SLAB + 2.0, Y.tank);
  box(b, -17.2, -16.2, -6.6, -5.2, SLAB, SLAB + 1.0, Y.crate);
  stair(w, { x0: -22, x1: -19, z0: -3, z1: 4.5, axis: 'z', hiAt: -3, yHi: L1, yLo: SLAB, color: Y.ramp });
  box(b, -14, -7.5, -5.4, -3.6, L1 - 0.3, L1, Y.deck);
  box(b, -14, -7.5, -5.4, -5.25, L1, L1 + 0.9, Y.rail);
  box(b, -14, -7.5, -3.75, -3.6, L1, L1 + 0.9, Y.rail);
  box(b, -10.3, -9.7, -5.0, -4.4, SLAB, L1 - 0.3, Y.post);
}

// North-east: three bins on a catwalk, with the discharge side below it.
function hoppers(w: Acc): void {
  const b = w.boxes;
  box(b, 12.5, 17, -24, -17.5, SLAB, SLAB + 4.6, Y.hopper);
  box(b, 17, 21, -24, -17.5, SLAB, SLAB + 5.8, Y.hopper);
  box(b, 21, 24, -24, -17.5, SLAB, SLAB + 4.6, Y.hopper);
  box(b, 12, 24, -17.5, -15.5, L1 - 0.3, L1, Y.deck);
  for (const x of [12.6, 17.5, 23.2]) box(b, x - 0.25, x + 0.25, -16.7, -16.3, SLAB, L1 - 0.3, Y.post);
  box(b, 12, 20.4, -15.65, -15.5, L1, L1 + 0.9, Y.rail);
  box(b, 12, 12.15, -17.5, -15.5, L1, L1 + 0.9, Y.rail);
  stair(w, { x0: 20.5, x1: 22.5, z0: -15.5, z1: -8, axis: 'z', hiAt: -15.5, yHi: L1, yLo: SLAB, color: Y.ramp });
  box(b, 13, 16, -14.2, -11.8, SLAB, SLAB + 2.2, Y.hopper);
  box(b, 17.6, 20, -14.2, -11.8, SLAB, SLAB + 2.2, Y.hopper);
  box(b, 12.5, 20.2, -10.2, -9.0, 2.9, 3.3, Y.conv);
  box(b, 5, 14, -14.4, -13.4, 2.9, 3.3, Y.conv);
  for (const [x, z] of [[12.8, -9.6], [19.9, -9.6], [5.4, -13.9], [13.6, -13.9]]) addCentered(b, x, z, 0.3, 0.3, 1.9, Y.beam, SLAB);
  box(b, 14.6, 18, -7.5, -4.5, SLAB, SLAB + 1, Y.salt);
  box(b, 15.3, 17.3, -6.9, -5.1, SLAB + 1, SLAB + 2, Y.salt);
}

// East: a loading bay, a raised dock under a roof at L1, reached by a ramp and by a gantry from the kiln.
function loadingBay(w: Acc): void {
  const b = w.boxes;
  box(b, 15, 24, -1, 9, SLAB, SLAB + 1, Y.dock);
  box(b, 11, 24, -2, 9, L1 - 0.3, L1, Y.deck);
  for (const [x, z] of [[11.5, -1.5], [11.5, 8.5], [15.4, 8.5], [15.4, -1.5]]) addCentered(b, x, z, 0.6, 0.6, L1 - 0.3 - SLAB, Y.post, SLAB);
  box(b, 15.3, 24, 8.85, 9, L1, L1 + 0.9, Y.rail);
  box(b, 11, 22.5, -2, -1.85, L1, L1 + 0.9, Y.rail);
  box(b, 11, 11.15, -2, 3.4, L1, L1 + 0.9, Y.rail);
  box(b, 11, 11.15, 5.6, 9, L1, L1 + 0.9, Y.rail);
  stair(w, { x0: 11.7, x1: 15.3, z0: 9, z1: 16.5, axis: 'z', hiAt: 9, yHi: L1, yLo: SLAB, color: Y.ramp });
  stair(w, { x0: 21, x1: 23.5, z0: 9, z1: 13, axis: 'z', hiAt: 9, yHi: SLAB + 1, yLo: SLAB, color: Y.ramp });
  box(b, 7.5, 11, 3.6, 5.4, L1 - 0.3, L1, Y.deck);
  box(b, 7.5, 11, 3.6, 3.75, L1, L1 + 0.9, Y.rail);
  box(b, 7.5, 11, 5.25, 5.4, L1, L1 + 0.9, Y.rail);
  box(b, 17, 18.2, 1, 2.2, SLAB + 1, SLAB + 2.2, Y.crate);
  box(b, 20, 21.4, 5, 6.4, SLAB + 1, SLAB + 2.2, Y.crate);
  box(b, 16, 21, 13, 15.4, SLAB, SLAB + 2.6, Y.container);
}

// South-west: a pipe run that has come down. A raised pipe, the fallen length of it as a slope, tanks and loose sections.
function pipeRun(w: Acc): void {
  const b = w.boxes;
  box(b, -24, -17, 19, 21, SLAB, 3.4, Y.pipe);
  stair(w, { x0: -17, x1: -10, z0: 19, z1: 21, axis: 'x', hiAt: -17, yHi: 3.4, yLo: SLAB, color: Y.pipe });
  box(b, -17, -15.8, 17.5, 18.7, SLAB, SLAB + 1.2, Y.crate);
  box(b, -13, -8, 11, 12.4, SLAB, 2.2, Y.pipe);
  box(b, -22, -18.5, 10, 14, SLAB, 3.4, Y.tank);
  box(b, -13, -10, 21.8, 24, SLAB, 3.2, Y.tank);
  box(b, -8, -6, 17.5, 20.5, SLAB, 2.0, Y.pipe);
  box(b, -23, -20.6, 14.8, 15.8, SLAB, SLAB + 1.2, Y.pipe);
  box(b, -16, -13.2, 13.8, 15, SLAB, SLAB + 1.0, Y.pipe);
}

function furniture(b: Box[]): void {
  box(b, -12.5, -8.5, -10, -6, SLAB, 3.4, Y.tank);
  box(b, 4.5, 8, 9, 12.5, SLAB, 3.4, Y.tank);
  for (const [x, z, w, d] of [[-9, 4, 1.6, 1.6], [-3, 12, 1.2, 1.2], [3.5, -9.5, 1.4, 1.4], [-5.5, -11, 1.4, 1.2], [9.5, 7, 1.2, 1.2], [-1.5, 19.5, 2.4, 1.2], [14, 20.5, 1.4, 1.4], [3, 21, 1.2, 1.2], [-8, -19, 1.8, 1.8], [4.5, 19, 1.2, 1.2]]) {
    addCentered(b, x, z, w, d, 1.2, Y.crate, SLAB);
  }
  box(b, -6, -2, -19, -15, SLAB, SLAB + 2.4, Y.tank);
  box(b, 1, 7.9, -21, -19.6, SLAB, SLAB + 1.4, Y.hopper);
  box(b, -12, -10.4, -22, -20.4, SLAB, SLAB + 1.2, Y.crate);
  box(b, -12, -10.4, -22, -20.4, SLAB + 1.2, SLAB + 2.4, Y.crate);
  box(b, -14, -9, -13, -12, SLAB, SLAB + 1.2, Y.pipe);
  box(b, -5, 1, -11.5, -9.1, SLAB, SLAB + 2.6, Y.container);
  box(b, 19, 24, -5, -2.6, SLAB, SLAB + 2.6, Y.container);
  box(b, 6, 9.5, 21, 24, SLAB, SLAB + 2.4, Y.tank);
  box(b, 10, 11.6, 19.5, 23.5, SLAB, SLAB + 1.9, Y.pipe);
  box(b, -20, -18.4, 6.5, 8.1, SLAB, SLAB + 1.2, Y.crate);
  box(b, -20, -18.4, 6.5, 8.1, SLAB + 1.2, SLAB + 2.4, Y.crate);
  box(b, -14, -11, 6, 6.6, SLAB, SLAB + 1.4, Y.dock);
  // Tall sheet walls that break the long lanes at head height.
  for (const [x0, x1, z0, z1] of [[-9.4, -9, 8, 13], [-1, -0.6, 18.4, 23], [13.4, 13.8, 18.5, 23.5], [-13.4, -13, 21, 24], [-3.5, -3.1, 10, 14], [-15, -14.6, 7, 11], [11, 11.4, -8, -3], [-1.6, -1.2, -9, -4.2]]) {
    box(b, x0, x1, z0, z1, SLAB, SLAB + 2.7, Y.shed);
  }
  box(b, -9.8, -5.5, -20.2, -19.6, SLAB, SLAB + 1.4, Y.dock);
  box(b, 2, 2.6, -21.5, -17, SLAB, SLAB + 1.4, Y.dock);
  box(b, -7, -6.4, 7.5, 10.8, SLAB, SLAB + 1.4, Y.dock);
  box(b, -4, 1.4, 17, 17.5, SLAB, SLAB + 1.4, Y.dock);
  box(b, 3.5, 5.5, -24, -19.5, SLAB, SLAB + 2.4, Y.tank);
  box(b, -4.5, -1.5, -23.5, -21.5, SLAB, SLAB + 2.0, Y.pipe);
  box(b, 18, 21.5, 20, 23.5, SLAB, SLAB + 1.0, Y.salt);
  box(b, 18.8, 20.7, 20.8, 22.7, SLAB + 1, SLAB + 2, Y.salt);
  box(b, -17.5, -14, 3, 6, SLAB, SLAB + 1.0, Y.salt);
  box(b, -16.7, -14.8, 3.8, 5.2, SLAB + 1, SLAB + 2, Y.salt);
}

function channels(w: Acc): Array<[number, number, number, number]> {
  addRamp(w, { x0: -19, x1: -15.5, z0: 15, z1: 17.4, axis: 'x', hiAt: -19, yHi: SLAB, yLo: 0, color: Y.ramp });
  addRamp(w, { x0: 5.5, x1: 9, z0: 15, z1: 17.4, axis: 'x', hiAt: 9, yHi: SLAB, yLo: 0, color: Y.ramp });
  addRamp(w, { x0: 8, x1: 10.4, z0: -22, z1: -18.5, axis: 'z', hiAt: -22, yHi: SLAB, yLo: 0, color: Y.ramp });
  addRamp(w, { x0: 8, x1: 10.4, z0: -9.5, z1: -6, axis: 'z', hiAt: -6, yHi: SLAB, yLo: 0, color: Y.ramp });
  return [[-19, 9, 15, 17.4], [8, 10.4, -22, -6]];
}

// A flight with handrails: the treads, and a solid rail along each edge.
function stair(w: Acc, ramp: Ramp): void {
  addRamp(w, ramp);
  addRailBoxes(w.boxes, ramp, Y.rail);
}

const yaws = (x: number, z: number): number => Math.atan2(x, z);

function spawnsFor(world: World): Spawn[] {
  const pts: Array<[number, number]> = [
    [-20.5, -9], [-16.5, -9.5], [-9, -17], [0, -21], [7, -12], [14, -4], [18, 12], [20.5, 18.2],
    [16.5, 19], [-5.5, 13.5], [-10, 13.8], [-17, 9.8], [-8.4, 22.6], [-6, 0.5], [5, -3],
  ];
  const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
  return pts.map(([x, z], i) => {
    // Face a wall a few metres off, and never down a lane that holds another spawn.
    let best = Math.atan2(x, z);
    let bd = -Infinity;
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      const d = raycastWorld(world, x, SLAB + 1.4, z, -Math.sin(a), 0, -Math.cos(a), 40)?.t ?? 40;
      const sees = pts.some(([ox, oz], j) => j !== i && Math.abs(wrap(Math.atan2(-(ox - x), -(oz - z)) - a)) < 0.9 && lineOfSight(world, x, SLAB + 1.6, z, ox, SLAB + 1.2, oz));
      const score = -Math.abs(d - 6) - (sees ? 100 : 0);
      if (d > 2 && score > bd) {
        bd = score;
        best = a;
      }
    }
  return { x, y: SLAB, z, yaw: best };
  });
}

const PICKUPS: PickupDef[] = [
  { kind: 0, x: -19, y: SLAB, z: -9 }, { kind: 0, x: 0, y: L1, z: -3.6 }, { kind: 0, x: 3.2, y: L2, z: 0 }, { kind: 0, x: 22, y: SLAB + 1, z: 3 }, { kind: 0, x: 9.2, y: 0, z: -14 },
  { kind: 1, x: -21, y: 3.4, z: 20 }, { kind: 1, x: 15, y: SLAB + 4.6, z: -20 }, { kind: 1, x: 0, y: 0, z: 16.2 }, { kind: 1, x: -2.5, y: L1, z: 5 }, { kind: 1, x: 18, y: L1, z: 4 },
];

export function buildYard(): World {
  const boxes: Box[] = [];
  const ramps: Ramp[] = [];
  const acc: Acc = { boxes, ramps };
  const holes = channels(acc);
  slab(boxes, holes);
  rim(boxes);
  kiln(boxes);
  stairs(acc);
  climbs(boxes);
  pumpHouse(acc);
  hoppers(acc);
  loadingBay(acc);
  pipeRun(acc);
  furniture(boxes);
  sneaks(boxes);
  const ziplines: Zipline[] = [
    { x0: 3.2, y0: L2 + CABLE, z0: -3.2, x1: 14.8, y1: BAY + CABLE, z1: -19 },
    { x0: -3.3, y0: L2 + CABLE, z0: 3.3, x1: -22.5, y1: PIPES + CABLE, z1: 20 },
    { x0: 19, y0: HOPPERS + CABLE, z0: -19.5, x1: 19, y1: L1 + CABLE, z1: -1.5 },
  ];
  const decks = [[L2, BAY], [L2, PIPES], [HOPPERS, L1]];
  ziplines.forEach((z, i) => {
    for (const [x, zz, y] of [[z.x0, z.z0, decks[i][0]], [z.x1, z.z1, decks[i][1]]]) {
      boxes.push({ x0: x - 0.16, x1: x + 0.16, z0: zz - 0.16, z1: zz + 0.16, y0: y, y1: y + CABLE + 0.2, color: POST });
    }
  });
  openRails(boxes, Y.rail);
  const world: World = {
    id: 2, name: 'Brine Works', loadout: [0, 1], scoreLimit: SCORE_LIMIT, matchMs: MATCH_MS, duel: false, sight: 55, spawnFar: 26, navSpacing: 1.5, tall: true,
    boxes, ramps, spawns: [], pickups: PICKUPS, ziplines, half: YARD_HALF, terrain: null, forest: null, ...indexBoxes(boxes, YARD_HALF),
  };
  world.spawns = spawnsFor(world);
  return world;
}
