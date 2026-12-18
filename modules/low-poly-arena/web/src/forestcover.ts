import { addCentered, addRamp, type Box, type Ramp } from './world.ts';

// A dense stand of undergrowth: always drawn, walked through, and opaque to the eye but not to bullets.
export interface Thicket { x: number; y: number; z: number; r: number; h: number }

export const THICKET_R = 1.6;
export const THICKET_H = 1.55;
const BARK = 0x5d4631;
// Marks the solid parts of a hollow trunk, which is drawn as one log rather than box by box.
export const HOLLOW_BARK = 0x5d4632;
const STONE = 0x8a8b82;
const STONE_TOP = 0x797b73;
const TIMBER = 0x7d5f42;

export const TRENCH = { ax: -26, az: 30, bx: -8, bz: 20, depth: 2.3, spread: 2.4 };

// How far the ground drops at a point for the one trench; its mirror is added by the caller.
export function trenchDrop(x: number, z: number): number {
  const { ax, az, bx, bz, depth, spread } = TRENCH;
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
  return -depth * Math.exp(-((d / spread) ** 2));
}

export interface Site { x: number; z: number; r: number }
export const HOLLOWS = [{ x: 6, z: 34, alongX: true, stone: false }, { x: 46, z: 58, alongX: false, stone: false }, { x: -62, z: 30, alongX: true, stone: true }];
export const STAND = { x: -60, z: 8 };
export const BASTION = { x: 58, z: 12 };
// Ground around each is levelled, so a hollow's roof stays a crouch above its floor along the whole length.
export const COVER_PADS: Site[] = [...HOLLOWS.map((h) => ({ x: h.x, z: h.z, r: 4.6 })), { ...STAND, r: 9.6 }, { ...BASTION, r: 9.8 }];

interface Ctx { boxes: Box[]; ramps: Ramp[]; ground: (x: number, z: number) => number }

// A fallen trunk or a pair of boulders with a gap through it that only a crouched body fits.
function hollow(c: Ctx, x: number, z: number, alongX: boolean, stone: boolean): void {
  const g = c.ground(x, z);
  const len = 6.4;
  const side = stone ? STONE : HOLLOW_BARK;
  const top = stone ? STONE_TOP : HOLLOW_BARK;
  const put = (a: number, b: number, y0: number, y1: number, color: number): void => {
    const [w, d] = alongX ? [len, b - a] : [b - a, len];
    const [cx, cz] = alongX ? [x, z + (a + b) / 2] : [x + (a + b) / 2, z];
    addCentered(c.boxes, cx, cz, w, d, y1 - y0, color, y0);
    c.boxes[c.boxes.length - 1].hidden = false;
  };
  put(0.5, 1.08, g - 0.5, g + 2.0, side);
  put(-1.08, -0.5, g - 0.5, g + 2.0, side);
  put(-1.08, 1.08, g + 1.25, g + 2.0, top);
}

// A platform on posts with a log parapet, reached by a ramp.
function stand(c: Ctx, x: number, z: number, s: number): void {
  const g = c.ground(x, z);
  const deck = g + 2.6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addCentered(c.boxes, x + sx * 1.5, z + sz * 1.5, 0.3, 0.3, 3.1, BARK, g - 0.5);
  addCentered(c.boxes, x, z, 3.8, 3.8, 0.25, TIMBER, deck - 0.25);
  addCentered(c.boxes, x, z - s * 1.8, 3.8, 0.5, 0.9, TIMBER, deck);
  for (const sx of [-1, 1]) addCentered(c.boxes, x + sx * 1.8, z, 0.5, 3.1, 0.9, TIMBER, deck);
  for (const sx of [-1, 1]) addCentered(c.boxes, x + sx * 1.3, z + s * 1.8, 1.2, 0.5, 0.9, TIMBER, deck);
  const hi = z + s * 1.9;
  const lo = hi + s * 6.4;
  addRamp({ boxes: c.boxes, ramps: c.ramps }, { x0: x - 0.6, x1: x + 0.6, z0: Math.min(hi, lo), z1: Math.max(hi, lo), axis: 'z', hiAt: hi, yHi: deck, yLo: g, color: TIMBER });
}

// A ruined stone bastion: a chamber with two doors and a crawl, a roof to walk on, and a ramp up the back.
function bastion(c: Ctx, x: number, z: number, s: number): void {
  const g = c.ground(x, z);
  const roof = g + 2.3;
  const put = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color = STONE): void => {
    const [ax, bx] = [x + Math.min(x0 * s, x1 * s), x + Math.max(x0 * s, x1 * s)];
    const [az, bz] = [z + Math.min(z0 * s, z1 * s), z + Math.max(z0 * s, z1 * s)];
    addCentered(c.boxes, (ax + bx) / 2, (az + bz) / 2, bx - ax, bz - az, y1 - y0, color, y0);
    c.boxes[c.boxes.length - 1].hidden = false;
  };
  const low = g - 0.5;
  const ceil = g + 1.9;
  put(-3, -0.7, -2.5, -2, low, ceil);
  put(0.7, 3, -2.5, -2, low, ceil);
  put(-3, 3, 2, 2.5, low, ceil);
  put(-3, -2.5, -2, -0.5, g, ceil);
  put(-3, -2.5, 0.5, 2, g, ceil);
  put(-3, -2.5, -0.5, 0.5, g + 1.25, ceil);
  put(2.5, 3, -2, -0.7, low, ceil);
  put(2.5, 3, 0.7, 2, low, ceil);
  put(-3, 3, -2.5, 2.5, ceil, roof, STONE_TOP);
  put(-3, 3, -2.5, -2.1, roof, roof + 0.9, STONE_TOP);
  put(-3, -2.6, -2.1, 2.5, roof, roof + 0.9, STONE_TOP);
  put(2.6, 3, -2.1, 2.5, roof, roof + 0.9, STONE_TOP);
  put(-3, -1.0, 2.1, 2.5, roof, roof + 0.9, STONE_TOP);
  put(1.0, 3, 2.1, 2.5, roof, roof + 0.9, STONE_TOP);
  const hi = z + s * 2.5;
  const lo = hi + s * 6.5;
  addRamp({ boxes: c.boxes, ramps: c.ramps }, { x0: x - 1.0, x1: x + 1.0, z0: Math.min(hi, lo), z1: Math.max(hi, lo), axis: 'z', hiAt: hi, yHi: roof, yLo: g, color: STONE });
}

export function addCover(c: Ctx): void {
  for (const s of [1, -1]) {
    for (const h of HOLLOWS) hollow(c, h.x * s, h.z * s, h.alongX, h.stone);
    stand(c, STAND.x * s, STAND.z * s, s);
    bastion(c, BASTION.x * s, BASTION.z * s, s);
  }
}

// Thickets along both lips of the trench, round the hollows, and out in the open between the lookouts.
export function thicketSpots(): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const { ax, az, bx, bz } = TRENCH;
  const len = Math.hypot(bx - ax, bz - az);
  const [ux, uz] = [(bx - ax) / len, (bz - az) / len];
  for (let t = 1.5; t < len; t += 4.8) for (const side of [-1, 1]) out.push([ax + ux * t - uz * side * 2.9, az + uz * t + ux * side * 2.9]);
  for (const h of HOLLOWS) for (const e of [-1, 1]) out.push(h.alongX ? [h.x + e * 4.4, h.z + 3.9 * e] : [h.x + 3.9 * e, h.z + e * 4.4]);
  out.push([BASTION.x - 7.5, BASTION.z + 1], [BASTION.x + 6.8, BASTION.z - 4], [STAND.x + 5, STAND.z - 5], [STAND.x - 4.5, STAND.z + 4]);
  out.push([-4, 8], [14, 12], [-18, 52], [22, 44], [-36, 34], [36, 62], [-52, 56], [-8, 60], [10, 70], [-30, 70], [60, 40], [-76, 12], [-46, 12]);
  return out;
}

export function thicketBushes(t: Thicket, rnd: () => number): Array<{ x: number; z: number; s: number; turn: number; tone: number }> {
  const parts = [{ x: t.x, z: t.z, s: 1.9, turn: rnd() * 6.28, tone: 0.85 + rnd() * 0.3 }];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + rnd() * 0.6;
    parts.push({ x: t.x + Math.cos(a) * 0.85, z: t.z + Math.sin(a) * 0.85, s: 1.45, turn: rnd() * 6.28, tone: 0.85 + rnd() * 0.3 });
  }
  return parts;
}
