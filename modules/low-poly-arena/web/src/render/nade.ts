import type { BufferGeometry } from 'three';
import { GeoBuilder } from './geo.ts';

const BODY = 0x55623f;
const BAND = 0x3a4430;
const STEEL = 0x8b939d;
const DARK = 0x2a2e34;

export interface NadeParts { body: BufferGeometry; lever: BufferGeometry; pin: BufferGeometry }

// A fragmentation grenade, about eleven centimetres tall, lying along y with its origin at the middle of the body.
export function nadeParts(): NadeParts {
  const b = new GeoBuilder();
  b.bar([0, -0.052, 0], [0, 0.05, 0], 0.036, 0.036, 10, BODY);
  for (const y of [-0.03, -0.004, 0.022]) b.bar([0, y, 0], [0, y + 0.012, 0], 0.0375, 0.0375, 10, BAND, false);
  b.bar([0, -0.052, 0], [0, -0.062, 0], 0.024, 0.024, 8, DARK);
  b.bar([0, 0.05, 0], [0, 0.066, 0], 0.02, 0.02, 8, STEEL);
  b.block(-0.012, 0.066, -0.016, 0.026, 0.078, 0.016, DARK, 0.004);
  const lever = new GeoBuilder();
  lever.block(0.02, -0.04, -0.014, 0.034, 0.078, 0.014, STEEL, 0.004);
  lever.block(0.0, 0.07, -0.014, 0.034, 0.082, 0.014, STEEL, 0.004);
  const pin = new GeoBuilder();
  pin.bar([-0.02, 0.07, 0.012], [-0.02, 0.07, -0.03], 0.004, 0.004, 5, STEEL);
  pin.bar([-0.02, 0.07, -0.03], [-0.02, 0.07, -0.03], 0.013, 0.013, 8, STEEL, false);
  pin.block(-0.024, 0.06, -0.044, -0.016, 0.08, -0.03, STEEL, 0.002);
  return { body: b.build(), lever: lever.build(), pin: pin.build() };
}
