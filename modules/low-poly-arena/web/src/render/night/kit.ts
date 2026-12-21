import { Color } from 'three';
import { DEFAULT_EDGE_LIFT, setEdgeLift, type GeoBuilder } from '../geo.ts';
import { LOOKS, finishOf, type Finish } from '../looks.ts';

// The three merged meshes of a map: lit by the sun and lamps, shiny, and self-lit.
export interface Parts { dull: GeoBuilder; metal: GeoBuilder; glow: GeoBuilder }
export type Slab = { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; color: number };
export type Rect4 = readonly [number, number, number, number];

// What a night map's Look asks of its surfaces: the painter does the grime and the contact shade, so a builder only adds the variation the Look allows.
export interface Style {
  finish: Required<Finish>;
  // A seeded shade for one block, in the range the Look's tint allows.
  jitter(rnd: () => number): number;
  // A colour dimmed by the Look's own darkening, for the faces that grime does not reach.
  tone(hex: number, k: number): Color;
}

export function styleOf(mapId: number): Style {
  const finish = finishOf(LOOKS[mapId]);
  return {
    finish,
    jitter: (rnd) => (rnd() - 0.5) * 3 * finish.tint,
    tone: (hex, k) => new Color(hex).multiplyScalar(1 + k),
  };
}

// Brightest a self-lit face may be before the bloom turns it into a white square: the glow material multiplies by this much.
export const GLOW_GAIN = 2.2;
export const LAMP_WARM = 0xffc477;
export const LAMP_COLD = 0xcfe4ff;
export const IRON = 0x2e3338;
export const STEEL = 0x6d7782;
export const SNOW = 0xe8eef8;

// A box given by two corners in a frame turned by `yaw` about (cx, cz): u runs along the frame, v across it.
export function turned(cx: number, cz: number, yaw: number): (u: number, v: number) => [number, number] {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return (u, v) => [cx + u * c + v * s, cz - u * s + v * c];
}

type Side = 'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1';
const TONE: Record<Side, number> = { y1: 0.12, y0: -0.3, z1: 0, z0: -0.05, x1: 0.04, x0: -0.1 };

// A box without the faces named in `skip`: against a wall, the one touching it is never seen.
export function shell(g: GeoBuilder, c: [number, number, number, number, number, number], hex: number, skip: Side[] = [], shade = 0): void {
  const [x0, y0, z0, x1, y1, z1] = c;
  const keep = g.inside;
  g.inside = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const base = new Color(hex);
  const face: Record<Side, number[][]> = {
    y1: [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], y0: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
    z1: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], z0: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
    x1: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], x0: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
  };
  for (const s of Object.keys(face) as Side[]) if (!skip.includes(s)) g.quad(face[s][0], face[s][1], face[s][2], face[s][3], base.clone().multiplyScalar(1 + shade + TONE[s]));
  g.inside = keep;
}

// A colour scaled so that its brightest channel comes out at `peak` once the glow material's gain is applied.
export function lit(hex: number, peak: number): number {
  const c = new Color(hex);
  return c.multiplyScalar(peak / (Math.max(c.r, c.g, c.b) * GLOW_GAIN)).getHex();
}

// Geometry built outside buildMap takes the map's edge lift, so a door or a plank shades like the walls round it.
export function mapEdge<T>(mapId: number, build: () => T): T {
  setEdgeLift(finishOf(LOOKS[mapId]).wear);
  try {
    return build();
  } finally {
    setEdgeLift(DEFAULT_EDGE_LIFT);
  }
}
