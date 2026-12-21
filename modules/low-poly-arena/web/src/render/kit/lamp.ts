import type { Parts } from './parts.ts';
import { faceBox, type Plane } from './wall.ts';

const DARK = 0x26231f;
const WARM = 0xffd9a0;

// A lamp on a short arm, with a lit lens and a hood; (dx, dz) is the way it points.
export function armLamp(p: Parts, x: number, y: number, z: number, dx: number, dz: number, bright = 2.6): void {
  p.metal.bar([x, y, z], [x + dx * 0.4, y + 0.12, z + dz * 0.4], 0.025, 0.025, 5, DARK);
  const lx = x + dx * 0.45;
  const lz = z + dz * 0.45;
  p.metal.block(lx - 0.16, y + 0.08, lz - 0.16, lx + 0.16, y + 0.2, lz + 0.16, DARK, 0.03);
  p.glow.box(lx - 0.12, y + 0.04, lz - 0.12, lx + 0.12, y + 0.08, lz + 0.12, WARM, bright);
}

// A lamp set flat in a wall: a housing with a lit panel in it, standing `deep` off the plane.
export function wallLamp(p: Parts, f: Plane, at: number, y: number, deep = 0.08, hex = WARM): void {
  faceBox(p.metal, f, at - 0.35, at + 0.35, y, y + 0.2, deep, 0x474d54);
  faceBox(p.glow, f, at - 0.25, at + 0.25, y + 0.03, y + 0.17, deep + 0.02, hex);
}
