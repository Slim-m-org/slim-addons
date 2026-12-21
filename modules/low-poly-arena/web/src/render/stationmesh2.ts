import type { World } from '../world.ts';
import { ROOF_Y, STATIONS, TRAPS, VENTS } from '../survival/layout.ts';
import { KIND, RAMPS } from '../survival/map.ts';
import { GROUND_RAMPS } from '../survival/town.ts';
import { wedge } from './mapmesh.ts';
import { chest, lever, straps, zone } from './night/furniture.ts';
import { IRON, type Parts, type Slab } from './night/kit.ts';
import { glowAt } from './night/props.ts';
import { crate } from './night/props.ts';
import { deck } from './night/surface.ts';

export { chest, lever, straps, zone };

const RAIL = 0xe8c34d;

// What the second storey and the fourth room added: the loft and its ramps, stacked crates, the roof hatches, the levers and the chest.
export function additions(p: Parts, world: World, rnd: () => number): void {
  for (const r of [...RAMPS, ...GROUND_RAMPS]) wedge(p.dull, r, KIND.ramp);
  for (const b of world.boxes) {
    if (b.hidden) continue;
    if (b.color === KIND.loft) loft(p, b);
    else if (b.color === KIND.rail) rail(p, b);
    else if (b.color === KIND.stack) stack(p, b, rnd);
  }
  for (const v of VENTS) hatch(p, v.hatch[0], v.hatch[1]);
  for (const s of STATIONS) {
    if (s.kind === 'crate') chest(p, s);
    else if (s.kind === 'trap') lever(p, s);
    else if (s.kind === 'plate') straps(p, s);
  }
  for (const t of TRAPS) zone(p, t);
}

// A loft: boards on a dark core, held up by iron posts along its open side.
function loft(p: Parts, b: Slab): void {
  deck(p, b, 0x6a5a46, 0x3e362e);
  for (let x = b.x0 + 0.6; x < b.x1; x += 1.8) p.metal.block(x - 0.08, 0, b.z1 - 0.02, x + 0.08, b.y0, b.z1 + 0.02, IRON, 0.02);
}

function rail(p: Parts, b: Slab): void {
  const alongX = b.x1 - b.x0 > b.z1 - b.z0;
  const len = alongX ? b.x1 - b.x0 : b.z1 - b.z0;
  const mid = alongX ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
  const posts = Math.max(2, Math.round(len / 1.1) + 1);
  for (let i = 0; i < posts; i++) {
    const c = (alongX ? b.x0 : b.z0) + (len * i) / (posts - 1);
    if (alongX) p.metal.block(c - 0.04, b.y0, mid - 0.04, c + 0.04, b.y1, mid + 0.04, RAIL, 0.01);
    else p.metal.block(mid - 0.04, b.y0, c - 0.04, mid + 0.04, b.y1, c + 0.04, RAIL, 0.01);
  }
  for (const y of [b.y1 - 0.06, b.y0 + 0.45]) {
    if (alongX) p.metal.block(b.x0, y, mid - 0.025, b.x1, y + 0.05, mid + 0.025, RAIL, 0.01);
    else p.metal.block(mid - 0.025, y, b.z0, mid + 0.025, y + 0.05, b.z1, RAIL, 0.01);
  }
}

// Two crates one on the other, stencilled with a pale lamp lit tag.
function stack(p: Parts, b: Slab, rnd: () => number): void {
  const rows = 2;
  const h = (b.y1 - b.y0) / rows;
  for (let r = 0; r < rows; r++) crate(p, b.x0 + r * 0.02, b.y0 + r * h, b.z0 + r * 0.02, b.x1 - r * 0.02, b.y0 + (r + 1) * h, b.z1 - r * 0.02, [0x6e7f8a, 0x7b8d98][(r + Math.floor(rnd() * 2)) % 2]);
  const cx = (b.x0 + b.x1) / 2;
  p.glow.box(cx - 0.1, b.y1 - 0.45, b.z1 + 0.02, cx + 0.1, b.y1 - 0.35, b.z1 + 0.035, 0x9fdcff, glowAt(0x9fdcff, 0.9));
}

// A hatch in the roof: a raised frame with slits that show a faint glow, so it is clear where they will come from.
function hatch(p: Parts, x: number, z: number): void {
  p.metal.block(x - 0.8, ROOF_Y + 0.02, z - 0.8, x + 0.8, ROOF_Y + 0.3, z + 0.8, 0x2a3138, 0.03);
  p.dull.block(x - 0.7, ROOF_Y + 0.3, z - 0.7, x + 0.7, ROOF_Y + 0.36, z + 0.7, 0x4d5964, 0.03);
  for (let i = -2; i <= 2; i++) p.glow.box(x - 0.6, ROOF_Y + 0.365, z + i * 0.24 - 0.03, x + 0.6, ROOF_Y + 0.38, z + i * 0.24 + 0.03, 0xd96aff, glowAt(0xd96aff, 0.85));
}
