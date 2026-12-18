import { addCentered, type Box } from './world.ts';
import { L1, SLAB, Y } from './yard.ts';

const box = (b: Box[], x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: number): void => {
  b.push({ x0, x1, z0, z1, y0, y1, color });
};

// How low the crawls are: a crouched body fits (1.2 m), a standing one does not.
export const CRAWL = 1.3;

// A bank of pipes on the west lane that a crouched body can crawl through, open at both ends.
function culvert(b: Box[]): void {
  box(b, -16.5, -9.5, -1.6, -0.7, SLAB, SLAB + 2.0, Y.pipe);
  box(b, -16.5, -9.5, 0.7, 1.6, SLAB, SLAB + 2.0, Y.pipe);
  box(b, -16.5, -9.5, -0.7, 0.7, SLAB + CRAWL, SLAB + 2.0, Y.pipe);
}

// The sump house in the north-west corner: a roofed room with two doors and a crawl, and a crate stair up to its roof.
function sumpHouse(b: Box[]): void {
  const WALL_TOP = SLAB + 2.5;
  const ROOF_TOP = SLAB + 2.8;
  const wall = (x0: number, x1: number, z0: number, z1: number, from = SLAB): void => box(b, x0, x1, z0, z1, from, WALL_TOP, Y.shed);
  box(b, -14.4, -14.0, -23.6, -21.9, SLAB, WALL_TOP, Y.shed);
  box(b, -14.4, -14.0, -21.9, -20.1, SLAB + 2.3, WALL_TOP, Y.shed);
  box(b, -14.4, -14.0, -20.1, -17.8, SLAB, WALL_TOP, Y.shed);
  wall(-23.6, -20.4, -18.0, -17.6);
  box(b, -20.4, -18.6, -18.0, -17.6, SLAB + 2.3, WALL_TOP, Y.shed);
  wall(-18.6, -17.2, -18.0, -17.6);
  box(b, -17.2, -15.8, -18.0, -17.6, SLAB + CRAWL, WALL_TOP, Y.shed);
  wall(-15.8, -14.0, -18.0, -17.6);
  box(b, -23.6, -14.0, -23.6, -17.6, WALL_TOP, ROOF_TOP, Y.deck);
  addCentered(b, -21.4, -22.2, 1.6, 1.6, 1.2, Y.crate, SLAB);
  addCentered(b, -21.4, -22.2, 1.0, 1.0, 1.2, Y.crate, SLAB + 1.2);
  addCentered(b, -17.4, -22.4, 1.2, 1.2, 1.2, Y.crate, SLAB);
  box(b, -21.8, -20.6, -17.6, -16.6, SLAB, SLAB + 1.2, Y.crate);
  box(b, -23.0, -21.8, -17.6, -16.6, SLAB, SLAB + 2.4, Y.crate);
}

// A one metre ledge along the east wall joining the bin catwalk to the loading bay roof, above the containers.
function ledge(b: Box[]): void {
  box(b, 22.5, 23.8, -15.5, -2, L1 - 0.3, L1, Y.deck);
}

export function sneaks(b: Box[]): void {
  culvert(b);
  sumpHouse(b);
  ledge(b);
}

export interface Route { spot: string; way: string; via: Array<[number, number]>; crouch: boolean }

// Walks in through each way into the culvert and the sump house, from out on the floor to the middle of it.
export const YARD_ROUTES: Route[] = [
  { spot: 'culvert', way: 'west mouth', via: [[-18, 0], [-13, 0]], crouch: true },
  { spot: 'culvert', way: 'east mouth', via: [[-8, 0], [-13, 0]], crouch: true },
  { spot: 'sump house', way: 'east door', via: [[-12, -17], [-12.4, -21], [-16, -21], [-19.5, -20.2]], crouch: false },
  { spot: 'sump house', way: 'south door', via: [[-19, -13], [-19.3, -16.3], [-19.5, -19], [-19.5, -20.2]], crouch: false },
  { spot: 'sump house', way: 'crawl', via: [[-12, -16.3], [-16.5, -16.3], [-16.5, -19.2], [-19.5, -20.2]], crouch: true },
];
