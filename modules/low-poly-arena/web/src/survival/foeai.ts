import { lineOfSight } from '../combat.ts';
import { newBody, stepBody, type Body } from '../physics.ts';
import { TAU, wrapAngle } from '../util.ts';
import type { World } from '../world.ts';
import { FOES, KIND_BLISTER, KIND_BOSS, KIND_CASTER, KIND_CRAWLER, KIND_WAILER, ST_CAST, ST_CHARGE, ST_CHASE, ST_CLIMB, ST_DROP, ST_DYING, ST_SCALE, ST_STAGGER, ST_STRIKE, ST_STUN, ST_TEAR, ST_WALK, ST_WINDUP } from './foes.ts';
import { bossBrain, skirmish, stepCast } from './casting.ts';
import { brutish, stepCharge, stepCrawler, stepStun } from './foebrain.ts';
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
  // Seconds left of a cold snap that slows it, and of the moment after a stagger in which it cannot be staggered again.
  chill: number;
  guard: number;
  // Who has hurt it so far, so that they are paid when somebody else finishes it.
  by: number[];
  // Where a rush is heading and how long it has run, the roof hatch a Rimecrawler uses, a spare timer, and the side of its target it wants to be on.
  vx: number;
  vz: number;
  vent: number;
  aux: number;
  flank: number;
  // What it was doing before a stagger, so a foe knocked back at a window goes back to the window.
  was: number;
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
  // Above one while a Wailer is alive, and the longer boards hold with iron straps on.
  cry: number;
  tearMul: number;
  wave: number;
  // The boss's stage from 1 to 3, by how much health it has left.
  stage(f: Foe): number;
  burst(f: Foe): void;
  // A rush that ran through a player, a Rimecrawler landing on one.
  hurtAt(f: Foe, t: Target, mul: number): void;
  strike(f: Foe, t: Target, mul?: number): void;
  summon(f: Foe, kind: number, n: number): void;
  room(): number;
  boardOff(op: number): void;
}

const ARRIVE = 0.4;
// How far above or below itself a foe can hit: higher than anything in the station you can climb onto but the loft.
export const REACH_UP = 1.8;
export const CHILL_PACE = 0.45;
export const chillOf = (f: Foe): number => (f.chill > 0 ? CHILL_PACE : 1);
const TURN = 9;

export function makeFoe(id: number, kind: number, x: number, z: number, hp: number, speed: number, op: number, seq: number): Foe {
  return {
    id, kind, body: newBody(x, 0, z), yaw: 0, hp, max: hp, speed, state: ST_WALK, t: 0, op, rank: 0, seq, path: [], pathIdx: 0, replan: 0, target: -1, phase: 0,
    stuckAt: 0, stuckX: x, stuckZ: z, nudge: 0, from: [x, z], cast: 0, cd: 1.5, locked: false, calls: 0, lost: 0,
    vx: 0, vz: 0, vent: -1, aux: 0, flank: (id * 2.399) % TAU, was: ST_CHASE, chill: 0, guard: 0, by: [],
  };
}

export const dist2 = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);

// Heads for a spot along the nav graph, pushing off neighbours so that a crowd spreads out. Returns the distance left.
export function walkTo(f: Foe, c: FoeCtx, tx: number, tz: number, dt: number, share: number, ty = f.body.y): number {
  const b = f.body;
  const level = Math.abs(ty - b.y) < REACH_UP;
  const left = dist2(b.x, b.z, tx, tz);
  f.replan -= dt;
  if (f.replan <= 0 || f.path.length === 0) {
    f.replan = 0.5 + c.rnd() * 0.4;
    f.path = left > 1.6 || !level ? findRoute(c.nav, nodeAt(c.nav, b.x, b.z, b.y), nodeAt(c.nav, tx, tz, ty), c.gates) : [];
    f.pathIdx = 0;
  }
  while (f.pathIdx < f.path.length) {
    const n = c.nav.nodes[f.path[f.pathIdx]];
    if (dist2(n.x, n.z, b.x, b.z) < 0.55 || (f.pathIdx === f.path.length - 1 && left < 1.6 && level)) f.pathIdx++;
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

export function stagger(f: Foe): void {
  if (f.state !== ST_STAGGER) f.was = f.state;
  setState(f, ST_STAGGER);
}

export function stepFoe(f: Foe, dt: number, c: FoeCtx): void {
  const spec = FOES[f.kind];
  const b = f.body;
  f.t += dt;
  f.chill = Math.max(0, f.chill - dt);
  f.guard = Math.max(0, f.guard - dt);
  if (f.state === ST_DYING) return;
  if (f.kind === KIND_CRAWLER && stepCrawler(f, dt, c)) return;
  if (f.state === ST_STAGGER) {
    if (f.t >= 0.5) setState(f, f.was === ST_WALK || f.was === ST_TEAR ? f.was : ST_CHASE);
    return;
  }
  if (f.state === ST_CHARGE) {
    stepCharge(f, dt, c);
    return;
  }
  if (f.state === ST_STUN) {
    stepStun(f, dt);
    return;
  }
  const op = OPENINGS[f.op];
  if (f.state === ST_WALK || f.state === ST_TEAR) {
    const [sx, sz] = waitSpot(op, f.rank);
    const left = f.state === ST_WALK ? walkTo(f, c, sx, sz, dt, f.speed * c.slow * c.cry * chillOf(f)) : dist2(b.x, b.z, sx, sz);
    if (f.state === ST_WALK && left < ARRIVE && f.rank === 0) setState(f, ST_TEAR);
    else if (f.state === ST_TEAR && (f.rank !== 0 || left > ARRIVE * 2)) setState(f, ST_WALK);
    if (f.state === ST_TEAR) {
      faceTo(f, op.x, op.z, dt);
      if (c.boards[f.op] <= 0) tryClimb(f, c);
      else if (f.t >= spec.tear * c.tearMul * (0.85 + (f.id % 5) * 0.06)) {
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
      if (f.kind === KIND_BLISTER) {
        c.burst(f);
        return;
      }
      if (t && dist2(b.x, b.z, t.x, t.z) <= spec.reach + 0.55 && Math.abs(t.y - b.y) < REACH_UP) c.strike(f, t);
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
  if ((f.kind === KIND_CASTER || f.kind === KIND_WAILER) && skirmish(f, dt, c)) return;
  if (f.kind === KIND_BOSS && bossBrain(f, c)) return;
  if (brutish(f, c)) return;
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
  if (first.d <= spec.reach && Math.abs(first.t.y - b.y) < REACH_UP && lineOfSight(c.world, b.x, b.y + 1, b.z, first.t.x, first.t.y + 1, first.t.z)) {
    f.target = first.t.slot;
    setState(f, ST_WINDUP);
    return;
  }
  const crowd = c.foes.reduce((n, o) => (o !== f && o.state === ST_CHASE && dist2(o.body.x, o.body.z, first.t.x, first.t.z) < 2.4 ? n + 1 : n), 0);
  const orbit = crowd >= 4 && first.d > 2.6;
  // Far off they head for a spot on their own side of the target, so a crowd arrives from every direction instead of in a line.
  const ring = orbit ? 2.5 : first.d > 4.5 ? 2.2 : 0;
  const a = f.flank + (orbit ? 0.6 : 0);
  const left = walkTo(f, c, first.t.x + Math.cos(a) * ring, first.t.z + Math.sin(a) * ring, dt, f.speed * c.slow * c.cry * chillOf(f) * (orbit ? 0.6 : 1), first.t.y);
  if (left < 0.01) f.path = [];
}
