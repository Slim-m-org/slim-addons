import { lineOfSight } from '../combat.ts';
import { newBody, type Body } from '../physics.ts';
import { TAU, wrapAngle } from '../util.ts';
import type { World } from '../world.ts';
import { FOES, KIND_BLISTER, KIND_BOSS, KIND_CASTER, KIND_CRAWLER, KIND_WAILER, ST_CAST, ST_CHARGE, ST_CHASE, ST_CLIMB, ST_DYING, ST_RISE, RISE_S, ST_STAGGER, ST_STRIKE, ST_STUN, ST_TEAR, ST_WALK, ST_WINDUP } from './foes.ts';
import { bossBrain, skirmish, stepCast } from './casting.ts';
import { brutish, stepCharge, stepCrawler, stepStun } from './foebrain.ts';
import { SILL_H } from './planks.ts';
import { insideOf, OPENINGS, waitSpot } from './layout.ts';
import type { Field } from './flow.ts';
import { dist2, walkTo } from './foewalk.ts';
import { nodeAt, type GateView, type StationNav } from './nav.ts';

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
  aimX: number;
  aimY: number;
  aimZ: number;
  aimCost: number;
  aimGoal: number;
  aimAge: number;
  replan: number;
  // Seconds in which it ignores the others round it, after being stuck among them.
  squeeze: number;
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
  // The way it is heading once the pushes of the others are smoothed out.
  headX: number;
  headZ: number;
  // What it was doing before a stagger, so a foe knocked back at a window goes back to the window.
  was: number;
}

export interface Target { slot: number; x: number; y: number; z: number }

export interface FoeCtx {
  world: World;
  nav: StationNav;
  gates: GateView;
  // The field that leads to a spot for this foe: a spot outside an opening while it waits, a player once it is in.
  fieldTo(f: Foe, x: number, z: number, y: number): Field;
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
// High enough at the middle of the climb to bring the feet over the sill.
const CLIMB_H = SILL_H + 0.1;
// How far above or below itself a foe can hit: higher than anything in the station you can climb onto but the loft.
export const REACH_UP = 1.8;
export const CHILL_PACE = 0.45;
export const chillOf = (f: Foe): number => (f.chill > 0 ? CHILL_PACE : 1);
// How far round the target, in radians, a foe may come in from its own line.
const FAN = 1.1;

export function makeFoe(id: number, kind: number, x: number, z: number, hp: number, speed: number, op: number, seq: number): Foe {
  return {
    id, kind, body: newBody(x, 0, z), yaw: 0, hp, max: hp, speed, state: ST_WALK, t: 0, op, rank: 0, seq, aimX: 0, aimY: 0, aimZ: 0, aimCost: 0, aimGoal: -1, aimAge: 0, replan: 0, squeeze: 0, target: -1, phase: 0,
    stuckAt: 0, stuckX: x, stuckZ: z, nudge: 0, from: [x, z], cast: 0, cd: 1.5, locked: false, calls: 0, lost: 0,
    vx: 0, vz: 0, vent: -1, aux: 0, flank: ((id * 0.618) % 1) * 2 - 1, headX: 0, headZ: 0, was: ST_CHASE, chill: 0, guard: 0, by: [],
  };
}

export { dist2, walkTo } from './foewalk.ts';

export function faceTo(f: Foe, x: number, z: number, dt: number): void {
  f.yaw = f.yaw + wrapAngle(Math.atan2(-(x - f.body.x), -(z - f.body.z)) - f.yaw) * Math.min(1, dt * 14);
}

export function setState(f: Foe, s: number): void {
  f.state = s;
  f.t = 0;
}

export function stagger(f: Foe): void {
  if (f.state === ST_RISE) return;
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
  if (f.state === ST_RISE) {
    if (f.t >= RISE_S) setState(f, f.was);
    return;
  }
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
    b.y = Math.sin(k * Math.PI) * CLIMB_H;
    f.yaw = Math.atan2(-op.dx, -op.dz);
    f.phase = (f.phase + dt * 5) % TAU;
    if (k >= 1) {
      Object.assign(b, newBody(ix, 0, iz));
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

// Whether there is a floor at this level within a step of the spot, so a foe is not sent to the far side of a wall or a crate.
function standable(c: FoeCtx, x: number, z: number, y: number): boolean {
  const n = c.nav.nodes[nodeAt(c.nav, x, z, y)];
  return n !== undefined && Math.abs(n.y - y) < 1 && dist2(n.x, n.z, x, z) < 1.6;
}

function chase(f: Foe, dt: number, c: FoeCtx): void {
  const spec = FOES[f.kind];
  const b = f.body;
  const near = c.targets.map((t) => ({ t, d: dist2(b.x, b.z, t.x, t.z) })).sort((p, q) => p.d - q.d);
  if (near.length === 0) return;
  // It keeps the one it was after unless somebody else is clearly nearer, so two players side by side do not make it turn back and forth.
  const kept = near.find((n) => n.t.slot === f.target);
  const first = kept && kept.d < near[0].d * 1.4 + 1 ? kept : near[0];
  f.target = first.t.slot;
  if (first.d <= spec.reach && Math.abs(first.t.y - b.y) < REACH_UP && lineOfSight(c.world, b.x, b.y + 1, b.z, first.t.x, first.t.y + 1, first.t.z)) {
    setState(f, ST_WINDUP);
    return;
  }
  const crowd = c.foes.reduce((n, o) => (o !== f && o.state === ST_CHASE && dist2(o.body.x, o.body.z, first.t.x, first.t.z) < 2.4 ? n + 1 : n), 0);
  const orbit = crowd >= 4 && first.d > 2.6;
  // Each heads for a spot a little to one side of the line it is already on, so a crowd spreads out round the target without anyone running past it to get there.
  const ring = orbit ? 2.5 : Math.min(2.2, Math.max(0, first.d - 3) * 0.5);
  const a = Math.atan2(b.z - first.t.z, b.x - first.t.x) + f.flank * FAN;
  // A flank spot behind a wall from the target would send the foe round it and back again, so it must be seen from the target.
  const spotX = first.t.x + Math.cos(a) * ring;
  const spotZ = first.t.z + Math.sin(a) * ring;
  const spot = standable(c, spotX, spotZ, first.t.y) && lineOfSight(c.world, spotX, first.t.y + 1, spotZ, first.t.x, first.t.y + 1, first.t.z) ? ring : 0;
  walkTo(f, c, first.t.x + Math.cos(a) * spot, first.t.z + Math.sin(a) * spot, dt, f.speed * c.slow * c.cry * chillOf(f) * (orbit ? 0.6 : 1), first.t.y);
}
