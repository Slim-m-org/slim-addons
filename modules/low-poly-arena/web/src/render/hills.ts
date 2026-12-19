import { Color, type BufferGeometry } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { GeoBuilder } from './geo.ts';
import type { Look } from './looks.ts';

// The country around a map: a ring of ground that rises into wooded slopes, bare rock and snow.
export interface Hills { land: BufferGeometry; height(x: number, z: number): number }

const SPOKES = 150;
const RINGS = 30;
const OUTER = 900;

// `open` leaves out the middle, for a map that brings its own ground.
export function buildHills(look: Look, open: boolean): Hills {
  const wave = (a: number, b: number, f: number, o: number): number => Math.sin(a * f + o) * Math.cos(b * f * 0.93 + o * 1.7);
  const ridged = (x: number, z: number): number => {
    let sum = 0;
    let amp = 1;
    let f = 0.0085;
    for (let i = 0; i < 5; i++) {
      const c = 0.8;
      const u = x * c - z * 0.6;
      const v = x * 0.6 + z * c;
      sum += (1 - Math.abs(wave(u + 13 * i, v - 9 * i, f, i * 1.9 + 0.6))) * amp;
      amp *= 0.5;
      f *= 2.05;
    }
    return sum / 1.94;
  };
  const height = (x: number, z: number): number => {
    const d = Math.hypot(x, z);
    const rise = Math.max(0, Math.min(1, (d - look.hillsFrom - 20) / 420));
    const roll = 2.2 * wave(x, z, 0.03, 0.4) * Math.min(1, Math.max(0, (d - look.hillsFrom) / 50));
    const peak = Math.max(0, ridged(x, z) - 0.36) * 1.56;
    return look.hillsLevel + roll + (rise * 22 + rise ** 1.25 * 250 * peak ** 1.7) * look.hillsTall;
  };

  const rnd = mulberry32(7);
  const g = new GeoBuilder();
  const meadow = new Color(look.snow ? 0xdce5f2 : 0x6d8a48);
  const wood = new Color(look.snow ? 0x2a3a40 : 0x35502f);
  const rock = new Color(look.snow ? 0x4f5663 : 0x6f7076);
  const snow = new Color(0xf4f6fb);
  const at = (r: number, s: number): number[] => {
    const a = ((s % SPOKES) / SPOKES) * Math.PI * 2 + (r & 1 ? Math.PI / SPOKES : 0);
    const d = look.hillsFrom + (OUTER - look.hillsFrom) * (r / RINGS) ** 1.45;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    return [x, height(x, z), z];
  };
  const paint = (a: number[], b: number[], c: number[]): Color => {
    const y = (a[1] + b[1] + c[1]) / 3 - look.hillsLevel;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const ny = Math.abs(uz * vx - ux * vz) / (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) || 1);
    const col = meadow.clone().lerp(wood, Math.min(1, Math.max(0, (y - 2) / 12 + (rnd() - 0.5) * 0.5)));
    if (y > 70 + rnd() * 30 || ny < 0.6) col.lerp(rock, 0.9);
    if (y > 92 + rnd() * 26 && ny > 0.36) col.copy(snow);
    return col.multiplyScalar(0.9 + rnd() * 0.2);
  };
  g.inside = [0, -1e5, 0];
  const mid = new Color(look.snow ? 0xdce5f2 : 0x728c4c);
  if (!open) for (let s = 0; s < SPOKES; s++) g.tri(at(0, s), at(0, s + 1), [0, look.hillsLevel, 0], mid);
  for (let r = 0; r < RINGS; r++) {
    for (let s = 0; s < SPOKES; s++) {
      const odd = r & 1;
      const a = at(r, s);
      const b = at(r, s + 1);
      const c = at(r + 1, s);
      const d = at(r + 1, s + 1);
      if (odd) {
        g.tri(a, b, d, paint(a, b, d));
        g.tri(a, d, c, paint(a, d, c));
      } else {
        g.tri(a, b, c, paint(a, b, c));
        g.tri(b, d, c, paint(b, d, c));
      }
    }
  }
  return { land: g.build(), height };
}
