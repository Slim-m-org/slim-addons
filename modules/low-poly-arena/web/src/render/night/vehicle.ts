import { type BufferGeometry } from 'three';
import { GeoBuilder } from '../geo.ts';
import { IRON, STEEL } from './kit.ts';

export interface Vehicle { body: BufferGeometry; lamps: BufferGeometry }

const ORANGE = 0xd9822b;
const TRACK = 0x25282c;
const GLASS = 0x2b3a4a;
const WOOD = 0x7a5a38;
const BULB = 0xffb860;

// A vehicle turned to lie across the pad's x axis and set beside the pad ring, where nobody has to walk through it.
function stood(b: GeoBuilder, l: GeoBuilder, x: number, scale: number): Vehicle {
  const set = (g: BufferGeometry): BufferGeometry => g.rotateY(Math.PI / 2).scale(scale, scale, scale).translate(x, 0, 0);
  return { body: set(b.build()), lamps: set(l.build()) };
}

// The snow tractor that carries the survivors out of the station: a cab on tracks, lit at the front, parked across the pen end.
function sled(): Vehicle {
  const b = new GeoBuilder();
  const l = new GeoBuilder();
  const x = 0;
  b.block(x - 1.6, 0.42, -0.85, x + 1.6, 1.2, 0.85, ORANGE, 0.05);
  b.block(x - 0.2, 1.2, -0.75, x + 1.3, 1.95, 0.75, ORANGE, 0.05);
  b.block(x + 1.28, 1.3, -0.65, x + 1.34, 1.85, 0.65, GLASS, 0.01);
  b.block(x - 0.15, 1.3, -0.78, x + 1.2, 1.85, -0.72, GLASS, 0.01);
  b.block(x - 0.15, 1.3, 0.72, x + 1.2, 1.85, 0.78, GLASS, 0.01);
  b.block(x - 0.3, 1.95, -0.85, x + 1.4, 2.02, 0.85, IRON, 0.02);
  b.block(x - 1.7, 1.2, -0.95, x - 0.3, 1.26, 0.95, IRON, 0.02);
  for (const z of [-1.0, 1.0]) {
    b.block(x - 1.9, 0.08, z - 0.28, x + 1.9, 0.62, z + 0.28, TRACK, 0.07);
    for (let k = -3; k <= 3; k++) b.bar([x + k * 0.5, 0.35, z - 0.3], [x + k * 0.5, 0.35, z + 0.3], 0.2, 0.2, 8, 0x3a3f45);
  }
  b.block(x + 1.55, 0.3, -0.8, x + 1.8, 0.7, 0.8, STEEL, 0.03);
  for (const z of [-0.5, 0.5]) l.box(x + 1.6, 0.95, z - 0.17, x + 1.64, 1.1, z + 0.17, BULB);
  return stood(b, l, 2.45, 0.85);
}

// A rail handcar left beside the tram: boards on a frame, four wheels, a pump lever and a lantern on a post.
function handcar(): Vehicle {
  const b = new GeoBuilder();
  const l = new GeoBuilder();
  for (const z of [-0.9, 0.9]) {
    for (const x of [-0.82, 0.82]) {
      b.bar([x - 0.04, 0.3, z], [x + 0.04, 0.3, z], 0.3, 0.3, 12, 0x2a2d31);
      b.bar([x - 0.05, 0.3, z], [x + 0.05, 0.3, z], 0.1, 0.1, 6, STEEL);
    }
  }
  b.block(-0.95, 0.42, -1.4, -0.75, 0.6, 1.4, IRON, 0.02);
  b.block(0.75, 0.42, -1.4, 0.95, 0.6, 1.4, IRON, 0.02);
  for (let i = 0; i < 9; i++) b.block(-1.05, 0.6, -1.4 + i * 0.31, 1.05, 0.7, -1.4 + (i + 1) * 0.31 - 0.03, WOOD, 0.012, (i % 3) * 0.06 - 0.06);
  b.block(-0.1, 0.7, -0.3, 0.1, 1.05, 0.3, IRON, 0.02);
  b.bar([0, 1.0, 0], [0, 1.45, 0.9], 0.04, 0.04, 6, STEEL);
  b.bar([-0.35, 1.45, 0.9], [0.35, 1.45, 0.9], 0.04, 0.04, 6, IRON);
  b.bar([0.85, 0.7, -1.2], [0.85, 1.75, -1.2], 0.035, 0.03, 6, IRON);
  b.block(0.77, 1.75, -1.28, 0.93, 1.82, -1.12, IRON, 0.01);
  l.box(0.79, 1.5, -1.24, 0.91, 1.75, -1.1, BULB);
  return stood(b, l, -3.9, 1);
}

export const exitVehicle = (square: boolean): Vehicle => (square ? handcar() : sled());
