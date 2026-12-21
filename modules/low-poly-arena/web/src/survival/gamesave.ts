import { WEAPONS } from '../combat.ts';
import type { HostEnt } from '../host.ts';
import { CRAWL_GUN } from './crawl.ts';
import { newBody } from '../physics.ts';
import type { Foe } from './foeai.ts';
import { FOES, growth, KIND_BOSS, KIND_CRAWLER, ST_CAST, ST_CHASE, ST_CLIMB, ST_DYING, riseOf, ST_RISE, ST_WALK, RISE_S } from './foes.ts';
import type { SurvivalGame } from './game.ts';
import { startRise } from './groundspawn.ts';
import { OPENINGS, PAD_SECS, NO_STRIKE, STRIKE_NONE, VENTS } from './layout.ts';
import { cutKey, PHASE_ON, PHASE_OVER, PHASE_PREP, type FoeRec, type SvFrame, type SvPlayer, type SvSave } from './pack.ts';
import { newPlayer, type Pl } from './shop.ts';
import { BELL_TOLLS, ROPE_SECS, SILENT_BOSS } from './quest.ts';
import { planOf, queueOf } from './waves.ts';

export function recOfPlayer(p: Pl, showOffer: boolean): SvPlayer {
  return {
    slot: p.slot, points: Math.min(p.points, 99999999), st: p.st, rem: Math.max(0, Math.ceil(p.down)), prog: Math.round(Math.min(1, p.prog) * 100), owned: p.owned, upg: p.upg, wl: p.wl, tick: p.tick,
    cards: p.cards, offer: showOffer ? p.offer : [], lives: p.lives, ready: p.ready, box: p.box, boxSec: Math.max(0, Math.ceil(p.boxT)), kills: p.kills, dmg: Math.round(p.dmg), revives: p.revives, repairs: p.repairs, downs: p.downs,
  };
}

// What a saved record puts back on a player.
export function fillPlayer(p: Pl, sp: SvPlayer & { earned: number }): void {
  Object.assign(p, { st: sp.st, down: sp.rem, prog: sp.prog / 100, owned: sp.owned, upg: sp.upg, wl: sp.wl, tick: sp.tick, earned: sp.earned, kills: sp.kills, cards: sp.cards, offer: sp.offer, lives: sp.lives, ready: sp.ready, dmg: sp.dmg, revives: sp.revives, repairs: sp.repairs, downs: sp.downs, box: sp.box, boxT: sp.boxSec });
}

function recOf(f: Foe): FoeRec {
  return { id: f.id, kind: f.kind, state: f.state, x: f.body.x, y: f.body.y, z: f.body.z, yaw: f.yaw, hp: Math.max(f.hp > 0 ? 1 : 0, Math.ceil((15 * f.hp) / f.max)), ph: f.state === ST_CAST ? f.cast : f.state === ST_RISE ? Math.min(15, Math.floor(riseOf(f.t) * 16)) : Math.floor((f.phase / (Math.PI * 2)) * 16) & 15 };
}

// A reward can only be picked between waves, so that is when pages hear of it; the keys belong to the weapons the rest of the time.
export function frameOf(g: SurvivalGame): SvFrame {
  const t = g.host.t;
  g.history.record(t, g.foes);
  const players = [...g.players.values()].map((p) => recOfPlayer(p, g.phase === PHASE_PREP));
  return {
    special: g.special, buffs: g.gifts.buffs(), drops: g.gifts.frame(), exit: g.exitOpen ? 1 : 0, pad: Math.round((100 * Math.min(g.padT, PAD_SECS)) / PAD_SECS), won: g.won, traps: g.traps.frame(), iron: g.iron, power: g.grid, beam: g.beamAngle(), strike: g.strikeAt === NO_STRIKE ? STRIKE_NONE : Math.max(-200, Math.min(STRIKE_NONE - 1, Math.round((g.strikeAt - g.host.t) / 100))),
    lanterns: g.quest.lanterns, bell: g.quest.bell, rope: Math.min(100, Math.round((100 * g.quest.rope) / ROPE_SECS)),
    wave: g.wave, phase: g.host.phase === 1 ? PHASE_OVER : g.phase, left: g.queue.length + g.foes.filter((f) => f.state !== ST_DYING).length, breakMs: g.phase === PHASE_PREP ? Math.max(0, g.breakMs) : 0,
    kills: g.kills, earned: g.earned, time: g.timed ? Math.round(g.runSecs * 10) : 0, crew: g.crew, boards: g.boards, doors: g.doors, foes: g.foes.map((f) => recOf(f)), players,
  };
}

// A player who is down crawls with the crawl gun and one hit point, and one who is out is not in the world at all.
export function settleDown(p: Pl, e: HostEnt): void {
  if (p.st === 0) return;
  e.respawnAt = Infinity;
  e.alive = p.st === 1;
  if (p.st !== 1) return;
  e.hp = 1;
  e.weapon = CRAWL_GUN;
  e.mag[CRAWL_GUN] = WEAPONS[CRAWL_GUN].mag;
}

export function saveOf(g: SurvivalGame): SvSave {
  const counts = FOES.map(() => 0);
  for (const k of g.queue) counts[k]++;
  for (const f of g.foes) if (f.state !== ST_DYING) counts[f.kind]++;
  const f = frameOf(g);
  const { foes: _foes, left: _left, ...rest } = f;
  void _foes;
  void _left;
  return { ...rest, boards: g.boards.slice(), queue: counts, players: [...g.players.values()].map((p) => ({ ...f.players.find((q) => q.slot === p.slot)!, offer: p.offer, earned: p.earned })), keys: [...g.players.keys()].map((slot) => g.keys.get(slot) ?? ''), stash: g.stash.save() };
}

// A page that becomes the host carries on from the last roster, and brings back the foes it last saw walking.
export function restoreGame(g: SurvivalGame, saved: SvSave | undefined, seen: FoeRec[]): void {
  g.reset();
  if (!saved) return;
  g.wave = saved.wave;
  g.special = saved.special;
  g.gifts.restore(saved.buffs, saved.drops);
  g.traps.restore(saved.traps);
  g.quest.restore(saved.lanterns, saved.bell);
  g.iron = saved.iron;
  g.grid = saved.power;
  g.exitOpen = saved.exit === 1;
  g.padT = (saved.pad / 100) * PAD_SECS;
  g.phase = saved.phase === PHASE_OVER ? PHASE_PREP : saved.phase;
  g.breakMs = saved.phase === PHASE_PREP || saved.phase === PHASE_OVER ? Math.max(4000, saved.breakMs) : 0;
  g.strikeAt = saved.strike >= STRIKE_NONE ? NO_STRIKE : g.host.t + saved.strike * 100;
  g.boards = saved.boards.slice();
  g.doors = saved.doors;
  g.kills = saved.kills;
  g.timed = saved.wave === 0 || saved.time > 0;
  g.runSecs = saved.time / 10;
  g.crew = saved.crew;
  g.won = saved.won;
  g.earned = saved.earned;
  const coming = saved.queue.slice();
  for (const f of seen) coming[f.kind] = Math.max(0, coming[f.kind] - 1);
  g.queue = queueOf(planOf(coming), g.rnd);
  g.stash.restore(saved.stash);
  const free = g.seated().map((e) => ({ e, key: cutKey(g.keyOf(e)) }));
  const claim = (sp: SvPlayer & { earned: number }, fits: (f: { e: HostEnt; key: string }) => boolean): boolean => {
    const at = free.findIndex(fits);
    if (at < 0) return false;
    const [{ e }] = free.splice(at, 1);
    const p = newPlayer(e.slot, sp.points);
    fillPlayer(p, sp);
    settleDown(p, e);
    g.players.set(e.slot, p);
    return true;
  };
  // Own seat first, so two people with the same name do not swap purses.
  const records = saved.players.map((sp, i) => ({ sp, key: saved.keys?.[i] ?? '' }));
  const moved = records.filter(({ sp, key }) => !claim(sp, (f) => f.e.slot === sp.slot && (!key || f.key === key)));
  for (const { sp, key } of moved) {
    if (!key || !claim(sp, (f) => f.key === key)) g.stash.putRec(key || `slot ${sp.slot}`, sp);
  }
  g.applyWorld();
  if (g.phase === PHASE_ON) for (const r of seen) bringBack(g, r);
}

export function bringBack(game: SurvivalGame, r: FoeRec): void {
  if (r.state === ST_DYING) return;
  let op = 0;
  let bd = Infinity;
  for (const o of OPENINGS) {
    const d = Math.hypot(o.x - r.x, o.z - r.z);
    if (d < bd) {
      bd = d;
      op = o.id;
    }
  }
  const rising = r.state === ST_RISE;
  const inside = r.kind !== KIND_CRAWLER && !rising && (r.state >= ST_CHASE || r.state === ST_CLIMB) && r.y < 1;
  const f = game.spawnFoe(r.kind, op, [r.x, r.z]);
  if (!f) return;
  const g = growth(r.kind, Math.max(1, game.wave), Math.max(1, game.players.size));
  f.max = r.kind === KIND_BOSS && game.quest.bell !== BELL_TOLLS ? g.hp * SILENT_BOSS : g.hp;
  f.hp = Math.max(1, (f.max * r.hp) / 15);
  f.yaw = r.yaw;
  if (r.kind === KIND_CRAWLER && r.y > 0.5) {
    f.vent = VENTS.reduce((best, v) => (Math.hypot(v.hatch[0] - r.x, v.hatch[1] - r.z) < Math.hypot(VENTS[best].hatch[0] - r.x, VENTS[best].hatch[1] - r.z) ? v.id : best), 0);
    f.state = ST_CHASE;
    Object.assign(f.body, newBody(VENTS[f.vent].hatch[0], 0, VENTS[f.vent].hatch[1]));
  } else if (inside) {
    Object.assign(f.body, newBody(r.x, 0, r.z));
    f.state = ST_CHASE;
  } else if (rising) {
    const o = OPENINGS[op];
    startRise(f, (r.x - o.x) * o.dx + (r.z - o.z) * o.dz > 0 ? ST_CHASE : ST_WALK);
    f.t = (r.ph / 16) * RISE_S;
  }
}
