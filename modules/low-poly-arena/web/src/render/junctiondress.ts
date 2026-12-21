import { SHED, SIGNAL_BOX, STATION, UP } from '../bomb/junction.ts';
import type { Parts } from './kit/parts.ts';
import { wallLamp } from './kit/lamp.ts';
import type { Plane } from './kit/wall.ts';
import { ledge, panel } from './junctiontown.ts';

const T = 0.15;
const CANOPY = 0x3c4a44;
const COOL = 0xdfe8ff;

// The inner face of one wall of a rectangle, looking into the room.
const inner = (r: { x0: number; x1: number; z0: number; z1: number }, side: 'x0' | 'x1' | 'z0' | 'z1'): Plane => {
  if (side === 'x0') return { axis: 'x', at: r.x0 + T, out: 1 };
  if (side === 'x1') return { axis: 'x', at: r.x1 - T, out: -1 };
  return side === 'z0' ? { axis: 'z', at: r.z0 + T, out: 1 } : { axis: 'z', at: r.z1 - T, out: -1 };
};

// The platform canopy along the station's track side: a green iron roof with lamps under it, too high for anyone to touch.
function canopy(p: Parts): void {
  const r = STATION;
  const y = UP + 2.92;
  p.metal.box(r.x0 + 1, y, r.z0 - 2.7, r.x1 - 1, y + 0.16, r.z0 - 0.15, CANOPY);
  p.metal.box(r.x0 + 1, y - 0.08, r.z0 - 2.75, r.x1 - 1, y + 0.02, r.z0 - 2.6, 0x2c3530);
  for (let x = r.x0 + 2; x < r.x1 - 1; x += 4) {
    p.glow.box(x + 0.6, y - 0.03, r.z0 - 2, x + 2.4, y, r.z0 - 1.85, COOL, 1.6);
  }
  const f: Plane = { axis: 'z', at: r.z0 - T, out: -1 };
  panel(p.dull, f, -8, -2, UP + 1.7, UP + 2.3, 0.02, 0x1f3b33);
  panel(p.dull, f, -7.8, -2.2, UP + 1.75, UP + 2.25, 0.03, 0xe9e2cc);
  for (let x = -7.4; x < -2.5; x += 0.62) panel(p.dull, f, x, x + 0.4, UP + 1.87, UP + 2.13, 0.04, 0x1f3b33);
}

// Lamps inside the buildings, so no room is dark at noon.
function lamps(p: Parts): void {
  const st = STATION;
  for (const x of [-7.5, 3]) wallLamp(p, inner(st, 'z1'), x, 2.3);
  for (const x of [-8, 7]) wallLamp(p, { axis: 'z', at: st.z0, out: 1 }, x, 2.3);
  for (const x of [-12, 4]) wallLamp(p, inner(st, 'z1'), x, UP + 2.4);
  wallLamp(p, inner(st, 'z0'), -5, UP + 2.4);
  const sb = SIGNAL_BOX;
  wallLamp(p, inner(sb, 'z1'), -31, 2.3);
  wallLamp(p, inner(sb, 'z0'), -33, 2.3);
  wallLamp(p, inner(sb, 'z0'), -31, UP + 2.3);
  wallLamp(p, inner(sb, 'x1'), -40, UP + 2.3);
  const sh = SHED;
  for (const x of [46, 52, 60, 66]) wallLamp(p, inner(sh, 'z1'), x, 5.6, 0.08, COOL);
  for (const x of [50, 62]) wallLamp(p, inner(sh, 'z0'), x, 5.6, 0.08, COOL);
  wallLamp(p, inner(sh, 'x1'), -50, 5.6, 0.08, COOL);
  for (let x = sh.x0 + 3; x < sh.x1; x += 6) p.glow.box(x - 0.9, 6.62, -51, x + 0.9, 6.7, -49, COOL, 1.2);
  wallLamp(p, { axis: 'x', at: 48 + T, out: 1 }, -42, 2.2);
}

// A stone band where each upper floor sits on the walls, and a cornice under each roof.
function bands(p: Parts): void {
  for (const r of [STATION, SIGNAL_BOX]) {
    const top = r === STATION ? UP + 3.5 : UP + 3.3;
    for (const f of [{ axis: 'z' as const, at: r.z0 - T, out: -1 as const, a: [r.x0, r.x1] }, { axis: 'z' as const, at: r.z1 + T, out: 1 as const, a: [r.x0, r.x1] }, { axis: 'x' as const, at: r.x0 - T, out: -1 as const, a: [r.z0, r.z1] }, { axis: 'x' as const, at: r.x1 + T, out: 1 as const, a: [r.z0, r.z1] }]) {
      ledge(p.dull, f, f.a[0] - T, f.a[1] + T, UP - 0.12, UP + 0.02, 0.045, 0xb3a993);
      ledge(p.dull, f, f.a[0] - T, f.a[1] + T, top - 0.36, top - 0.3, 0.045, 0xb3a993);
    }
  }
}

export function junctionDress(p: Parts): void {
  canopy(p);
  lamps(p);
  bands(p);
}
