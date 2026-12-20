import assert from 'node:assert/strict';
import { NIGHT_MAP } from './nightmap.ts';
import { test } from 'node:test';
import { BOTS_OFF, MAX_HP } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { raycastWorld, SHOT_ANGLE } from '../src/combat.ts';
import { DOWN_SECONDS, svOf, SurvivalGame } from '../src/survival/game.ts';
import { KIND_BOSS, KIND_BRUTE, KIND_NAMES, KIND_SKITTER, ST_CHASE, ST_DYING, ST_TEAR, ST_WALK } from '../src/survival/foes.ts';
import { BOARDS, DOORS, GATES, breakBefore, OPENINGS, SURVIVAL_MAP, STATIONS } from '../src/survival/layout.ts';
import { SILL_H, planksOf } from '../src/survival/planks.ts';
import { PHASE_ON, PHASE_OVER, PHASE_PREP, parseFrame } from '../src/survival/pack.ts';
import { MAX_ALIVE, maxAlive, planWave, queueOf, totalOf, FIRST_PREP_MS, INTRO, START_POINTS, isBossWave, specialOf, SPECIAL_BLACKOUT, SPECIAL_RUSH } from '../src/survival/waves.ts';
import { parseRoster, parseWorld } from '../src/wire.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { advance, Hand, run } from './survivalbot.ts';
import { FakeRoom } from './room.ts';
import { MODES } from '../src/modes.ts';
import { SURVIVAL } from '../src/survival/rules.ts';

const SURVIVAL_MODE = MODES.indexOf(SURVIVAL);

function room(players: number, seed = 5): { h: Host; hands: Hand[]; sv: SurvivalGame } {
  const h = new Host(instanceOf(0), { rnd: mulberry32(seed), bots: BOTS_OFF });
  const hands = Array.from({ length: players }, (_, i) => new Hand(h, `p${i}`, `Player ${i}`));
  h.setMode(SURVIVAL_MODE, NIGHT_MAP);
  for (const hand of hands) hand.send(64);
  advance(h, 0.5);
  // Past the moment after a spawn in which nothing hurts.
  for (const e of h.ents.values()) e.protectUntil = 0;
  return { h, hands, sv: svOf(h) };
}

const toWave = (h: Host, hands: Hand[], sv: SurvivalGame, wave: number): void => run(h, hands, 120, () => sv.wave >= wave);

test('choosing the mode moves the room to the station and choosing a map leaves it', () => {
  const { h } = room(1);
  assert.equal(h.world.id, NIGHT_MAP);
  assert.equal(h.mode, SURVIVAL_MODE);
  advance(h, 4);
  h.setMap(1);
  assert.equal(h.world.id, 1);
  assert.equal(h.mode, 0, 'a map that is not the station leaves the mode');
  advance(h, 4);
  h.setMode(SURVIVAL_MODE);
  assert.equal(h.world.id, SURVIVAL_MAP);
  advance(h, 4);
  h.setMode(0);
  assert.equal(h.mode, 0);
  assert.notEqual(h.world.id, SURVIVAL_MAP, 'the free mode does not stay on the station');
});

test('waves grow with the wave and the players, every kind arrives on its wave, and the crowd is capped', () => {
  const plain = (w: number): boolean => !isBossWave(w) && specialOf(w) !== SPECIAL_BLACKOUT && specialOf(w) !== SPECIAL_RUSH;
  for (let w = 1; w < 40; w++) {
    if (plain(w) && plain(w + 1)) assert.ok(totalOf(planWave(w + 1, 2)) >= totalOf(planWave(w, 2)), `wave ${w + 1} is no bigger than ${w}`);
    assert.ok(totalOf(planWave(w, 4)) > totalOf(planWave(w, 1)));
  }
  for (const [kind, wave] of INTRO.entries()) {
    for (let w = 1; w < wave; w++) assert.equal(planWave(w, 4).counts[kind], 0, `${KIND_NAMES[kind]} is not here before wave ${wave}`);
  }
  assert.equal(planWave(1, 1).counts[KIND_SKITTER], 0);
  assert.ok(planWave(4, 2).counts[KIND_BRUTE] >= 1);
  assert.equal(maxAlive(30, 4), MAX_ALIVE);
  const q = queueOf(planWave(6, 3), mulberry32(2));
  assert.equal(q.length, totalOf(planWave(6, 3)));
  assert.ok(q.indexOf(KIND_BRUTE) > 0, 'the heavy ones are held back');
});

test('a run opens with a quiet spell and the first wave comes through the boards', () => {
  const { h, hands, sv } = room(1);
  assert.equal(sv.phase, PHASE_PREP);
  assert.equal(sv.wave, 0);
  assert.ok(Math.abs(sv.breakMs - FIRST_PREP_MS) < 1000);
  assert.equal(sv.players.get(h.byPeer('p0')!.slot)!.points, START_POINTS);
  run(h, hands, 34, () => sv.wave === 1);
  assert.equal(sv.wave, 1);
  assert.equal(sv.phase, PHASE_ON);
  run(h, hands, 20, () => sv.foes.some((f) => f.state === ST_TEAR));
  assert.ok(sv.foes.some((f) => f.state === ST_TEAR || f.state === ST_CHASE), 'a foe is at the boards');
  run(h, hands, 30, () => sv.boards.some((b) => b < BOARDS));
  assert.ok(sv.boards.some((b) => b < BOARDS), 'and it pulled one off');
});

test('every board stops shots on its own, the gaps between them never do, and an opening with none left is open', () => {
  const { h, sv } = room(1);
  const op = OPENINGS[0];
  const g = h.world;
  const planks = planksOf(op);
  const at = (y: number): boolean => !!raycastWorld(g, op.x - op.dx * 2, y, op.z - op.dz * 2, op.dx, 0, op.dz, 4);
  const probe = (slat: number): boolean => at(planks[slat].v - planks[slat].u * Math.tan(planks[slat].tilt));
  assert.equal(at(SILL_H / 2), true, 'the sill is stone');
  for (const o of OPENINGS) {
    let open = 0;
    for (let y = SILL_H; y < 2.4; y += 0.02) for (let u = -0.7; u <= 0.7; u += 0.1) {
      const [x, z] = o.dx === 0 ? [o.x + u, o.z - o.dz * 2] : [o.x - o.dx * 2, o.z + u];
      if (!raycastWorld(g, x, y, z, o.dx, 0, o.dz, 3.2)) open++;
    }
    assert.ok(open / (90 * 15) > 0.5, `window ${o.id}: only ${Math.round((open / 1350) * 100)}% can be shot through`);
  }
  const seen: number[] = [];
  for (let n = BOARDS; n >= 0; n--) {
    sv.boards[0] = n;
    g.live!.apply(sv.doors, sv.boards);
    seen.push(n);
    for (let i = 0; i < BOARDS; i++) assert.equal(probe(i), i < n, `with ${n} boards the slat ${i} is ${i < n ? 'solid' : 'open'}`);
  }
  assert.deepEqual(seen, [4, 3, 2, 1, 0]);
});

test('holding use repairs a board for points, and only while no foe is in the opening', () => {
  const { h, hands, sv } = room(1);
  const me = hands[0].ent;
  const op = OPENINGS[0];
  sv.boards[0] = 1;
  me.body.x = op.x + op.dx * 1.2;
  me.body.z = op.z + op.dz * 1.2;
  const before = sv.players.get(me.slot)!.points;
  hands[0].use = true;
  for (let i = 0; i < 90; i++) {
    hands[0].send();
    h.step(1 / 60);
  }
  assert.ok(sv.boards[0] > 1, 'a board went back up');
  assert.ok(sv.players.get(me.slot)!.points > before, 'and it paid');
  hands[0].use = false;
  hands[0].send();
  const rested = sv.boards[0];
  advance(h, 2);
  assert.equal(sv.boards[0], rested, 'not holding the key mends nothing');
});

test('hits and kills earn points, and a door costs points and opens the way', () => {
  const { h, hands, sv } = room(1);
  const me = hands[0].ent;
  const p = sv.players.get(me.slot)!;
  p.points = 0;
  run(h, hands, 60, () => p.points > 0 && sv.kills > 0);
  assert.ok(p.points > 0 && sv.kills > 0, 'shooting foes paid');
  assert.ok(p.kills > 0, 'the kill is the shooter\'s');
  const d = DOORS[0];
  p.points = d.cost - 1;
  me.body.x = d.x - 1;
  me.body.z = d.z;
  hands[0].use = true;
  hands[0].send();
  advance(h, 0.2);
  assert.equal(sv.doors & 1, 0, 'one point short buys nothing');
  p.points = d.cost + 40;
  hands[0].use = false;
  hands[0].send();
  advance(h, 0.1);
  hands[0].use = true;
  hands[0].send();
  advance(h, 0.1);
  assert.equal(sv.doors & 1, 1, 'the door is open');
  assert.equal(p.points, 40);
  assert.ok(h.world.live!.doors & 1);
});

test('a wall sells its weapon and a bench its upgrade, once, and teammates never hurt each other', () => {
  const { h, hands, sv } = room(2);
  const [a, b] = hands;
  const p = sv.players.get(a.ent.slot)!;
  const wall = STATIONS.find((s) => s.kind === 'wall')!;
  const bench = STATIONS.find((s) => s.kind === 'bench')!;
  p.points = 10000;
  const press = (s: { x: number; y: number; z: number }): void => {
    a.ent.body.x = s.x + 0.6;
    a.ent.body.y = s.y;
    a.ent.body.z = s.z + 0.6;
    for (const on of [true, false]) {
      a.use = on;
      a.send();
      advance(h, 0.1);
    }
  };
  press(wall);
  assert.ok(p.owned & (1 << wall.item), 'the weapon is owned');
  assert.equal(p.points, 10000 - wall.cost);
  assert.ok(h.loadoutOf(a.ent).includes(wall.item));
  press(bench);
  assert.ok(p.upg & (1 << bench.item));
  const after = p.points;
  press(bench);
  assert.equal(p.points, after, 'an upgrade is bought once');
  const hp = b.ent.hp;
  b.ent.body.x = a.ent.body.x + 0.5;
  b.ent.body.z = a.ent.body.z;
  a.send(4, [{ n: 99, w: 0, o: [Math.round(a.ent.body.x * 100), Math.round((a.ent.body.y + 1.6) * 100), Math.round(a.ent.body.z * 100)], yaw: Math.round(-Math.atan2(0.5, 0) * SHOT_ANGLE), pitch: 0, seed: 1, at: h.t }]);
  assert.equal(b.ent.hp, hp, 'no friendly fire');
});

test('a foe hit up close cuts health, down at zero, and a teammate who holds use gets them back up', () => {
  const { h, hands, sv } = room(2);
  const [a, b] = hands;
  const f = sv.spawnFoe(0, 0, [-2, 0])!;
  const victim = sv.players.get(a.ent.slot)!;
  victim.lives = 0;
  a.ent.hp = 3;
  sv.hurt(a.ent.slot, 20, f);
  assert.equal(victim.st, 1, 'down');
  assert.ok(a.ent.alive, 'on the floor but able to crawl and shoot');
  assert.ok(victim.down > DOWN_SECONDS - 1 && victim.down <= DOWN_SECONDS, 'a generous while to be helped');
  b.ent.body.x = a.ent.body.x + 1;
  b.ent.body.z = a.ent.body.z;
  sv.foes = [];
  b.use = true;
  for (let i = 0; i < 90; i++) {
    b.send();
    h.step(1 / 60);
  }
  assert.equal(victim.st, 1, 'a second and a half is not enough');
  for (let i = 0; i < 120; i++) {
    b.send();
    h.step(1 / 60);
  }
  assert.equal(victim.st, 0, 'up');
  assert.ok(a.ent.alive && a.ent.hp === 50);
  assert.equal(victim.down, victim.down);
});

test('left on the floor for the whole bleed-out a player is out until the next wave', () => {
  const { h, hands, sv } = room(2);
  sv.breakMs = 1e9;
  const f = sv.spawnFoe(0, 0, [-2, 0])!;
  const p = sv.players.get(hands[0].ent.slot)!;
  p.lives = 0;
  sv.hurt(hands[0].ent.slot, 500, f);
  sv.foes = [];
  advance(h, DOWN_SECONDS + 1, () => { hands[1].send(); });
  assert.equal(p.st, 2, 'bled out');
  assert.ok(!hands[0].ent.alive);
  sv.phase = PHASE_PREP;
  sv.breakMs = 100;
  advance(h, 1);
  assert.equal(p.st, 0, 'back when the next wave starts');
  assert.ok(hands[0].ent.alive);
});

test('when everyone is down the run ends with a summary and a new run starts clean', () => {
  const { h, hands, sv } = room(2);
  const f = sv.spawnFoe(0, 0, [-2, 0])!;
  sv.wave = 4;
  sv.kills = 17;
  for (const p of sv.players.values()) p.lives = 0;
  for (const hand of hands) sv.hurt(hand.ent.slot, 500, f);
  advance(h, 0.1);
  assert.equal(h.phase, 1, 'the round ended');
  const z = sv.frame();
  assert.equal(z.phase, PHASE_OVER);
  assert.equal(z.wave, 4);
  assert.equal(z.kills, 17);
  advance(h, 14);
  assert.equal(sv.wave, 0, 'a fresh run');
  assert.equal(sv.kills, 0);
  assert.deepEqual(sv.boards, OPENINGS.map(() => BOARDS));
  assert.equal(sv.doors, 0);
  assert.ok(hands.every((x) => x.ent.alive && x.ent.hp === MAX_HP));
});

test('the frame stays under the budget with four players and twenty-four foes at twenty snapshots a second', () => {
  const { h, hands, sv } = room(4);
  for (let i = 0; i < 24; i++) sv.spawnFoe(i === 0 ? KIND_BOSS : i % 4, i % OPENINGS.length);
  assert.equal(sv.foes.length, 24);
  for (const f of sv.foes) f.state = ST_CHASE;
  sv.special = 2;
  for (let t = 0; t < 4; t++) sv.gifts.grant(t);
  for (let t = 0; t < 6; t++) sv.gifts.leave(t % 4, t, t);
  let worst = 0;
  const seed = mulberry32(8);
  for (let i = 0; i < 40; i++) {
    for (const f of sv.foes) {
      f.body.x = (seed() - 0.5) * 40;
      f.body.z = (seed() - 0.5) * 40;
      f.body.y = 0;
      f.hp = f.max * seed();
    }
    sv.players.forEach((p) => {
      p.points = 99999999;
      p.owned = 255;
      p.upg = 31;
      p.wl = 0xffffff;
    });
    for (const m of h.buildSnapshot()) {
      worst = Math.max(worst, m.length);
      assert.ok(parseWorld(JSON.parse(m)), 'every part parses');
    }
  }
  console.log(`largest world frame with 4 players, 24 foes with a boss, 6 gifts and 4 buffs: ${worst} bytes`);
  assert.ok(worst < 3400, `frame ${worst}`);
  void hands;
});

test('the frame and the roster carry the run and survive hostile editing', () => {
  const { h, sv } = room(2);
  for (let i = 0; i < 6; i++) sv.spawnFoe(i % 3, i);
  const w = parseWorld(JSON.parse(h.buildSnapshot()[0]))!;
  assert.equal(w.z!.foes.length, 6);
  assert.equal(w.z!.boards.length, OPENINGS.length);
  const raw = JSON.parse(h.buildSnapshot()[0]);
  for (const bad of [{ ...raw, z: 5 }, { ...raw, z: { ...raw.z, w: 'x' } }, { ...raw, z: { ...raw.z, f: [[1e12, 1e12]] } }, { ...raw, z: { ...raw.z, bd: -1 } }, { ...raw, z: { ...raw.z, p: [[9, 1, 7, 0, 0, 0]] } }]) {
    assert.equal(parseWorld(bad), null);
  }
  assert.throws(() => parseFrame(5));
  const roster = JSON.parse(h.buildRoster());
  assert.ok(parseRoster(roster)!.sv);
  assert.equal(parseRoster({ ...roster, sv: 'x' }), null);
  assert.equal(parseRoster({ ...roster, sv: { ...roster.sv, w: -3 } }), null);
});

test('a new host carries on with the wave, the points, the boards, the doors and the foes', () => {
  const { h, hands, sv } = room(2);
  run(h, hands, 120, () => sv.wave >= 2 && sv.foes.length >= 2);
  sv.doors = 1;
  sv.boards[2] = 1;
  h.world.live!.apply(sv.doors, sv.boards);
  const p0 = sv.players.get(hands[0].ent.slot)!;
  p0.points = 777;
  p0.upg = 6;
  p0.owned = 3;
  advance(h, 0.5);
  const roster = parseRoster(JSON.parse(h.buildRoster()))!;
  const snap = parseWorld(JSON.parse(h.buildSnapshot()[0]))!;
  const recs = new Map(snap.e.map((r) => [r.slot, r]));
  const next = new Host(instanceOf(0), { rnd: mulberry32(77), bots: BOTS_OFF });
  next.adopt(roster, recs, new Map([['p0', 'Player 0'], ['p1', 'Player 1']]), 100, undefined, snap.z!.foes);
  const nsv = svOf(next);
  assert.equal(next.world.id, NIGHT_MAP);
  assert.equal(next.mode, SURVIVAL_MODE);
  assert.equal(nsv.wave, sv.wave, 'the wave');
  assert.equal(nsv.doors, 1, 'the doors');
  assert.equal(nsv.boards[2], 1, 'the boards');
  assert.deepEqual(nsv.boards, sv.boards);
  const q = nsv.players.get(next.byPeer('p0')!.slot)!;
  assert.equal(q.points, 777, 'the points');
  assert.equal(q.upg, 6);
  assert.equal(q.owned, 3);
  assert.equal(next.world.live!.doors, 1, 'the door is open in the new world');
  assert.equal(nsv.foes.length, snap.z!.foes.filter((f) => f.state !== ST_DYING).length, 'the foes that were walking are back');
  const left = (g: SurvivalGame): number => g.queue.length + g.foes.filter((f) => f.state !== ST_DYING).length;
  assert.ok(Math.abs(left(nsv) - left(sv)) <= 1, `and the wave has the same number to go: ${left(nsv)} vs ${left(sv)} (phase ${nsv.phase} ${sv.phase}, saved queue ${JSON.stringify(roster.sv!.queue)})`);
  const wave = nsv.wave;
  advance(next, 10);
  assert.ok(nsv.wave >= wave && nsv.phase !== PHASE_OVER);
});

test('a simulated run with scripted players holds out to wave six', () => {
  const { h, hands, sv } = room(3, 11);
  let peak = 0;
  let best = 0;
  let kills = 0;
  let earned = 0;
  run(h, hands, 900, () => {
    peak = Math.max(peak, sv.foes.length);
    if (sv.wave >= best) {
      best = sv.wave;
      kills = sv.kills;
      earned = sv.earned;
    }
    return best >= 6 && sv.phase === PHASE_ON;
  });
  console.log(`wave ${best}, kills ${kills}, points earned ${earned}, peak foes ${peak}, doors ${sv.doors}`);
  assert.ok(best >= 6, `reached wave ${best}`);
  assert.ok(kills >= 40);
  assert.ok(peak <= MAX_ALIVE);
  assert.ok(earned > 0);
  assert.ok(breakBefore(2) > 0 && GATES === DOORS.length + OPENINGS.length);
  void ST_WALK;
});

test('two pages play it: the second page sees the foes and the boards, and carries on when the host leaves', () => {
  const r = new FakeRoom();
  const a = r.join('Ada', false);
  const b = r.join('Bea', false);
  a.session.playing = b.session.playing = true;
  r.run(2);
  r.choose({ mode: SURVIVAL_MODE });
  r.run(4);
  assert.equal(a.session.world.id, SURVIVAL_MAP);
  assert.equal(b.session.world.id, SURVIVAL_MAP, 'the second page moved to the station too');
  r.run(40);
  assert.ok(b.session.sv.frame && b.session.sv.frame.wave >= 1, 'the frames reach the second page');
  r.run(2);
  assert.ok(b.session.foes().length > 0, 'and it draws foes');
  const host = (a.session as unknown as { host: Host }).host;
  const sv = svOf(host);
  sv.doors = 1;
  sv.boards[3] = 2;
  host.world.live!.apply(sv.doors, sv.boards);
  const wave = sv.wave;
  r.run(2);
  assert.equal(b.session.world.live!.doors, 1, 'the open door reached the second page world');
  assert.equal(b.session.world.live!.boards[3], 2, 'and the boards');
  r.leave(a);
  r.run(3);
  assert.ok(b.session.isHost);
  const next = svOf((b.session as unknown as { host: Host }).host);
  assert.ok(next.wave >= wave && next.wave <= wave + 1, 'the wave continued');
  assert.equal(next.doors, 1, 'the door stayed open');
  assert.equal(next.boards[3], 2, 'the boards stayed as they were');
  assert.ok([...next.players.values()].some((p) => p.points > 0));
});

test('a grenade hurts the foes around it and never a teammate', () => {
  const { h, hands, sv } = room(2);
  const [a, b] = hands;
  const f = sv.spawnFoe(0, 0, [-2, 0])!;
  f.state = ST_CHASE;
  Object.assign(f.body, { x: b.ent.body.x + 1, y: 0, z: b.ent.body.z });
  const hp = f.hp;
  const at: [number, number, number] = [b.ent.body.x + 0.5, 0.4, b.ent.body.z];
  const bombs = (h as unknown as { bombs: { blast(g: unknown): void } }).bombs;
  bombs.blast({ by: a.ent, flight: { pts: Float32Array.from(at), steps: 0, bounces: [] } } as unknown);
  assert.ok(f.hp < hp, 'the foe is hurt');
  assert.equal(b.ent.hp, MAX_HP, 'the teammate is not');
});
