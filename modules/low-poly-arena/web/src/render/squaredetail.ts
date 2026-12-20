import { Color } from 'three';
import { LAMPS } from '../survival/layout.ts';
import { HOUSES, LOFTS, LOFT_UNDER, LOFT_Y, BALCONY_SILLS, BALCONY_SILL_H, BAR, BAR_H, type House } from '../survival/squaremap.ts';
import { SQ_WALL_H } from '../survival/square.ts';
import type { GeoBuilder } from './geo.ts';
import { sign, signWidth } from './squaresigns.ts';
import type { Parts } from './stationmesh.ts';

export const FRAME = 0x3b2f27;

// Details are plain boxes: a bevel on every one would double the triangles of the street for no gain at this distance.
export const blk = (g: GeoBuilder, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: number, shade = 0): void => g.box(x0, y0, z0, x1, y1, z1, hex, shade);
const IRON = 0x2e3338;
const WARM = 0xe59a4a;
const BRICK = 0x6d3b30;
const PANE = 0x16202e;

// Only a few windows have a light behind them, and none of them is bright: a house that is lived in is the exception here.
// The street and the floor above each have their own few.
const LIT = [6, 6];
let litLeft = [...LIT];
export const resetLit = (): void => {
  litLeft = [...LIT];
};

// How far the upstairs windows stand above the ones on the street.
const STOREY = 2.95;

export interface Slab { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }

// What each building is painted: the plaster, the trim, and the colour its lettering is lit in.
export const LOOK: Record<string, { plaster: number; trim: number; letters: number; board: number; text: string }> = {
  inn: { plaster: 0xb5543f, trim: 0x3b2418, letters: 0xffd27a, board: 0x2c1b14, text: 'INN' },
  bakery: { plaster: 0xdcaa4e, trim: 0x5a3a1c, letters: 0xfff0c0, board: 0x6a3d22, text: 'BAKERY' },
  pharmacy: { plaster: 0x5f9488, trim: 0x1f3a36, letters: 0xb8ffd0, board: 0x16302c, text: 'CHEMIST' },
  workshop: { plaster: 0x7d8696, trim: 0x2a2f38, letters: 0xffb060, board: 0x20252c, text: 'WORKS' },
};

const CELLS = [0xc9a98a, 0xa7776a, 0xc7b184, 0x8e8a7a, 0xb98c62, 0x9c7f9a, 0x7e8f8a, 0xcf9d6f];
export const cellHash = (a: number, b: number): number => Math.abs(Math.floor(a * 12.9898 + b * 78.233) * 43758) % 997;
export const cellColor = (x: number, z: number, size = 6): number => CELLS[cellHash(Math.floor(x / size), Math.floor(z / size)) % CELLS.length];

export const houseAt = (x: number, z: number, pad = 0.4): House | undefined => HOUSES.find((h) => x > h.x0 - pad && x < h.x1 + pad && z > h.z0 - pad && z < h.z1 + pad);

// The top of an outer wall: each stretch is a different ruin, so no two neighbours share a skyline. Nothing here can be stood on.
export function frontageTop(p: Parts, b: Slab, rnd: () => number): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const from = alongX ? b.x0 : b.z0;
  const to = alongX ? b.x1 : b.z1;
  for (let a = from; a < to - 1; a += 6) {
    const end = Math.min(to, a + 6);
    const style = cellHash(alongX ? a : b.x0, alongX ? b.z0 : a) % 5;
    const col = cellColor(alongX ? a : b.x0, alongX ? b.z0 : a);
    const put = (u0: number, u1: number, y0: number, y1: number, hex: number): void => {
      const t = 0.14;
      if (alongX) blk(p.dull, u0, y0, b.z0 - t, u1, y1, b.z1 + t, hex, (rnd() - 0.5) * 0.15);
      else blk(p.dull, b.x0 - t, y0, u0, b.x1 + t, y1, u1, hex, (rnd() - 0.5) * 0.15);
    };
    const y = SQ_WALL_H;
    if (style === 0) {
      for (let i = 0; i < 4; i++) put(a + 0.4 + i * 0.7, end - 0.4 - i * 0.7, y + i * 0.55, y + (i + 1) * 0.55, 0x5a3a30);
    } else if (style === 1) {
      for (let u = a; u < end - 0.3; u += 0.5 + rnd() * 0.5) put(u, Math.min(end, u + 0.6 + rnd() * 0.6), y, y + 0.15 + rnd() * 1.5, col);
    } else if (style === 2) {
      put(a, end, y, y + 1.9, col);
      for (let u = a + 1; u < end - 1; u += 2.1) put(u, u + 0.9, y + 0.6, y + 1.6, 0x14110f);
      put(a + 3.4, end, y + 1.9, y + 2.6, col);
    } else if (style === 3) {
      put(a, end, y, y + 0.35, 0x7a6e5c);
      put(a + 1.2, a + 2.1, y + 0.35, y + 2.4, BRICK);
      put(a + 1.1, a + 2.2, y + 2.4, y + 2.6, 0x3a302a);
    } else put(a, a + 2.4, y, y + 1.1, col);
  }
}

// Rubble banked against a wall foot, kept shallow so it can be walked through without ever being a place to stand.
export function rubble(p: Parts, x: number, z: number, w: number, d: number, rnd: () => number): void {
  const n = Math.round(w * d * 5);
  for (let i = 0; i < n; i++) {
    const s = 0.12 + rnd() * 0.3;
    const px = x + (rnd() - 0.5) * w;
    const pz = z + (rnd() - 0.5) * d;
    const grey = new Color(0x8c8270).multiplyScalar(0.7 + rnd() * 0.5);
    blk(p.dull, px - s, 0, pz - s, px + s, s * (0.6 + rnd()), pz + s, grey.getHex());
  }
}

// Windows of every kind along a wall face: lit, shuttered, boarded, dark and broken, never the same twice running.
// A lit pane (the level is a shade: below zero darkens): a dim warm slab with a dirty bar across it and uneven brightness, never past what a lamp behind glass would give.
function pane(glow: GeoBuilder, dull: GeoBuilder, u0: number, u1: number, v0: number, v1: number, o: number, side: number, alongX: boolean, hex: number, level: number): void {
  const half = (v0 + v1) / 2;
  const lower = new Color(hex).multiplyScalar(0.55).getHex();
  if (alongX) {
    glow.box(u0, v0, o - 0.01, u1, half, o + 0.01, lower, level);
    glow.box(u0, half, o - 0.01, u1, v1, o + 0.01, hex, level * 0.7);
    blk(dull, u0, half - 0.025, o + side * 0.01, u1, half + 0.025, o + side * 0.03, 0x1a1612);
    blk(dull, (u0 + u1) / 2 - 0.025, v0, o + side * 0.01, (u0 + u1) / 2 + 0.025, v1, o + side * 0.03, 0x1a1612);
  } else {
    glow.box(o - 0.01, v0, u0, o + 0.01, half, u1, lower, level);
    glow.box(o - 0.01, half, u0, o + 0.01, v1, u1, hex, level * 0.7);
    blk(dull, o + side * 0.01, half - 0.025, u0, o + side * 0.03, half + 0.025, u1, 0x1a1612);
    blk(dull, o + side * 0.01, v0, (u0 + u1) / 2 - 0.025, o + side * 0.03, v1, (u0 + u1) / 2 + 0.025, 0x1a1612);
  }
}

// A wall face behind a shop sign, which covers the windows there.
const behindSign = (b: Slab, t: number): boolean => HOUSES.some((h) => {
  const x = h.x1 < 0 ? h.x1 : h.x0;
  return b.x0 - 0.3 < x && b.x1 + 0.3 > x && b.z1 - b.z0 > b.x1 - b.x0
    && Math.abs(t - (h.z0 + h.z1) / 2) < signWidth(LOOK[h.name].text, h.name === 'inn' ? 0.28 : 0.16) / 2 + 0.7;
});

export function openings(p: Parts, b: Slab, rnd: () => number, trim: number, floor: 0 | 1 = 0): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const from = (alongX ? b.x0 : b.z0) + 0.9;
  const to = (alongX ? b.x1 : b.z1) - 0.9;
  const mid = alongX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
  for (let t = from; t < to; t += 2.4 + rnd() * 1.3) {
    const kind = [0, 0, 0, 1, 1, 2, 3, 4][Math.floor(rnd() * 8)];
    const y0 = 1.35 + floor * STOREY + rnd() * 0.35;
    const y1 = y0 + 1.15 + rnd() * 0.4;
    if (floor === 1 && behindSign(b, t)) continue;
    for (const side of [-1, 1]) {
      const o = mid + side * 0.17;
      const w = 0.45 + rnd() * 0.1;
      const on = litLeft[floor] > 0 && rnd() < 0.18;
      const glass = -0.6 + rnd() * 0.35;
      if (on) litLeft[floor]--;
      // Shutters and boards stand proud of the pane by a hand, so that they never share a plane with it.
      const slab = (u0: number, u1: number, v0: number, v1: number, hex: number, lit = false, proud = 0): void => {
        const d0 = Math.min(o - 0.03, o + side * (0.03 + proud));
        const d1 = Math.max(o + 0.03, o + side * (0.03 + proud));
        if (alongX) {
          if (lit && on) pane(p.glow, p.dull, u0, u1, v0, v1, o + side * 0.005, side, true, hex, glass);
          else blk(p.dull, u0, v0, d0, u1, v1, d1, lit ? PANE : hex);
        } else if (lit && on) pane(p.glow, p.dull, u0, u1, v0, v1, o + side * 0.005, side, false, hex, glass);
        else blk(p.dull, d0, v0, u0, d1, v1, u1, lit ? PANE : hex);
      };
      slab(t - w - 0.1, t + w + 0.1, y0 - 0.1, y1 + 0.1, trim);
      if (kind <= 1) slab(t - w, t + w, y0, y1, WARM, true);
      else if (kind === 2) {
        slab(t - w, t + w, y0, y1, 0x1c2a40);
        slab(t - w, t - 0.02, y0, y1, WARM, true);
      }
      else if (kind === 3) {
        slab(t - w, t + w, y0, y1, 0x16202e);
        slab(t - w - 0.18, t - 0.02, y0 - 0.05, y1 + 0.05, 0x4c6a5a, false, 0.06);
        slab(t + 0.02, t + w + 0.18, y0 - 0.05, y1 + 0.05, 0x4c6a5a, false, 0.06);
        slab(t - 0.02, t + 0.02, y0 + 0.25, y1 - 0.25, WARM, true);
      } else if (kind === 4) {
        slab(t - w, t + w, y0, y1, 0x16202e);
        slab(t - w - 0.1, t + w + 0.1, y0 - 0.05, y1 + 0.05, 0x5e4630, false, 0.05);
        slab(t - w - 0.1, t + w + 0.1, (y0 + y1) / 2 - 0.03, (y0 + y1) / 2 + 0.03, 0x1c1410, false, 0.08);
      } else {
        slab(t - w, t + w, y0, y1, 0x1a2638);
        slab(t - w, t - 0.05, y0 + 0.4, y1, WARM, true);
      }
    }
  }
}

// Timber posts and a beam across a plaster wall, so the face has a rhythm rather than being one flat sheet.
export function timber(p: Parts, b: Slab, hex: number): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const from = alongX ? b.x0 : b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  const mid = alongX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
  for (const side of [-1, 1]) {
    const o = mid + side * 0.17;
    const lo = Math.min(o, o + side * 0.05);
    const hi = Math.max(o, o + side * 0.05);
    for (let u = from + 0.3; u < from + len - 0.2; u += 2.4) {
      if (alongX) blk(p.dull, u, 0.3, lo, u + 0.16, b.y1 - 0.1, hi, hex);
      else blk(p.dull, lo, 0.3, u, hi, b.y1 - 0.1, u + 0.16, hex);
    }
    if (alongX) blk(p.dull, from, 3.05, lo, from + len, 3.2, hi, hex);
    else blk(p.dull, lo, 3.05, from, hi, 3.2, from + len, hex);
  }
}

// Notices, a pipe and a stain on a wall face so nothing at eye height is a flat colour.
export function wallDressing(p: Parts, b: Slab, rnd: () => number): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  const from = alongX ? b.x0 : b.z0;
  const mid = alongX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
  const paper = [0x8d8570, 0x7c4c3c, 0x586a74, 0x8a7a44];
  const face = (u: number, y0: number, y1: number, w: number, hex: number, d: number, side: number): void => {
    const o = mid + side * (0.17 + d);
    if (alongX) blk(p.dull, u - w, y0, Math.min(o, o + side * 0.01), u + w, y1, Math.max(o, o + side * 0.01), hex);
    else blk(p.dull, Math.min(o, o + side * 0.01), y0, u - w, Math.max(o, o + side * 0.01), y1, u + w, hex);
  };
  for (let u = from + 1.0; u < from + len - 1.0; u += 1.6 + rnd() * 1.6) {
    const side = rnd() > 0.5 ? 1 : -1;
    const kind = Math.floor(rnd() * 4);
    if (kind === 0) for (let i = 0; i < 3; i++) {
      const y0 = 1.0 + rnd() * 0.6;
      const y1 = y0 + 0.5 + rnd() * 0.35;
      const w = 0.14 + rnd() * 0.1;
      face(u + (i - 1) * 0.55, y0, y1, w, paper[Math.floor(rnd() * 4)], 0, side);
      face(u + (i - 1) * 0.55, y1 - 0.05, y1, w * 0.4, 0x2a2824, 0.012, side);
      face(u + (i - 1) * 0.55 + w * 0.2, y0 + 0.1, y0 + 0.14, w * 0.6, 0x3a362e, 0.012, side);
    }
    else if (kind === 1) face(u, 0.25, 3.6, 0.05, 0x3a3f45, 0.06, side);
    else if (kind === 2) face(u, 0.25, 1.2, 0.9 + rnd() * 0.6, 0x2a2420, 0.0, side);
    else face(u, 2.9, 3.0, 0.7, 0x2a2f35, 0.12, side);
  }
}

// The inn upstairs: boards on posts, a rail round the balcony and the stair's own rail, all as visible as the walls.
export function inn(p: Parts): void {
  for (const l of LOFTS) {
    blk(p.dull, l[0], LOFT_UNDER, l[2], l[1], LOFT_Y, l[3], 0x9a8060);
    for (let x = l[0]; x < l[1] - 0.1; x += 0.6) p.dull.quad([x, LOFT_Y + 0.005, l[2]], [x, LOFT_Y + 0.005, l[3]], [x + 0.03, LOFT_Y + 0.005, l[3]], [x + 0.03, LOFT_Y + 0.005, l[2]], new Color(0x3a2c1e));
  }
  for (const [x0, x1, z0, z1] of BALCONY_SILLS) blk(p.dull, x0, LOFT_Y, z0, x1, LOFT_Y + BALCONY_SILL_H, z1, 0x3b2418);
  for (const x of [-26.25, -21.75]) blk(p.dull, x, 0, -15.5, x + 0.2, LOFT_UNDER, -15.3, 0x3b2418);
  // Lanterns under the gallery's edge, a bottle shelf on the east wall and a low bar in front of it.
  for (const x of [-25, -22.5, -20]) p.glow.box(x - 0.12, 1.75, -11.55, x + 0.12, 2.05, -11.35, 0xffb25c, 2.2);
  blk(p.dull, -17.7, 1.1, -15.2, -17.25, 1.17, -13.1, 0x4a3422);
  for (let z = -14.9; z < -13.1; z += 0.4) blk(p.dull, -17.65, 1.17, z, -17.4, 1.5, z + 0.16, [0x3f7a4a, 0x8a3a2a, 0x7a6a2a][Math.floor((z + 15) / 0.4) % 3]);
  blk(p.dull, BAR[0], 0, BAR[2], BAR[1], BAR_H, BAR[3], 0x5a3c24);
}

// An iron bowl on legs with a fire in it; the light and the sparks are the lamp's own.
export function brazier(p: Parts, x: number, z: number, y = 0.9): void {
  p.metal.bar([x, 0, z], [x, y - 0.25, z], 0.07, 0.07, 5, IRON);
  p.metal.bar([x, y - 0.3, z], [x, y, z], 0.14, 0.4, 8, IRON);
  p.glow.box(x - 0.2, y, z - 0.2, x + 0.2, y + 0.3, z + 0.2, 0xff9a40, 2.4);
  p.glow.box(x - 0.1, y + 0.3, z - 0.1, x + 0.1, y + 0.5, z + 0.1, 0xffd080, 2.6);
}

export function fires(p: Parts): void {
  for (const l of LAMPS) if (l.fire && l.y < 1.2) brazier(p, l.x, l.z, l.y);
}


// Wires slung across the street between the buildings.
export function wires(p: Parts): void {
  const span = (a: number[], b: number[]): void => {
    const sag = 0.5;
    let prev = a;
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const next = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
      p.metal.bar(prev, next, 0.012, 0.012, 3, 0x14181c, false);
      prev = next;
    }
  };
  span([-14.25, 4.3, -3], [14.25, 4.6, -4.5]);
  span([-14.25, 4.2, 9.5], [14.25, 4.4, 8.5]);
  span([-14.25, 4.2, -12], [14.25, 4.3, -13]);
  span([-18.75, 4.0, -12], [-14.25, 4.3, -12]);
}

// A shop sign above one wall of each building, lit from within so it reads across the street at night.
export function signs(p: Parts): void {
  for (const h of HOUSES) {
    const look = LOOK[h.name];
    const px = h.name === 'inn' ? 0.28 : 0.16;
    const onEast = h.x1 < 0;
    const cz = (h.z0 + h.z1) / 2;
    if (onEast) sign(p, look.text, h.x1 + 0.2, 3.2, cz, 'x', 1, px, look.letters, look.board);
    else sign(p, look.text, h.x0 - 0.2, 3.2, cz, 'x', -1, px, look.letters, look.board);
    if (signWidth(look.text, px) > h.z1 - h.z0) throw new Error(`sign for ${h.name} is wider than its wall`);
  }
  sign(p, 'DEPOT', 30.2, 3.2, -3, 'x', -1, 0.2, 0xffb060, 0x20252c);
  sign(p, 'TRAM', 8.25, 2.35, 9.04, 'z', 1, 0.11, 0xfff0c0, 0x5a1f18);
}

