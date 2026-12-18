import { addCentered, addRamp, DECK_BOTTOM, PALETTE, turn, type Box, type Ramp } from './world.ts';

// Everything here is written for the north-east quarter and turned a quarter at a time, so no corner has the better ground.
const rot = turn;

type Acc = { boxes: Box[]; ramps: Ramp[] };

function put(a: Acc, k: number, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: number): void {
  const [ax, az] = rot(k, x0, z0);
  const [bx, bz] = rot(k, x1, z1);
  a.boxes.push({ x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), y0, y1, color });
}

function flight(a: Acc, k: number, r: Ramp): void {
  const [ax, az] = rot(k, r.x0, r.z0);
  const [bx, bz] = rot(k, r.x1, r.z1);
  const turned = k % 2 === 1;
  const axis = turned ? (r.axis === 'z' ? 'x' : 'z') : r.axis;
  const hi = r.axis === 'z' ? rot(k, 0, r.hiAt) : rot(k, r.hiAt, 0);
  addRamp(a, { ...r, x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), axis, hiAt: axis === 'z' ? hi[1] : hi[0] });
}

export const GANTRY_Y = 5.6;
export const DECK_Y = 3.2;
// The corner towers: a platform on a block with rooms under it, a flight up along the outer wall, and crates to climb by hand.
const SLAB_BOTTOM = GANTRY_Y - 0.5;
const DOOR_H = 2.4;
const CRAWL_H = 1.3;

// A wall run along x or z with doorways cut out; `gaps` are [from, to, height] and the wall closes over each of them.
function wall(a: Acc, k: number, along: 'x' | 'z', fixed: [number, number], span: [number, number], gaps: Array<[number, number, number]>, top: number, color: number): void {
  const cuts = [...gaps].sort((p, q) => p[0] - q[0]);
  let at = span[0];
  const seg = (s0: number, s1: number, y0: number, y1: number): void => {
    if (s1 - s0 < 1e-6) return;
    if (along === 'x') put(a, k, s0, s1, fixed[0], fixed[1], y0, y1, color);
    else put(a, k, fixed[0], fixed[1], s0, s1, y0, y1, color);
  };
  for (const [g0, g1, h] of cuts) {
    seg(at, g0, 0, top);
    seg(g0, g1, h, top);
    at = g1;
  }
  seg(at, span[1], 0, top);
}

function tower(a: Acc, k: number): void {
  const c = PALETTE;
  put(a, k, 22, 32, 22, 32, SLAB_BOTTOM, GANTRY_Y, c.gantry);
  wall(a, k, 'z', [22, 22.5], [22, 32], [[23.1, 24.9, DOOR_H]], SLAB_BOTTOM, c.bunker);
  wall(a, k, 'x', [22, 22.5], [22.5, 32], [[25.1, 26.9, DOOR_H], [27.35, 28.65, CRAWL_H]], SLAB_BOTTOM, c.bunker);
  put(a, k, 22, 29.6, 22, 22.3, GANTRY_Y, GANTRY_Y + 1.0, c.parapet);
  put(a, k, 22, 22.3, 22.3, 29.8, GANTRY_Y, GANTRY_Y + 1.0, c.parapet);
  flight(a, k, { x0: 30, x1: 32, z0: 8.2, z1: 22, axis: 'z', hiAt: 22, yHi: GANTRY_Y, yLo: 0, color: c.ramp });
  [1.2, 2.4, 3.6, 4.8].forEach((top, i) => put(a, k, 20.5, 22, 26.4 + i * 1.2, 27.6 + i * 1.2, 0, top, c.crateLite));
  const [px, pz] = rot(k, 26, 26.5);
  addCentered(a.boxes, px, pz, 1.2, 1.2, 1.0, c.crateLite, GANTRY_Y);
  for (const [x, z, s] of [[24.4, 30.2, 1.6], [30.2, 25.2, 1.4]]) {
    const [rx, rz] = rot(k, x, z);
    addCentered(a.boxes, rx, rz, s, s, 1.0, c.crateLite);
  }
}

// A concrete bank with a tunnel through it that only a crouched body fits.
function berm(a: Acc, k: number): void {
  const c = PALETTE.bunker;
  put(a, k, 20.4, 21.3, 3, 14, 0, 2.2, c);
  put(a, k, 22.7, 23.6, 3, 14, 0, 2.2, c);
  put(a, k, 21.3, 22.7, 3, 14, CRAWL_H, 2.2, c);
}

// A shipping container open at both ends, with a crate beside it to climb onto the roof.
function hollowContainer(a: Acc, k: number): void {
  const col = k % 2 === 0 ? PALETTE.container : PALETTE.containerRed;
  put(a, k, 10.7, 11.0, 21, 27, 0, 2.4, col);
  put(a, k, 13.0, 13.3, 21, 27, 0, 2.4, col);
  put(a, k, 11.0, 13.0, 21, 27, 2.2, 2.4, col);
  put(a, k, 9.4, 10.7, 24, 25.2, 0, 1.2, PALETTE.crateLite);
}

// A shaded bay against the outer wall with a door in front and another in its side.
function bay(a: Acc, k: number): void {
  const c = PALETTE.bunker;
  put(a, k, 26, 32, -3.4, 3.4, 2.5, 2.8, c);
  wall(a, k, 'z', [26, 26.4], [-3.4, 3.4], [[1.1, 2.9, 2.2]], 2.5, c);
  wall(a, k, 'x', [3.0, 3.4], [26.4, 32], [], 2.5, c);
  wall(a, k, 'x', [-3.4, -3.0], [26.4, 32], [[29.1, 30.9, 2.2]], 2.5, c);
  for (const [x, z, s] of [[30.4, 1.4, 1.4], [28.6, -1.6, 1.2]]) {
    const [rx, rz] = rot(k, x, z);
    addCentered(a.boxes, rx, rz, s, s, 1.0, PALETTE.crateLite);
  }
}

// Walls under the deck's edge, so that the space below is a room with a door in each side.
function underDeck(a: Acc, k: number): void {
  wall(a, k, 'x', [7.6, 8.0], [-8, 8], [[-4.9, -3.1, 2.2]], DECK_BOTTOM, PALETTE.bunker);
  const [rx, rz] = rot(k, 4.2, -3.2);
  addCentered(a.boxes, rx, rz, 1.4, 1.4, 1.0, PALETTE.crateLite);
}

function scatter(a: Acc, k: number): void {
  put(a, k, 25.5, 26.5, 8, 14, 0, 1.4, PALETTE.concrete);
  put(a, k, 24, 25, -3.2, 0.9, 0, 1.4, PALETTE.concrete);
}

export function arenaLayout(a: Acc): void {
  for (let k = 0; k < 4; k++) {
    tower(a, k);
    berm(a, k);
    hollowContainer(a, k);
    bay(a, k);
    underDeck(a, k);
    scatter(a, k);
  }
}

export interface HidingSpot {
  name: string;
  // The floor of the spot, as a rectangle, and the centre of it.
  x0: number; x1: number; z0: number; z1: number; x: number; z: number;
  exits: number;
  // Only a crouched body fits through the way in or out.
  crouch: boolean;
}

// Places a person can wait out of the main lanes, for the tests: the floor they stand on, and how many ways there are in.
export function arenaSpots(): HidingSpot[] {
  const out: HidingSpot[] = [];
  const base: Array<[string, number, number, number, number, number, boolean]> = [
    ['tower room', 22.9, 31.6, 22.9, 31.6, 3, false],
    ['tunnel', 21.4, 22.6, 3.3, 13.7, 2, true],
    ['container', 11.1, 12.9, 21.3, 26.7, 2, false],
    ['bay', 26.8, 31.6, -2.6, 2.6, 2, false],
    ['under deck', -7.2, 7.2, -7.2, 7.2, 4, false],
  ];
  for (let k = 0; k < 4; k++) {
    for (const [name, x0, x1, z0, z1, exits, crouch] of base) {
      if (name === 'under deck' && k > 0) continue;
      const [ax, az] = rot(k, x0, z0);
      const [bx, bz] = rot(k, x1, z1);
      const r = { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
      out.push({ name: `${name} ${k}`, ...r, x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, exits, crouch });
    }
  }
  return out;
}

export interface Route { spot: string; way: string; via: Array<[number, number]>; crouch: boolean }

// One walk in through each way into each spot, from out on the open floor to the middle of it, in the north-east frame turned `k` times.
export function arenaRoutes(): Route[] {
  const out: Route[] = [];
  const base: Array<[string, string, Array<[number, number]>, boolean]> = [
    ['tower room', 'west door', [[19, 24], [25, 24], [26, 27]], false],
    ['tower room', 'south door', [[26, 19], [26, 24.5], [26, 27]], false],
    ['tower room', 'crawl', [[28, 19], [28, 24.5], [27, 27]], true],
    ['tunnel', 'south mouth', [[22, 0.5], [22, 8]], true],
    ['tunnel', 'north mouth', [[22, 16.5], [22, 8]], true],
    ['container', 'south end', [[12, 18.5], [12, 24]], false],
    ['container', 'north end', [[12, 29.5], [12, 24]], false],
    ['bay', 'front door', [[23, 2], [28, 2], [29.5, 0]], false],
    ['bay', 'side door', [[30, -6.5], [30, -1.5], [29.5, 0]], false],
  ];
  for (let k = 0; k < 4; k++) {
    for (const [spot, way, via, crouch] of base) out.push({ spot: `${spot} ${k}`, way, via: via.map(([x, z]) => rot(k, x, z)), crouch });
  }
  for (let k = 0; k < 4; k++) out.push({ spot: 'under deck 0', way: `door ${k}`, via: ([[-4, 11], [-4, 4], [-2.5, -2.5]] as Array<[number, number]>).map(([x, z]) => rot(k, x, z)), crouch: false });
  return out;
}
