import { BUFFS, DROP_CHANCE } from './buffs.ts';
import { trapPayMul } from './cards.ts';
import { stagger, type Foe } from './foeai.ts';
import { KIND_BOSS, KIND_BRUTE, ST_CAST, ST_CHARGE, ST_CLIMB, ST_DROP, ST_DYING, ST_SCALE, ST_STAGGER, ST_STUN } from './foes.ts';
import type { SurvivalGame } from './game.ts';
import { EXIT_PAD, PAD_SECS, TRAPS } from './layout.ts';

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
      game.damage(f, t.dps * dt, by ? by.slot : -1, false);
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

// The sled is waiting outside the garage gate: when every standing player is on its pad for a few seconds, the night is won.
export function runExit(game: SurvivalGame, dt: number): void {
  if (!game.exitOpen || game.over) return;
  const live = [...game.players.values()].filter((p) => p.st === 0);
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
    game.damage(o, BURST_FOES, credit, false);
  }
}

// A hard hit rocks a foe back and cuts short whatever it was winding up; heavy ones shrug off all but the hardest, and a boss does not stagger at all.
export function runFlinch(f: Foe, dmg: number): void {
  if (f.kind === KIND_BOSS || f.guard > 0 || f.state === ST_CAST || f.state === ST_CHARGE || f.state === ST_STUN || f.state === ST_STAGGER || f.state === ST_CLIMB || f.state === ST_SCALE || f.state === ST_DROP) return;
  if (dmg < f.max * STAGGER_SHARE * (f.kind === KIND_BRUTE ? 2.2 : 1)) return;
  stagger(f);
  f.guard = 1.6;
}

export function runSummon(game: SurvivalGame, by: Foe, kind: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + by.yaw;
    game.spawnFoe(kind, by.op, [by.body.x + Math.sin(a) * 2.6, by.body.z + Math.cos(a) * 2.6], true);
  }
}

export function runDrop(game: SurvivalGame, f: Foe): void {
  const n = f.kind === KIND_BOSS ? 2 : game.rnd() < DROP_CHANCE[f.kind] ? 1 : 0;
  for (let i = 0; i < n; i++) game.gifts.leave(Math.floor(game.rnd() * BUFFS.length), f.body.x + (i ? 1.2 : 0), f.body.z);
}

const STALE_PUT_BACK = 50;
const STALE_GIVE_UP = 130;
const LOST_SECONDS = 12;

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
