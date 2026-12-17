export interface Box {
  x0: number; y0: number; z0: number;
  x1: number; y1: number; z1: number;
  color: number;
  // A stair of a ramp: solid for physics, not drawn (the wedge is).
  ramp?: boolean;
}

export interface Ramp {
  // Footprint, and which way it rises: the high end is at `hi`.
  x0: number; z0: number; x1: number; z1: number;
  axis: 'x' | 'z';
  hiAt: number;
  yHi: number;
  color: number;
}

export interface Spawn { x: number; y: number; z: number; yaw: number }
export interface PickupDef { kind: 0 | 1; x: number; y: number; z: number }

export interface World {
  boxes: Box[];
  ramps: Ramp[];
  spawns: Spawn[];
  pickups: PickupDef[];
  half: number;
  query(minx: number, minz: number, maxx: number, maxz: number): Box[];
}

export const HALF = 32;
const CELL = 4;
const GRID_N = Math.ceil(((HALF + 2) * 2) / CELL);
const GRID_ORIGIN = -(HALF + 2);

export const PALETTE = {
  floor: 0x8d8777, wall: 0x8a90b4, wallTop: 0xa8aed0, concrete: 0xb9b3a4, crate: 0xd9823b, crateTeal: 0x3fae9d,
  deck: 0xc8cfe6, pillar: 0x7a6f8f, container: 0x4d7fa8, containerRed: 0xb8504a, rail: 0xe8c34d, ramp: 0xa7aed0,
};

function addCentered(boxes: Box[], cx: number, cz: number, w: number, d: number, h: number, color: number, y0 = 0): void {
  boxes.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0, y1: y0 + h, color });
}

function addRamp(world: { boxes: Box[]; ramps: Ramp[] }, ramp: Ramp): void {
  world.ramps.push(ramp);
  const n = 16;
  const lo = ramp.axis === 'z' ? (ramp.hiAt === ramp.z0 ? ramp.z1 : ramp.z0) : ramp.hiAt === ramp.x0 ? ramp.x1 : ramp.x0;
  const len = Math.abs(lo - ramp.hiAt);
  const sign = Math.sign(lo - ramp.hiAt);
  for (let i = 0; i < n; i++) {
    const a = ramp.hiAt + sign * (len * i) / n;
    const b = ramp.hiAt + sign * (len * (i + 1)) / n;
    const top = ramp.yHi * (1 - (i + 0.5) / n);
    const [s0, s1] = a < b ? [a, b] : [b, a];
    if (ramp.axis === 'z') world.boxes.push({ x0: ramp.x0, x1: ramp.x1, z0: s0, z1: s1, y0: 0, y1: top, color: ramp.color, ramp: true });
    else world.boxes.push({ x0: s0, x1: s1, z0: ramp.z0, z1: ramp.z1, y0: 0, y1: top, color: ramp.color, ramp: true });
  }
}

function perimeter(boxes: Box[]): void {
  const t = 1.5;
  const h = 7;
  const c = PALETTE.wall;
  boxes.push({ x0: -HALF - t, x1: HALF + t, z0: -HALF - t, z1: -HALF, y0: 0, y1: h, color: c });
  boxes.push({ x0: -HALF - t, x1: HALF + t, z0: HALF, z1: HALF + t, y0: 0, y1: h, color: c });
  boxes.push({ x0: -HALF - t, x1: -HALF, z0: -HALF, z1: HALF, y0: 0, y1: h, color: c });
  boxes.push({ x0: HALF, x1: HALF + t, z0: -HALF, z1: HALF, y0: 0, y1: h, color: c });
}

function deck(boxes: Box[]): void {
  boxes.push({ x0: -8, x1: 8, z0: -8, z1: 8, y0: 2.5, y1: 3.2, color: PALETTE.deck });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addCentered(boxes, sx * 7, sz * 7, 1.2, 1.2, 2.5, PALETTE.pillar);
  addCentered(boxes, 0, 0, 2, 2, 2.5, PALETTE.pillar);
  const r = PALETTE.rail;
  for (const s of [-1, 1]) {
    for (const [a, b] of [[-7.9, -2.2], [2.2, 7.9]]) {
      boxes.push({ x0: a, x1: b, z0: s * 7.7 - 0.15, z1: s * 7.7 + 0.15, y0: 3.2, y1: 4.25, color: r });
      boxes.push({ x0: s * 7.7 - 0.15, x1: s * 7.7 + 0.15, z0: a, z1: b, y0: 3.2, y1: 4.25, color: r });
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addCentered(boxes, sx * 3.8, sz * 3.8, 1.6, 1.6, 1.0, PALETTE.crate, 3.2);
  addCentered(boxes, 0, 0, 1.8, 1.8, 1.3, PALETTE.crateTeal, 3.2);
}

function cover(boxes: Box[]): void {
  for (const s of [-1, 1]) {
    addCentered(boxes, s * 22, 0, 1, 10, 1.4, PALETTE.concrete);
    addCentered(boxes, 0, s * 24, 10, 1, 1.4, PALETTE.concrete);
    addCentered(boxes, s * 26, s * 28, 8, 1, 1.4, PALETTE.concrete);
    addCentered(boxes, s * 29, s * 25, 1, 6, 1.4, PALETTE.concrete);
    addCentered(boxes, -s * 26, s * 28, 8, 1, 1.4, PALETTE.concrete);
    addCentered(boxes, -s * 29, s * 25, 1, 6, 1.4, PALETTE.concrete);
  }
  for (const [x, z] of [[14, 10], [-14, -10], [10, -14], [-10, 14], [24, -8], [-24, 8], [13, -24], [-13, 24]]) {
    addCentered(boxes, x, z, 1.8, 1.8, 1.0, PALETTE.crate);
  }
  addCentered(boxes, -16, -22, 6, 2.4, 2.6, PALETTE.container);
  addCentered(boxes, 16, 22, 6, 2.4, 2.6, PALETTE.containerRed);
  addCentered(boxes, 22, -20, 2.4, 6, 2.6, PALETTE.container);
  addCentered(boxes, -22, 20, 2.4, 6, 2.6, PALETTE.containerRed);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addCentered(boxes, sx * 13, sz * 13, 1.6, 1.6, 5, PALETTE.pillar);
  addCentered(boxes, -5, -19, 1.8, 1.8, 1.0, PALETTE.crate);
  addCentered(boxes, -5, -19, 1.2, 1.2, 1.0, PALETTE.crateTeal, 1.0);
  addCentered(boxes, 5, 19, 1.8, 1.8, 1.0, PALETTE.crate);
  addCentered(boxes, 5, 19, 1.2, 1.2, 1.0, PALETTE.crateTeal, 1.0);
}

function spawns(): Spawn[] {
  const pts: Array<[number, number, number]> = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pts.push([sx * 28, 0, sz * 9], [sx * 9, 0, sz * 28]);
  pts.push([-29, 0, 0], [29, 0, 0], [0, 0, -29], [0, 0, 29]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pts.push([sx * 6, 3.2, sz * 6]);
  return pts.map(([x, y, z]) => ({ x, y, z, yaw: Math.atan2(x, z) }));
}

function pickups(): PickupDef[] {
  const p: PickupDef[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push({ kind: 0, x: sx * 13, y: 0, z: sz * 5 });
  p.push({ kind: 0, x: 0, y: 3.2, z: 5.6 }, { kind: 0, x: 0, y: 3.2, z: -5.6 });
  p.push({ kind: 1, x: 0, y: 0, z: 21 }, { kind: 1, x: 0, y: 0, z: -21 }, { kind: 1, x: 26, y: 0, z: 0 }, { kind: 1, x: -26, y: 0, z: 0 });
  return p;
}

export function buildWorld(): World {
  const boxes: Box[] = [];
  const ramps: Ramp[] = [];
  perimeter(boxes);
  deck(boxes);
  cover(boxes);
  const acc = { boxes, ramps };
  const rc = PALETTE.ramp;
  addRamp(acc, { x0: -2, x1: 2, z0: 8, z1: 18, axis: 'z', hiAt: 8, yHi: 3.2, color: rc });
  addRamp(acc, { x0: -2, x1: 2, z0: -18, z1: -8, axis: 'z', hiAt: -8, yHi: 3.2, color: rc });
  addRamp(acc, { x0: 8, x1: 18, z0: -2, z1: 2, axis: 'x', hiAt: 8, yHi: 3.2, color: rc });
  addRamp(acc, { x0: -18, x1: -8, z0: -2, z1: 2, axis: 'x', hiAt: -8, yHi: 3.2, color: rc });

  const cells: number[][] = Array.from({ length: GRID_N * GRID_N }, () => []);
  const cellOf = (v: number): number => Math.min(GRID_N - 1, Math.max(0, Math.floor((v - GRID_ORIGIN) / CELL)));
  boxes.forEach((b, i) => {
    for (let cx = cellOf(b.x0); cx <= cellOf(b.x1); cx++) for (let cz = cellOf(b.z0); cz <= cellOf(b.z1); cz++) cells[cz * GRID_N + cx].push(i);
  });
  const stamp = new Int32Array(boxes.length);
  let tick = 0;
  const query = (minx: number, minz: number, maxx: number, maxz: number): Box[] => {
    tick++;
    const out: Box[] = [];
    for (let cx = cellOf(minx); cx <= cellOf(maxx); cx++) {
      for (let cz = cellOf(minz); cz <= cellOf(maxz); cz++) {
        for (const i of cells[cz * GRID_N + cx]) {
          if (stamp[i] !== tick) {
            stamp[i] = tick;
            out.push(boxes[i]);
          }
        }
      }
    }
    return out;
  };
  return { boxes, ramps, spawns: spawns(), pickups: pickups(), half: HALF, query };
}
