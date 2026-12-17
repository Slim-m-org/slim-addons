import { lineOfSight } from '../combat.ts';
import { newBody, stepBody, type Body } from '../physics.ts';
import { TAU, wrapAngle } from '../util.ts';
import type { World } from '../world.ts';
import { FOES, KIND_BOSS, KIND_CASTER, ST_CAST, ST_CHASE, ST_CLIMB, ST_DYING, ST_STRIKE, ST_TEAR, ST_WALK, ST_WINDUP } from './foes.ts';
import { bossBrain, skirmish, stepCast } from './casting.ts';
import { insideOf, OPENINGS, waitSpot } from './layout.ts';
import { findRoute, nodeAt, type GateView, type StationNav } from './nav.ts';

export interface Foe {
  id: number;
  kind: number;
  body: Body;
  yaw: number;
  hp: number;
  max: number;
  // A share of the player's walking speed, already grown for the wave.
  speed: number;
  state: number;
  t: number;
  op: number;
  rank: number;
  seq: number;
  path: number[];
  pathIdx: number;
  replan: number;
  target: number;
  phase: number;
  stuckAt: number;
  stuckX: number;
  stuckZ: number;
  nudge: number;
  from: [number, number];
  // Which telegraphed attack is under way, the wait before the next one, and whether its aim has been fixed.
  cast: number;
  cd: number;
  locked: boolean;
  calls: number;
  // Whole seconds spent pushing against something without getting anywhere.
  lost: number;
}

export interface Target { slot: number; x: number; y: number; z: number }

export interface FoeCtx {
  world: World;
  nav: StationNav;
  gates: GateView;
  boards: number[];
  targets: Target[];
  foes: Foe[];
  rnd: () => number;
  // How much of its pace a foe keeps, below one while the team has a Thaw Bell.
  slow: number;
  wave: number;
  strike(f: Foe, t: Target, mul?: number): void;
  summon(f: Foe, kind: number, n: number): void;
  room(): number;
  boardOff(op: number): void;
}

const ARRIVE = 0.4;
const TURN = 9;

export function makeFoe(id: number, kind: number, x: number, z: number, hp: number, speed: number, op: number, seq: number): Foe {
  return {
    id, kind, body: newBody(x, 0, z), yaw: 0, hp, max: hp, speed, state: ST_WALK, t: 0, op, rank: 0, seq, path: [], pathIdx: 0, replan: 0, target: -1, phase: 0,
    stuckAt: 0, stuckX: x, stuckZ: z, nudge: 0, from: [x, z], cast: 0, cd: 1.5, locked: false, calls: 0, lost: 0,
  };
}

export const dist2 = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);

// Heads for a spot along the nav graph, pushing off neighbours so that a crowd spreads out. Returns the distance left.
export function walkTo(f: Foe, c: FoeCtx, tx: number, tz: number, dt: number, share: number): number {
  const b = f.body;
  const left = dist2(b.x, b.z, tx, tz);
  f.replan -= dt;
  if (f.replan <= 0 || f.path.length === 0) {
    f.replan = 0.5 + c.rnd() * 0.4;
    f.path = left > 1.6 ? findRoute(c.nav, nodeAt(c.nav, b.x, b.z), nodeAt(c.nav, tx, tz), c.gates) : [];
    f.pathIdx = 0;
  }
  while (f.pathIdx < f.path.length) {
    const n = c.nav.nodes[f.path[f.pathIdx]];
    if (dist2(n.x, n.z, b.x, b.z) < 0.55 || (f.pathIdx === f.path.length - 1 && left < 1.6)) f.pathIdx++;
    else break;
  }
  let gx = tx;
  let gz = tz;
  if (f.pathIdx < f.path.length) {
    const n = c.nav.nodes[f.path[f.pathIdx]];
    gx = n.x;
    gz = n.z;
  }
  let hx = gx - b.x;
  let hz = gz - b.z;
  const hl = Math.hypot(hx, hz) || 1;
  hx /= hl;
  hz /= hl;
  for (const o of c.foes) {
    if (o === f || o.state === ST_DYING) continue;
    const d = dist2(b.x, b.z, o.body.x, o.body.z);
    if (d < 1.1 && d > 0.001) {
      const w = ((1.1 - d) / 1.1) * 1.6;
      hx += ((b.x - o.body.x) / d) * w;
      hz += ((b.z - o.body.z) / d) * w;
    }
  }
  if (f.nudge > 0) {
    f.nudge -= dt;
    const k = f.id % 2 ? 1 : -1;
    hx += -hz * k * 0.9;
    hz += hx * k * 0.9;
  }
  steer(f, c.world, Math.atan2(-hx, -hz), share, dt);
  f.stuckAt += dt;
  if (f.stuckAt >= 1) {
    const stuck = share > 0.05 && dist2(b.x, b.z, f.stuckX, f.stuckZ) < 0.18 && left > ARRIVE;
    f.lost = stuck ? f.lost + 1 : 0;
    if (stuck) {
      f.replan = 0;
      f.nudge = 0.6;
    }
    f.stuckAt = 0;
    f.stuckX = b.x;
    f.stuckZ = b.z;
  }
  return left;
}

function steer(f: Foe, world: World, want: number, share: number, dt: number): void {
  const diff = wrapAngle(want - f.yaw);
  f.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, diff));
  const align = Math.max(0, Math.cos(wrapAngle(want - f.yaw)));
  const b = f.body;
  const x = b.x;
  const z = b.z;
  stepBody(world, b, { fwd: share * align, side: 0, yaw: f.yaw, jump: false, sprint: false, crouch: false }, dt);
  f.phase = (f.phase + Math.hypot(b.x - x, b.z - z) * 1.6) % TAU;
}

export function faceTo(f: Foe, x: number, z: number, dt: number): void {
  f.yaw = f.yaw + wrapAngle(Math.atan2(-(x - f.body.x), -(z - f.body.z)) - f.yaw) * Math.min(1, dt * 14);
}

export function setState(f: Foe, s: number): void {
  f.state = s;
  f.t = 0;
}

export function stepFoe(f: Foe, dt: number, c: FoeCtx): void {
  const spec = FOES[f.kind];
  const b = f.body;
  f.t += dt;
  if (f.state === ST_DYING) return;
  const op = OPENINGS[f.op];
  if (f.state === ST_WALK || f.state === ST_TEAR) {
    const [sx, sz] = waitSpot(op, f.rank);
    const left = f.state === ST_WALK ? walkTo(f, c, sx, sz, dt, f.speed * c.slow) : dist2(b.x, b.z, sx, sz);
    if (f.state === ST_WALK && left < ARRIVE && f.rank === 0) setState(f, ST_TEAR);
    else if (f.state === ST_TEAR && (f.rank !== 0 || left > ARRIVE * 2)) setState(f, ST_WALK);
    if (f.state === ST_TEAR) {
      faceTo(f, op.x, op.z, dt);
      if (c.boards[f.op] <= 0) tryClimb(f, c);
      else if (f.t >= spec.tear * (0.85 + (f.id % 5) * 0.06)) {
        f.t = 0;
        c.boardOff(f.op);
      }
    }
    return;
  }
  if (f.state === ST_CLIMB) {
    const [ix, iz] = insideOf(op, 1.35);
    const dur = f.kind === 1 ? 0.6 : f.kind >= 2 ? 1.3 : 1;
    const k = Math.min(1, f.t / dur);
    b.x = f.from[0] + (ix - f.from[0]) * k;
    b.z = f.from[1] + (iz - f.from[1]) * k;
    b.y = Math.sin(k * Math.PI) * 0.45;
    f.yaw = Math.atan2(-op.dx, -op.dz);
    f.phase = (f.phase + dt * 5) % TAU;
    if (k >= 1) {
      Object.assign(b, newBody(ix, 0, iz));
      f.path = [];
      setState(f, ST_CHASE);
    }
    return;
  }
  if (f.state === ST_WINDUP) {
    const t = c.targets.find((x) => x.slot === f.target);
    if (t) faceTo(f, t.x, t.z, dt);
    if (f.t >= spec.windup) {
      if (t && dist2(b.x, b.z, t.x, t.z) <= spec.reach + 0.55 && Math.abs(t.y - b.y) < 1.5) c.strike(f, t);
      setState(f, ST_STRIKE);
    }
    return;
  }
  if (f.state === ST_STRIKE) {
    if (f.t >= spec.recover) setState(f, ST_CHASE);
    return;
  }
  if (f.state === ST_CAST) {
    stepCast(f, dt, c);
    return;
  }
  f.cd -= dt;
  if (f.kind === KIND_CASTER && skirmish(f, dt, c)) return;
  if (f.kind === KIND_BOSS && bossBrain(f, c)) return;
  chase(f, dt, c);
}

function tryClimb(f: Foe, c: FoeCtx): void {
  const [ix, iz] = insideOf(OPENINGS[f.op], 1.35);
  if (c.foes.some((o) => o !== f && o.state !== ST_DYING && ((o.state === ST_CLIMB && o.op === f.op) || (o.state > ST_CLIMB && dist2(o.body.x, o.body.z, ix, iz) < 0.9)))) return;
  f.from = [f.body.x, f.body.z];
  setState(f, ST_CLIMB);
}

function chase(f: Foe, dt: number, c: FoeCtx): void {
  const spec = FOES[f.kind];
  const b = f.body;
  const near = c.targets.map((t) => ({ t, d: dist2(b.x, b.z, t.x, t.z) })).sort((p, q) => p.d - q.d);
  if (near.length === 0) return;
  const first = near[0];
  if (first.d <= spec.reach && Math.abs(first.t.y - b.y) < 1.5 && lineOfSight(c.world, b.x, b.y + 1, b.z, first.t.x, first.t.y + 1, first.t.z)) {
    f.target = first.t.slot;
    setState(f, ST_WINDUP);
    return;
  }
  const crowd = c.foes.reduce((n, o) => (o !== f && o.state === ST_CHASE && dist2(o.body.x, o.body.z, first.t.x, first.t.z) < 2.4 ? n + 1 : n), 0);
  const hold = crowd >= 4 && first.d > 2.6;
  const left = walkTo(f, c, first.t.x, first.t.z, dt, hold ? 0 : f.speed * c.slow);
  if (left < 0.01) f.path = [];
}
