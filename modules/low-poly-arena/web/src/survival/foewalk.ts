import { STEP_H } from '../consts.ts';
import { overlapping, stepBody, supportBelow } from '../physics.ts';
import { TAU, wrapAngle } from '../util.ts';
import type { World } from '../world.ts';
import type { Field } from './flow.ts';
import { stepDown } from './flow.ts';
import type { GateView, StationNav } from './nav.ts';
import { nodeAt } from './nav.ts';
import type { Foe, FoeCtx } from './foeai.ts';
import { ST_DYING } from './foes.ts';

const TURN = 9;
const LOOK = 12;
// With open floor to the goal within this distance a foe leaves the grid and runs straight at it.
const OPEN_RUN = 14;
const STRAIGHT = -2;
// How much wider than its body a line has to be open, so a foe rounds a corner and does not scrape along it.
const ROOM = 0.15;
// Seconds over which a change of heading is spread, so being jostled does not show as a twitch.
const SMOOTH = 0.12;
const ARRIVE = 0.4;
const STUCK_WINDOW = 0.5;
const STUCK_MOVE = 0.1;
// Seconds of being stuck after which a foe is lifted on to the next node of its route.
const LIFT_AFTER = 3;
const SEPARATE = 1.0;
const ASIDE = 0.35;
// A step up bigger than this, close by, is jumped rather than walked at.
const HOP_RISE = 0.3;
const HOP_NEAR = 1.8;
// How far below the feet a floor still counts as under them, so a gap in a floor is not walked at.
const FLOOR_DEPTH = 0.5;

export const dist2 = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);

// Whether a body could walk the straight line between two spots: it follows the floor from step to step as the body would, so the side of a stair stops it and a ramp does not.
export function clear(w: World, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, room = 0): boolean {
  const d = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(1, Math.ceil(d / 0.4));
  let y = y0;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const x = x0 + (x1 - x0) * k;
    const z = z0 + (z1 - z0) * k;
    if (overlapping(w, x, y + STEP_H, z, 1.1, -room)) return false;
    y = supportBelow(w, x, y + STEP_H, z, STEP_H + FLOOR_DEPTH);
    if (y === -Infinity) return false;
  }
  return Math.abs(y - y1) < STEP_H;
}

// The point to steer for: the furthest node along the way down the field that can be walked to in a straight line, so a route is cut across rooms and not round every grid corner.
interface Aim { x: number; y: number; z: number; cost: number }

function pickAim(f: Foe, c: FoeCtx, field: Field, gates: GateView | null, tx: number, tz: number, ty: number): Aim {
  const b = f.body;
  const nav: StationNav = c.nav;
  const chain: number[] = [];
  let at = nodeAt(nav, b.x, b.z, b.y);
  for (let i = 0; i < LOOK && at >= 0; i++) {
    const next = stepDown(nav, field, at, gates);
    if (next < 0) break;
    chain.push(next);
    at = next;
  }
  for (const room of [ROOM, 0]) {
    for (let i = chain.length - 1; i >= 0; i--) {
      const n = nav.nodes[chain[i]];
      if (Math.abs(n.y - b.y) <= 0.9 && clear(c.world, b.x, b.y, b.z, n.x, n.y, n.z, room)) {
        return { x: n.x, y: n.y, z: n.z, cost: field.cost[chain[i]] };
      }
    }
  }
  const first = chain.length ? nav.nodes[chain[0]] : null;
  return first ? { x: first.x, y: first.y, z: first.z, cost: field.cost[chain[0]] } : { x: tx, y: ty, z: tz, cost: 0 };
}

// Two ways round that cost about the same would have a foe turn back and forth, so it keeps its aim until it gets there unless the new one is clearly shorter.
const SWITCH_GAIN = 1.5;
const AIM_PATIENCE = 2;

function choose(f: Foe, c: FoeCtx, field: Field, tx: number, tz: number, ty: number, reached: boolean): void {
  const b = f.body;
  if (Math.abs(ty - b.y) < 1.2 && dist2(b.x, b.z, tx, tz) < OPEN_RUN && clear(c.world, b.x, b.y, b.z, tx, ty, tz, ROOM)) {
    f.aimGoal = STRAIGHT;
    f.aimCost = 0;
    return;
  }
  const cand = pickAim(f, c, field, field.shut ? null : c.gates, tx, tz, ty);
  const keep = !reached && f.aimGoal === field.goal && f.aimAge < AIM_PATIENCE && cand.cost > f.aimCost - SWITCH_GAIN && f.aimCost > 0;
  if (keep) return;
  f.aimX = cand.x;
  f.aimY = cand.y;
  f.aimZ = cand.z;
  f.aimCost = cand.cost;
  f.aimGoal = field.goal;
  f.aimAge = 0;
}

// Heads for a spot along the field's way down, giving way to a foe that is nearer the goal and pushing off the rest. Returns the distance left.
export function walkTo(f: Foe, c: FoeCtx, tx: number, tz: number, dt: number, share: number, ty = f.body.y): number {
  const b = f.body;
  const left = dist2(b.x, b.z, tx, tz);
  const field = c.fieldTo(f, tx, tz, ty);
  f.replan -= dt;
  f.aimAge += dt;
  const atAim = dist2(b.x, b.z, f.aimX, f.aimZ) < ARRIVE;
  if (f.replan <= 0 || atAim || (f.aimX === 0 && f.aimZ === 0)) {
    f.replan = 0.2 + c.rnd() * 0.1;
    choose(f, c, field, tx, tz, ty, atAim);
  }
  if (f.aimGoal === STRAIGHT) {
    f.aimX = tx;
    f.aimY = ty;
    f.aimZ = tz;
  }
  let hx = f.aimX - b.x;
  let hz = f.aimZ - b.z;
  const hl = Math.hypot(hx, hz) || 1;
  hx /= hl;
  hz /= hl;
  let pace = share;
  if (f.squeeze <= 0) {
    let px = 0;
    let pz = 0;
    for (const o of c.foes) {
      if (o === f || o.state === ST_DYING) continue;
      const d = dist2(b.x, b.z, o.body.x, o.body.z);
      if (d >= SEPARATE || d < 0.001) continue;
      const w = ((SEPARATE - d) / SEPARATE) * 1.4;
      px += ((b.x - o.body.x) / d) * w;
      pz += ((b.z - o.body.z) / d) * w;
      const ahead = (o.body.x - b.x) * hx + (o.body.z - b.z) * hz > 0;
      if (ahead && dist2(o.body.x, o.body.z, tx, tz) < left && d < 0.8) pace *= 0.55;
    }
    // Mostly pushed aside: a push back against the way it is going would have it turn round and back again.
    const against = Math.min(0, px * hx + pz * hz) * 0.8;
    const sx = px - hx * against;
    const sz = pz - hz * against;
    // In a doorway there is no aside: shoved into the jamb, two of them would stand there.
    const sl = Math.hypot(sx, sz);
    if (sl > 0.05 && !overlapping(c.world, b.x + (sx / sl) * ASIDE, b.y + STEP_H, b.z + (sz / sl) * ASIDE, 1.1)) {
      hx += sx;
      hz += sz;
    }
  } else f.squeeze -= dt;
  if (f.nudge > 0) {
    f.nudge -= dt;
    const k = f.id % 2 ? 1 : -1;
    hx += -hz * k * 0.9;
    hz += hx * k * 0.9;
  }
  const size = Math.hypot(hx, hz) || 1;
  const k = f.headX === 0 && f.headZ === 0 ? 1 : 1 - Math.exp(-dt / SMOOTH);
  f.headX += (hx / size - f.headX) * k;
  f.headZ += (hz / size - f.headZ) * k;
  steer(f, c.world, Math.atan2(-f.headX, -f.headZ), pace, dt, f.aimY - f.body.y > HOP_RISE && hl < HOP_NEAR);
  watchStuck(f, c, dt, share, left);
  return left;
}

function steer(f: Foe, world: World, want: number, share: number, dt: number, hop: boolean): void {
  f.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, wrapAngle(want - f.yaw)));
  const align = Math.max(0, Math.cos(wrapAngle(want - f.yaw)));
  const b = f.body;
  const x = b.x;
  const z = b.z;
  stepBody(world, b, { fwd: share * align, side: 0, yaw: f.yaw, jump: hop, sprint: false, crouch: false }, dt);
  f.phase = (f.phase + Math.hypot(b.x - x, b.z - z) * 1.6) % TAU;
}

// A foe that goes nowhere for half a second is pushed sideways and stops giving way; after three seconds it is lifted on to the next node.
function watchStuck(f: Foe, c: FoeCtx, dt: number, share: number, left: number): void {
  const b = f.body;
  f.stuckAt += dt;
  if (f.stuckAt < STUCK_WINDOW) return;
  const stuck = share > 0.05 && dist2(b.x, b.z, f.stuckX, f.stuckZ) < STUCK_MOVE && left > ARRIVE;
  f.lost = stuck ? f.lost + f.stuckAt : 0;
  if (stuck) {
    f.replan = 0;
    f.nudge = 0.5;
    f.squeeze = 1.2;
    if (f.lost >= LIFT_AFTER) lift(f, c);
  }
  f.stuckAt = 0;
  f.stuckX = b.x;
  f.stuckZ = b.z;
}

function lift(f: Foe, c: FoeCtx): void {
  const here = nodeAt(c.nav, f.body.x, f.body.z, f.body.y);
  const next = c.nav.nodes[here]?.links.map((j) => c.nav.nodes[j]).sort((p, q) => dist2(p.x, p.z, f.aimX, f.aimZ) - dist2(q.x, q.z, f.aimX, f.aimZ))[0];
  if (!next) return;
  f.body.x = next.x;
  f.body.z = next.z;
  f.body.y = next.y;
  f.lost = 0;
}
