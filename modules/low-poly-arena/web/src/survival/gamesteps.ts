import { newBody } from '../physics.ts';
import { BUFFS, DROP_CHANCE } from './buffs.ts';
import { trapPayMul } from './cards.ts';
import { stagger, type Foe } from './foeai.ts';
import { KIND_BOSS, KIND_BRUTE, KIND_CASTER, KIND_COMMON, KIND_SKITTER, ST_STRIKE, ST_WINDUP, ST_WALK, ST_CHASE, ST_CAST, ST_CHARGE, ST_CLIMB, ST_DROP, ST_DYING, ST_SCALE, ST_STAGGER, ST_STUN } from './foes.ts';
import type { SurvivalGame } from './game.ts';
import { lineOfSight } from '../combat.ts';
import { wrapAngle } from '../util.ts';
import { OPENINGS, spawnSpots, EXIT_PAD, LAMP_ARC, LAMP_REACH, PAD_SECS, STEAM, STRIKE_WIDEN, TOWER, TRAPS, steamAt, strikeState } from './layout.ts';

// The running traps scald, shock or chill whatever stands in them, and pay whoever pulled the lever.
export function runTraps(game: SurvivalGame, dt: number): void {
  const running = TRAPS.filter((t) => game.traps.running[t.id] > 0);
  for (const t of running) {
    const by = game.players.get(game.traps.by[t.id]);
    for (const f of game.foes) {
      if (f.state === ST_DYING || !game.traps.inside(t.id, f.body.x, f.body.z, f.body.y)) continue;
      if (t.slow > 0) f.chill = Math.max(f.chill, 1.2);
      if (t.id === 1 && f.kind !== KIND_BOSS && f.state !== ST_SCALE && f.state !== ST_DROP && game.traps.pulse[t.id] % 0.9 < dt) {
        stagger(f);
      }
      game.fire.damage(f, t.dps * dt, by ? by.slot : -1, false);
      if (by) game.trapPay += (t.dps * dt * trapPayMul(by.cards)) / 40;
    }
    if (by && game.trapPay >= 1) {
      const whole = Math.floor(game.trapPay);
      game.trapPay -= whole;
      by.points += whole;
      by.earned += whole;
      game.earned += whole;
    }
  }
  game.traps.step(dt);
}

const STEAM_FOE_MUL = 2.2;
const STEAM_PULSE = 0.5;
const pulses = new WeakMap<SurvivalGame, Map<number, number>>();

// The cracked main: whoever stands over a venting grate is scalded, a crowd of foes more than a player.
export function runSteam(game: SurvivalGame, dt: number): void {
  const clock = game.ventClock();
  const struck = strikeState(game.strikeAt - clock) === 'on';
  const radius = (s: (typeof STEAM)[number]): number => s.r * (struck ? STRIKE_WIDEN : 1);
  const venting = (s: (typeof STEAM)[number]): boolean => struck || steamAt(s, clock) === 'on';
  let steamPulse = pulses.get(game);
  if (!steamPulse) pulses.set(game, (steamPulse = new Map()));
  for (const s of STEAM) {
    if (!venting(s)) continue;
    for (const f of game.foes) {
      if (f.state === ST_DYING || f.state === ST_SCALE || f.state === ST_DROP || Math.hypot(f.body.x - s.x, f.body.z - s.z) > radius(s) || f.body.y > 1) continue;
      game.fire.damage(f, s.dps * STEAM_FOE_MUL * dt * (f.kind === KIND_BOSS ? BEAM_BOSS : 1), -1, false);
    }
  }
  for (const p of game.players.values()) {
    const e = game.host.ents.get(p.slot);
    const left = (steamPulse.get(p.slot) ?? 0) - dt;
    const over = e !== undefined && p.st === 0 && STEAM.some((s) => venting(s) && Math.hypot(e.body.x - s.x, e.body.z - s.z) < radius(s) && e.body.y < 0.6);
    if (!over) {
      steamPulse.set(p.slot, Math.min(0, left));
      continue;
    }
    if (left > 0) {
      steamPulse.set(p.slot, left);
      continue;
    }
    steamPulse.set(p.slot, STEAM_PULSE);
    const hit = STEAM.find((s) => venting(s) && Math.hypot(e.body.x - s.x, e.body.z - s.z) < radius(s)) ?? STEAM[0];
    game.hurt(p.slot, hit.dps * STEAM_PULSE, { kind: -1, body: { x: hit.x, z: hit.z } });
  }
}

const BEAM_DPS = 48;
const BEAM_BOSS = 0.25;
const LAMP_Y = 12.5;

// The lit lamp turns a beam round the square: whatever it sweeps over burns and slows, unless the tower or a wall is in the way.
export function runBeam(game: SurvivalGame, dt: number): void {
  if (game.grid < 2) return;
  const a = game.beamAngle() / 100;
  for (const f of game.foes) {
    if (f.state === ST_DYING) continue;
    const dx = f.body.x - TOWER.x;
    const dz = f.body.z - TOWER.z;
    const d = Math.hypot(dx, dz);
    if (d > LAMP_REACH || d < TOWER.half || Math.abs(wrapAngle(Math.atan2(dz, dx) - a)) > LAMP_ARC) continue;
    if (!lineOfSight(game.host.world, TOWER.x + Math.cos(a) * 2, LAMP_Y, TOWER.z + Math.sin(a) * 2, f.body.x, f.body.y + 1, f.body.z)) continue;
    f.chill = Math.max(f.chill, 0.6);
    game.fire.damage(f, BEAM_DPS * dt * (f.kind === KIND_BOSS ? BEAM_BOSS : 1), -1, false);
  }
}

// The sled is waiting outside the garage gate: when every standing player is on its pad for a few seconds, the night is won.
export function runExit(game: SurvivalGame, dt: number): void {
  if (!game.exitOpen || game.over) return;
  const live = [...game.players.values()].filter((p) => p.st === 0 && game.host.ents.get(p.slot)?.away !== true);
  const everyone = live.length > 0 && live.every((p) => {
    const e = game.host.ents.get(p.slot);
    return e !== undefined && Math.hypot(e.body.x - EXIT_PAD.x, e.body.z - EXIT_PAD.z) < EXIT_PAD.r;
  });
  const noneDown = [...game.players.values()].every((p) => p.st !== 1);
  game.padT = everyone && noneDown ? game.padT + dt : Math.max(0, game.padT - dt * 0.5);
  if (game.padT < PAD_SECS) return;
  game.won = true;
  game.finish();
}

const BURST_RADIUS = 3.4;
const BURST_HURT = 30;
const BURST_FOES = 80;
const STAGGER_SHARE = 0.09;

// The belly of a Blister going off: anybody close is hurt, and so is every other foe.
export function runBurst(game: SurvivalGame, f: Foe, credit: number): void {
  if (f.state === ST_DYING) return;
  f.hp = 0;
  f.state = ST_DYING;
  f.t = 0;
  for (const p of game.players.values()) {
    const e = game.host.ents.get(p.slot);
    if (e && p.st === 0 && e.alive && Math.hypot(e.body.x - f.body.x, e.body.z - f.body.z) < BURST_RADIUS && Math.abs(e.body.y - f.body.y) < 2) game.hurt(p.slot, credit < 0 ? BURST_HURT : BURST_HURT * 0.7, f);
  }
  for (const o of game.foes) {
    if (o.state === ST_DYING || Math.hypot(o.body.x - f.body.x, o.body.z - f.body.z) > BURST_RADIUS) continue;
    game.fire.damage(o, BURST_FOES, credit, false);
  }
}

// A hard hit rocks a foe back and cuts short whatever it was winding up; heavy ones shrug off all but the hardest, and a boss does not stagger at all.
export function runFlinch(f: Foe, dmg: number): void {
  if (f.kind === KIND_BOSS || f.guard > 0 || f.state === ST_CAST || f.state === ST_CHARGE || f.state === ST_STUN || f.state === ST_STAGGER || f.state === ST_CLIMB || f.state === ST_SCALE || f.state === ST_DROP) return;
  if (dmg < f.max * STAGGER_SHARE * (f.kind === KIND_BRUTE ? 2.2 : 1)) return;
  stagger(f);
  f.guard = 1.6;
}

// A call brings foes of this wave in early, so the count never climbs; only a boss with nobody left to come brings new ones.
export function runSummon(game: SurvivalGame, by: Foe, kind: number, n: number): void {
  for (let i = 0; i < n; i++) {
    if (game.foes.length >= 32) return;
    const due = game.queue.findIndex((k) => k === KIND_COMMON || k === KIND_SKITTER);
    if (due < 0 && by.kind !== KIND_BOSS) return;
    const next = due < 0 ? kind : game.queue.splice(due, 1)[0];
    const a = (i / n) * Math.PI * 2 + by.yaw;
    game.spawnFoe(next, by.op, [by.body.x + Math.sin(a) * 2.6, by.body.z + Math.cos(a) * 2.6], true);
  }
}

export function runDrop(game: SurvivalGame, f: Foe): void {
  const n = f.kind === KIND_BOSS ? 2 : game.rnd() < DROP_CHANCE[f.kind] ? 1 : 0;
  for (let i = 0; i < n; i++) game.gifts.leave(Math.floor(game.rnd() * BUFFS.length), f.body.x + (i ? 1.2 : 0), f.body.z);
}

const STALE_PUT_BACK = 50;
const STALE_GIVE_UP = 130;
export const LOST_SECONDS = 12;

// A wave nobody can finish is no wave: stragglers are put back outside after a while, and after a longer one they give up.
export function runStalemate(game: SurvivalGame, dt: number, alive: number): void {
  if (game.kills !== game.lastKills || game.queue.length > 0 || alive === 0) {
    game.lastKills = game.kills;
    game.stale = 0;
    return;
  }
  game.stale += dt;
  if (game.stale > STALE_PUT_BACK && game.stale - dt <= STALE_PUT_BACK) for (const f of game.foes) if (f.kind !== KIND_BOSS) f.lost = LOST_SECONDS;
  if (game.stale <= STALE_GIVE_UP) return;
  for (const f of game.foes) {
    if (f.kind === KIND_BOSS || f.state === ST_DYING) continue;
    f.state = ST_DYING;
    f.t = 0;
  }
}

// A foe put back stands at least this far from every player, which is past the fog.
export const PUT_BACK_CLEAR = 22;

// A foe that has been stuck for a long while starts again at the entry farthest from every player, so a wave can always end unseen.
export function putFoeBack(game: SurvivalGame, f: Foe): void {
  const watchers = game.targets();
  const nearest = (x: number, z: number): number => watchers.reduce((m, t) => Math.min(m, Math.hypot(t.x - x, t.z - z)), Infinity);
  const options = game.activeOpenings().flatMap((op) => spawnSpots(OPENINGS[op]).map(([x, z]): [number, number, number] => [x, z, op]));
  const clear = options.filter(([x, z]) => nearest(x, z) >= PUT_BACK_CLEAR);
  const farthest = [...options].sort((a, b) => nearest(b[0], b[1]) - nearest(a[0], a[1])).slice(0, 1);
  const pool = clear.length ? clear : farthest;
  if (pool.length === 0) return;
  const [x, z, op] = pool[Math.floor(game.rnd() * pool.length)];
  Object.assign(f.body, newBody(x, 0, z));
  f.op = op;
  bestSeen.delete(f);
  f.state = ST_WALK;
  f.t = 0;
  f.lost = 0;
}

const PROGRESS_SECS = 25;
const PROGRESS_GAIN = 1.5;
// A player who has moved this far starts the count again: a foe that is being kited is not lost.
const PREY_MOVED = 2;
const RANGED = new Set([KIND_CASTER, KIND_BOSS]);
const ATTACKING = new Set([ST_WINDUP, ST_STRIKE, ST_CAST, ST_CHARGE]);
const bestSeen = new WeakMap<Foe, { best: number; since: number; x: number; z: number }>();

// A chasing foe that never gets nearer to a player who stands still, however much it moves, is counted lost, so that the put-back finds it.
export function watchProgress(game: SurvivalGame, f: Foe, dt: number): void {
  if (ATTACKING.has(f.state)) bestSeen.delete(f);
  if (f.state !== ST_CHASE || RANGED.has(f.kind)) return;
  let near = Infinity;
  let prey = { x: 0, z: 0 };
  for (const t of game.targets()) {
    const d = Math.hypot(t.x - f.body.x, t.z - f.body.z) + Math.abs(t.y - f.body.y) * 2;
    if (d < near) [near, prey] = [d, t];
  }
  const rec = bestSeen.get(f) ?? { best: near, since: 0, x: prey.x, z: prey.z };
  bestSeen.set(f, rec);
  const moved = Math.hypot(prey.x - rec.x, prey.z - rec.z) > PREY_MOVED;
  if (moved || near < rec.best - PROGRESS_GAIN) Object.assign(rec, { best: near, since: 0, x: prey.x, z: prey.z });
  else rec.since += dt;
  if (rec.since < PROGRESS_SECS) return;
  rec.since = 0;
  f.lost = Math.max(f.lost, LOST_SECONDS);
}
