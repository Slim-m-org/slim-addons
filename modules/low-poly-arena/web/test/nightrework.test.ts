import assert from 'node:assert/strict';
import { NIGHT_MAP } from './nightmap.ts';
import { test } from 'node:test';
import { CINDER, COMET, SUNLANCE, WEAPONS } from '../src/combat.ts';
import { BOTS_OFF } from '../src/consts.ts';
import { overlapping } from '../src/physics.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { parseRoster, parseWorld, PROTO, sameVersion } from '../src/wire.ts';
import { CARDS } from '../src/survival/cards.ts';
import { KIND_BLISTER, KIND_BOSS, KIND_BRUTE, KIND_COMMON, KIND_CRAWLER, KIND_SKITTER, KIND_WAILER, FOES, ST_CAST, ST_CHARGE, ST_CHASE, ST_DROP, ST_SCALE, ST_STAGGER, ST_STUN, ST_TEAR, ST_WALK, ST_WINDUP } from '../src/survival/foes.ts';
import { KIND } from '../src/survival/town.ts';
import { REACH_UP } from '../src/survival/foeai.ts';
import { svOf, SurvivalGame } from '../src/survival/game.ts';
import { CRATE_COST, EXIT_PAD, FROSTLINE_MAP, GARAGE, LOFT_Y, OPENINGS, PAD_SECS, STATIONS, TRAPS, VENTS, insideOf, spawnSpots } from '../src/survival/layout.ts';
import { PHASE_ON, PHASE_OVER, PHASE_PREP } from '../src/survival/pack.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { BOX_NONE, BOX_ROLLING, BOX_ROLL_SECS, BOX_WAIT_SECS, reloadShare } from '../src/survival/shop.ts';
import { ASSIST_SHARE, READY_SKIP_MS, REVIVE_POINTS, WIN_WAVE } from '../src/survival/waves.ts';
import { advance, Hand } from './survivalbot.ts';

const MODE = MODES.indexOf(SURVIVAL);

function room(players: number, seed = 5, map = NIGHT_MAP): { h: Host; hands: Hand[]; sv: SurvivalGame } {
  const h = new Host(instanceOf(0), { rnd: mulberry32(seed), bots: BOTS_OFF });
  const hands = Array.from({ length: players }, (_, i) => new Hand(h, `p${i}`, `Player ${i}`));
  h.setMode(MODE, map);
  for (const hand of hands) hand.send(64);
  advance(h, 0.5);
  // Past the moment after a spawn in which nothing hurts.
  for (const e of h.ents.values()) e.protectUntil = 0;
  const sv = svOf(h);
  sv.breakMs = 500000;
  return { h, hands, sv };
}

// The generator has to be running before a trap, the crate or the forge can be used.
const powered = (sv: SurvivalGame): void => {
  sv.grid = 1;
};
const stand = (hand: Hand, x: number, z: number, y = 0): void => {
  Object.assign(hand.ent.body, { x, y, z });
};
const press = (h: Host, hand: Hand): void => {
  for (const on of [true, false]) {
    hand.use = on;
    hand.send();
    advance(h, 0.1);
  }
};
const station = (kind: string, item = -1): (typeof STATIONS)[number] => STATIONS.find((s) => s.kind === kind && (item < 0 || s.item === item))!;
const near = (s: { x: number; z: number; yaw: number }): [number, number] => [s.x - Math.sin(s.yaw) * 0.9, s.z - Math.cos(s.yaw) * 0.9];

test('when every standing player is ready the break runs down to a few seconds', () => {
  const { h, hands, sv } = room(2);
  sv.phase = PHASE_PREP;
  sv.breakMs = 20000;
  advance(h, 0.2);
  assert.ok(sv.breakMs > 15000, 'nobody ready, no change');
  const [a, b] = [...sv.players.values()];
  a.ready = true;
  advance(h, 0.2);
  assert.ok(sv.breakMs > 15000, 'one of two is not everyone');
  b.ready = true;
  advance(h, 0.2);
  assert.ok(sv.breakMs <= READY_SKIP_MS, `everyone agrees, ${sv.breakMs}`);
  void hands;
});

test('the use key away from anything toggles ready during the calm', () => {
  const { h, hands, sv } = room(1);
  stand(hands[0], -6, 13);
  const p = [...sv.players.values()][0];
  press(h, hands[0]);
  assert.equal(p.ready, true);
  press(h, hands[0]);
  assert.equal(p.ready, false);
});


test('clearing the win wave opens the garage and the sled, and the whole team on the pad wins', () => {
  const { h, hands, sv } = room(2);
  sv.wave = WIN_WAVE;
  sv.phase = 1;
  sv.queue = [];
  sv.foes = [];
  advance(h, 0.3);
  assert.equal(sv.exitOpen, true);
  assert.ok((sv.doors & (1 << GARAGE)) !== 0, 'the garage gate is open');
  assert.ok(sv.frame().exit);
  stand(hands[0], EXIT_PAD.x, EXIT_PAD.z);
  advance(h, PAD_SECS + 1);
  assert.equal(sv.won, false, 'one of two on the pad is not enough');
  stand(hands[1], EXIT_PAD.x + 0.5, EXIT_PAD.z);
  stand(hands[0], EXIT_PAD.x, EXIT_PAD.z);
  advance(h, PAD_SECS + 1);
  assert.equal(sv.won, true);
  const z = sv.frame();
  assert.ok(z.won);
  assert.equal(z.phase, PHASE_OVER);
});

test('before the win wave there is no sled, and a night that is lost stays lost', () => {
  const { h, sv } = room(1);
  sv.wave = WIN_WAVE - 1;
  sv.phase = 1;
  sv.queue = [];
  sv.foes = [];
  advance(h, 0.3);
  assert.equal(sv.exitOpen, false);
  assert.equal(sv.won, false);
});

test('a trap costs points, runs for a while, hurts what stands in it, pays its owner, and is not ready again at once', () => {
  const { h, hands, sv } = room(1);
  powered(sv);
  const p = [...sv.players.values()][0];
  sv.doors = (1 << GARAGE) - 1;
  const s = station('trap', 0);
  const t = TRAPS[0];
  p.points = 2000;
  stand(hands[0], ...near(s));
  const f = sv.spawnFoe(KIND_COMMON, 0, [(t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2], true)!;
  Object.assign(f.body, { x: (t.x0 + t.x1) / 2, y: 0, z: (t.z0 + t.z1) / 2 });
  f.hp = f.max = 10000;
  press(h, hands[0]);
  assert.ok(p.points <= 2000 - s.cost + 60 && p.points >= 2000 - s.cost, `charged ${2000 - p.points}`);
  assert.ok(sv.traps.running[0] > 0);
  const before = p.points;
  const hp = f.hp;
  advance(h, 1);
  assert.ok(f.hp < hp - t.dps * 0.5, 'the foe is scalded');
  assert.ok(p.points > before, 'and the lever puller is paid');
  press(h, hands[0]);
  assert.equal(sv.traps.cooldown[0] > 0 || sv.traps.running[0] > 0, true);
  const after = p.points;
  advance(h, t.secs + 1);
  press(h, hands[0]);
  assert.ok(p.points >= after - 0, 'still cooling down: nothing was charged');
  const wire = sv.frame().traps;
  assert.equal(wire.length, TRAPS.length);
});

test('the Chill vents slow whoever stands in them', () => {
  const { h, sv } = room(1);
  const t = TRAPS.find((x) => x.slow > 0)!;
  const f = sv.spawnFoe(KIND_COMMON, 0, [0, 0], true)!;
  Object.assign(f.body, { x: (t.x0 + t.x1) / 2, y: 0, z: (t.z0 + t.z1) / 2 });
  sv.traps.fire(t.id, 0, 1);
  advance(h, 0.2);
  assert.ok(f.chill > 0, 'chilled');
});

test('the mystery crate holds a weapon out for its price, and it is taken or left', () => {
  const { h, hands, sv } = room(1);
  powered(sv);
  const p = [...sv.players.values()][0];
  sv.doors = (1 << GARAGE) - 1;
  const crate = station('crate');
  stand(hands[0], ...near(crate));
  p.points = CRATE_COST * 3;
  const before = p.owned;
  press(h, hands[0]);
  assert.equal(p.points, CRATE_COST * 2);
  assert.equal(p.box, BOX_ROLLING);
  assert.equal(p.owned, before, 'nothing changes hands while it picks');
  press(h, hands[0]);
  assert.equal(p.points, CRATE_COST * 2, 'a press while it picks pays nothing');
  advance(h, BOX_ROLL_SECS);
  const first = p.box;
  assert.equal(sv.frame().players[0].box, first, 'pages hear what it holds');
  assert.equal(p.owned, before, 'still not taken');
  press(h, hands[0]);
  assert.ok((p.owned & (1 << first)) !== 0, 'the next press takes it');
  assert.equal(p.points, CRATE_COST * 2, 'taking it is paid already');
  assert.equal(p.box, BOX_NONE);
  press(h, hands[0]);
  advance(h, BOX_ROLL_SECS);
  assert.notEqual(p.box, first, 'never one they carry');
  const kept = p.owned;
  advance(h, BOX_WAIT_SECS + 0.2);
  assert.equal(p.box, BOX_NONE, 'left alone, it shuts');
  assert.equal(p.owned, kept, 'and their guns are as they were');
  p.points = CRATE_COST - 1;
  press(h, hands[0]);
  assert.equal(p.points, CRATE_COST - 1, 'a point short buys nothing');
});

test('the iron straps make every board take longer to tear and pay double to repair', () => {
  const { h, hands, sv } = room(1);
  const p = [...sv.players.values()][0];
  const s = station('plate');
  stand(hands[0], ...near(s));
  p.points = s.cost + 10;
  press(h, hands[0]);
  assert.equal(sv.iron, true);
  assert.equal(p.points, 10);
  assert.ok(sv.frame().iron);
  const ctx = (sv as unknown as { foeCtx(): { tearMul: number } }).foeCtx();
  assert.ok(ctx.tearMul > 1);
});

test('a revive pays the helper, and a hit that does not kill pays the others who landed one', () => {
  const { h, hands, sv } = room(2);
  const [a, b] = [...sv.players.values()];
  a.lives = 0;
  const f = sv.spawnFoe(KIND_COMMON, 0, [-3, 0], true)!;
  sv.hurt(a.slot, 500, f);
  sv.foes = [];
  assert.equal(a.st, 1);
  const before = b.points;
  stand(hands[1], hands[0].ent.body.x + 1, hands[0].ent.body.z);
  hands[1].use = true;
  for (let i = 0; i < 400 && a.st === 1; i++) {
    hands[1].send();
    advance(h, 0.05);
  }
  assert.equal(a.st, 0);
  assert.ok(b.points >= before + REVIVE_POINTS, 'a revive is worth points');
  assert.equal(b.revives, 1);
  const g = sv.spawnFoe(KIND_COMMON, 0, [-3, 0], true)!;
  g.hp = g.max = 100;
  sv.fire.damage(g, 40, a.slot, false);
  const bBefore = b.points;
  const aBefore = a.points;
  sv.fire.damage(g, 1000, b.slot, false);
  assert.ok(b.points > bBefore);
  assert.ok(a.points - aBefore >= 1, 'the first hitter is paid a share');
  assert.ok(a.points - aBefore < b.points - bBefore, 'a smaller share than the kill');
  assert.ok(ASSIST_SHARE > 0 && ASSIST_SHARE < 1);
});

test('a hard hit staggers a foe and cuts short its wind-up, but never a boss', () => {
  const { sv } = room(1);
  const f = sv.spawnFoe(KIND_COMMON, 0, [0, 0], true)!;
  f.hp = f.max = 100;
  f.state = ST_WINDUP;
  sv.fire.damage(f, 3, 0, false);
  assert.equal(f.state, ST_WINDUP, 'a graze does not');
  sv.fire.damage(f, 15, 0, false);
  assert.equal(f.state, ST_STAGGER);
  const boss = sv.spawnFoe(KIND_BOSS, 0, [0, 0], true)!;
  boss.state = ST_WINDUP;
  sv.fire.damage(boss, boss.max * 0.5, 0, false);
  assert.notEqual(boss.state, ST_STAGGER);
});

test('a wave nobody can finish ends: stragglers are put back outside, then give up', () => {
  const { h, sv } = room(1);
  sv.phase = 1;
  sv.queue = [];
  const f = sv.spawnFoe(KIND_COMMON, 0, [-3, 0], true)!;
  f.hp = f.max = 1e9;
  f.state = ST_STAGGER;
  const freeze = (): void => {
    f.state = ST_STAGGER;
    f.t = 0;
  };
  for (let i = 0; i < 160 && sv.phase === 1; i++) {
    freeze();
    advance(h, 1);
  }
  assert.equal(sv.phase, PHASE_PREP, 'the wave ended');
});

test('a foe knocked back at a window goes back to the window, not out into the snow chasing nobody', () => {
  const { h, sv } = room(1);
  const f = sv.spawnFoe(KIND_COMMON, 0)!;
  f.state = ST_TEAR;
  f.hp = f.max = 100;
  sv.fire.damage(f, 15, 0, false);
  assert.equal(f.state, ST_STAGGER);
  assert.equal(f.was, ST_TEAR);
  advance(h, 0.7);
  assert.notEqual(f.state, ST_CHASE);
  const g = sv.spawnFoe(KIND_COMMON, 1)!;
  g.state = ST_WALK;
  g.hp = g.max = 100;
  sv.fire.damage(g, 15, 0, false);
  advance(h, 0.7);
  assert.equal(g.state, ST_WALK);
});

test('a Cairnback runs down somebody it can see across the floor, and a wall that stops it leaves it stunned', () => {
  const { h, hands, sv } = room(1);
  stand(hands[0], 4, -3);
  const f = sv.spawnFoe(KIND_BRUTE, 0, [-4, -3], true)!;
  Object.assign(f.body, { x: -4, y: 0, z: -3 });
  f.hp = f.max = 100000;
  f.cd = 0;
  const seen = new Set<number>();
  for (let i = 0; i < 80; i++) {
    advance(h, 0.05);
    seen.add(f.state);
    hands[0].ent.hp = 100;
  }
  assert.ok(seen.has(ST_CAST), 'it lowered its head first');
  assert.ok(seen.has(ST_CHARGE), 'and ran');
  const g = sv.spawnFoe(KIND_BRUTE, 0, [-2, 5], true)!;
  Object.assign(g.body, { x: -2, y: 0, z: 2.2 });
  stand(hands[0], 4, 10);
  g.state = ST_CHARGE;
  g.t = 0;
  g.yaw = Math.PI;
  g.aux = 0;
  g.vx = 0;
  g.vz = -1;
  const seenG = new Set<number>();
  for (let i = 0; i < 80; i++) {
    advance(h, 0.05);
    seenG.add(g.state);
  }
  assert.ok(seenG.has(ST_STUN), `it ran into the wall and was stunned: ${[...seenG]}`);
});

test('a Rimecrawler goes up the outside wall, crosses the roof and drops in through a hatch', () => {
  const { h, hands, sv } = room(1);
  stand(hands[0], -4.5, 0);
  const f = sv.spawnFoe(KIND_CRAWLER, 0)!;
  const v = VENTS[f.vent];
  assert.ok(v, 'it picked a vent');
  const seen = new Set<number>();
  let top = 0;
  for (let i = 0; i < 400 && f.state !== ST_CHASE; i++) {
    advance(h, 0.05);
    hands[0].ent.hp = 100;
    seen.add(f.state);
    top = Math.max(top, f.body.y);
  }
  assert.ok(seen.has(ST_SCALE) && seen.has(ST_DROP), 'it climbed and dropped');
  assert.ok(top > 4, `it reached the roof, ${top}`);
  assert.equal(f.state, ST_CHASE);
  assert.ok(f.body.y < 0.5, 'and is on the floor inside');
  assert.ok(Math.hypot(f.body.x - v.hatch[0], f.body.z - v.hatch[1]) < 3);
});

test('every roof hatch drops onto open floor with a clear way to the nearest node', () => {
  const { h } = room(1, 5, FROSTLINE_MAP);
  for (const v of VENTS) {
    assert.equal(overlapping(h.world, v.hatch[0], 0.01, v.hatch[1], 1.8), false, `vent ${v.id} lands inside something`);
    assert.equal(overlapping(h.world, v.base[0], 0.01, v.base[1], 1.8), false, `vent ${v.id} starts inside something`);
  }
});

test('a Wailer quickens every foe while it lives and calls Skitters when it cries', () => {
  const { h, sv } = room(1);
  const ctx = (): { cry: number } => (sv as unknown as { foeCtx(): { cry: number } }).foeCtx();
  assert.equal(ctx().cry, 1);
  const w = sv.spawnFoe(KIND_WAILER, 0, [-2, -2], true)!;
  assert.ok(ctx().cry > 1, 'the cry quickens the pack');
  sv.queue = [KIND_SKITTER, KIND_SKITTER, KIND_SKITTER, KIND_SKITTER];
  const before = sv.foes.filter((f) => f.kind === KIND_SKITTER).length;
  w.state = ST_CAST;
  w.cast = 4;
  w.t = 0;
  advance(h, 2.5);
  assert.ok(sv.foes.filter((f) => f.kind === KIND_SKITTER).length > before, 'it called some');
  sv.fire.damage(w, 1e6, 0, false);
  assert.equal(ctx().cry, 1, 'and it stops when it dies');
});

test('a Blister bursts when it dies: whoever is close is hurt, and so are foes around it', () => {
  const { h, hands, sv } = room(1);
  const p = [...sv.players.values()][0];
  p.lives = 0;
  stand(hands[0], 0, 0);
  const f = sv.spawnFoe(KIND_BLISTER, 0, [1.5, 0], true)!;
  Object.assign(f.body, { x: 1.5, y: 0, z: 0 });
  const other = sv.spawnFoe(KIND_COMMON, 0, [2.5, 0.5], true)!;
  Object.assign(other.body, { x: 2.5, y: 0, z: 0.5 });
  other.hp = other.max = 500;
  const hp = hands[0].ent.hp;
  sv.fire.damage(f, 1e6, 0, false);
  advance(h, 0.1);
  assert.ok(hands[0].ent.hp < hp, 'the player is scalded');
  assert.ok(other.hp < 500, 'and so is the neighbour');
});

test('foes crowding one opening are sent to quieter ones', () => {
  const { h, sv } = room(1);
  sv.phase = 1;
  for (let i = 0; i < 8; i++) {
    const f = sv.spawnFoe(KIND_COMMON, 0)!;
    f.state = ST_WALK;
  }
  advance(h, 0.3);
  const ops = new Set(sv.foes.map((f) => f.op));
  assert.ok(ops.size >= 2, `spread over ${ops.size} openings`);
});

test('the frame stays inside the relay limit with every kind, four players and all the new fields', () => {
  const { h, hands, sv } = room(4);
  for (let i = 0; i < 24; i++) sv.spawnFoe(i % FOES.length, i % 6, [-5 + (i % 8), -3 + Math.floor(i / 8)], true);
  sv.special = 3;
  for (const p of sv.players.values()) Object.assign(p, { points: 99999999, cards: 255, offer: [1, 2, 3], lives: 3, kills: 99999, dmg: 99999999, revives: 99, repairs: 999, downs: 99, ready: true });
  sv.exitOpen = true;
  sv.iron = true;
  let worst = 0;
  for (let i = 0; i < 30; i++) {
    for (const m of h.buildSnapshot()) {
      worst = Math.max(worst, m.length);
      assert.ok(parseWorld(JSON.parse(m)), 'every part parses');
    }
    advance(h, 0.05);
  }
  console.log(`largest frame, 4 players and 24 foes of every kind: ${worst} bytes`);
  assert.ok(worst <= 4096, `frame ${worst}`);
  void hands;
});

test('a new host keeps lives, cards, traps, the sled, the iron straps and who has been paid for what', () => {
  const { h, hands, sv } = room(2);
  const [a] = [...sv.players.values()];
  Object.assign(a, { lives: 2, cards: 0b101, kills: 12, dmg: 1234, revives: 3, repairs: 4, downs: 1, points: 910 });
  sv.iron = true;
  sv.exitOpen = true;
  sv.traps.fire(1, a.slot, 1);
  advance(h, 0.5);
  const roster = parseRoster(JSON.parse(h.buildRoster()))!;
  const snap = parseWorld(JSON.parse(h.buildSnapshot()[0]))!;
  const recs = new Map(snap.e.map((r) => [r.slot, r]));
  const next = new Host(instanceOf(0), { rnd: mulberry32(9), bots: BOTS_OFF });
  next.adopt(roster, recs, new Map([['p0', 'Player 0'], ['p1', 'Player 1']]), 100, undefined, snap.z!.foes);
  const nsv = svOf(next);
  const b = nsv.players.get(a.slot)!;
  assert.equal(b.lives, 2);
  assert.equal(b.cards, 0b101);
  assert.equal(b.kills, 12);
  assert.equal(b.revives, 3);
  assert.equal(b.repairs, 4);
  assert.ok(Math.abs(b.dmg - 1230) <= 10, 'damage is kept to the nearest ten');
  assert.equal(nsv.iron, true);
  assert.equal(nsv.exitOpen, true);
  assert.ok(nsv.traps.running[1] > 0 || nsv.traps.cooldown[1] > 0, 'the lever stays pulled');
  void hands;
});

test('a late joiner during the night seats as a spectator or a player and the frame still parses', () => {
  const { h, sv } = room(4);
  const late = new Hand(h, 'p9', 'Late');
  late.send(64);
  advance(h, 1);
  const w = parseWorld(JSON.parse(h.buildSnapshot()[0]));
  assert.ok(w && w.z);
  assert.ok(sv.players.size >= 4);
});

test('hostile frames with out-of-range new fields are refused', () => {
  const { h } = room(1);
  const raw = JSON.parse(h.buildSnapshot()[0]);
  const z = raw.z;
  assert.ok(parseWorld(raw)!.z);
  for (const bad of [{ ...z, ex: 99 }, { ...z, pd: 101 }, { ...z, tr: [1e9] }, { ...z, tr: Array.from({ length: 40 }, () => 1) }, { ...z, p: [[...z.p[0].slice(0, 5), -5, 1e12]] }]) {
    assert.equal(parseWorld({ ...raw, z: bad }), null, JSON.stringify(bad).slice(0, 80));
  }
});

test('the wire version moved with the message shapes', () => {
  assert.equal(PROTO, 9);
  assert.equal(sameVersion({ pv: PROTO }), true);
  assert.equal(sameVersion({ pv: PROTO - 1 }), false);
});

test('nowhere in the station is out of reach: a foe climbs to the loft and hits whoever stands there', () => {
  const { h, hands, sv } = room(1, 5, FROSTLINE_MAP);
  const before = hands[0].ent.hp;
  sv.spawnFoe(KIND_COMMON, 0, [-4, 14], true);
  for (let i = 0; i < 400 && hands[0].ent.hp === before; i++) {
    stand(hands[0], -11, 16, LOFT_Y);
    advance(h, 0.1);
  }
  assert.ok(hands[0].ent.hp < before, 'hit on the loft');
  for (const b of h.world.boxes) if (!b.hidden && !b.ramp && b.gate === undefined && b.y0 === 0 && b.y1 < LOFT_Y && b.color !== KIND.bluff) assert.ok(b.y1 < REACH_UP, `the top at ${b.y1} can be reached from the floor`);
});

test('every opening lets a foe in onto clear floor, and none starts inside a rock', () => {
  const { h } = room(1);
  for (const o of OPENINGS) {
    const [x, z] = insideOf(o, 1.35);
    assert.equal(overlapping(h.world, x, 0.01, z, 1.8), false, `opening ${o.id} lands inside something`);
    for (const [sx, sz] of spawnSpots(o)) assert.equal(overlapping(h.world, sx, 0.01, sz, 1.8), false, `opening ${o.id} starts inside something`);
  }
});

test('the mystery crate only ever gives a weapon you can hold and no wall sells', () => {
  const { h, hands, sv } = room(1);
  powered(sv);
  const p = [...sv.players.values()][0];
  const s = station('crate');
  sv.doors |= 4;
  sv.applyWorld();
  stand(hands[0], ...near(s));
  const seen = new Set<number>();
  for (let i = 0; i < 60; i++) {
    p.owned = 1;
    p.points = CRATE_COST;
    press(h, hands[0]);
    if (p.points !== 0) continue;
    advance(h, BOX_ROLL_SECS);
    seen.add(p.box);
    press(h, hands[0]);
    assert.equal(p.box, BOX_NONE);
  }
  for (const w of seen) {
    assert.ok(w > 0 && WEAPONS[w] && ![8, 9, 10].includes(w), `gave ${w}`);
    assert.ok(!STATIONS.some((o) => o.kind === 'wall' && o.item === w), `${WEAPONS[w].name} is on a wall`);
  }
  assert.ok([CINDER, COMET, SUNLANCE].every((w) => seen.has(w)), 'all three of its own guns come up');
  assert.equal(p.points, 0, 'the crate was used');
});

test('a reward waits for the next break instead of being taken in a fight', () => {
  const { h, hands, sv } = room(1);
  const p = [...sv.players.values()][0];
  p.offer = [0, 1, 2];
  sv.phase = PHASE_ON;
  sv.queue = [0];
  assert.deepEqual(sv.frame().players[0].offer, [], 'pages show nothing to pick');
  hands[0].cardKey = 1;
  hands[0].send();
  assert.equal(p.cards, 0);
  hands[0].cardKey = 0;
  hands[0].send();
  sv.phase = PHASE_PREP;
  hands[0].cardKey = 1;
  hands[0].send();
  assert.equal(p.cards, 1);
  void h;
});

test('the host reloads as fast as the page does with the quick hands card', () => {
  const { h, hands, sv } = room(1);
  const p = [...sv.players.values()][0];
  for (let i = 0; i < CARDS.length; i++) {
    p.cards = 1 << i;
    assert.equal(SURVIVAL.reloadScale!(h, hands[0].ent), reloadShare(p), CARDS[i].name);
  }
});

test('a new host keeps a win a win', () => {
  const { sv } = room(1);
  sv.won = true as typeof sv.won;
  const saved = sv.save();
  const other = room(1, 9).sv;
  other.restore(saved, []);
  assert.equal(other.won, sv.won);
});
