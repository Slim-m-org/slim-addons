import assert from 'node:assert/strict';
import { NIGHT_MAP } from './nightmap.ts';
import { test } from 'node:test';
import { BOTS_OFF, MAX_HP } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { render, takesOf } from '../src/sound/bank.ts';
import { STATION_SOUNDS } from '../src/survival/sounds.ts';
import { addCareer, cleanCareer, emptyCareer, Stats, type Career, type SharedStore } from '../src/stats.ts';
import { BUFF_EMBER, BUFF_HEARTH, BUFF_LANTERN, BUFF_THAW } from '../src/survival/buffs.ts';
import { CAST_CALL, CAST_LANE, CAST_SLAM, FOES, KIND_BOSS, KIND_BRUTE, KIND_CASTER, KIND_CRAWLER, KIND_SKITTER, ST_CAST, ST_CHARGE, ST_CHASE, ST_DROP, ST_SCALE, ST_STAGGER, ST_STUN, ST_WALK } from '../src/survival/foes.ts';
import { svOf, SurvivalGame } from '../src/survival/game.ts';
import { FROSTLINE_MAP, OPENINGS, STATIONS, spawnSpots } from '../src/survival/layout.ts';
import { PHASE_ON, packFoe, parseFrame, unpackFoe } from '../src/survival/pack.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { startLives, buyStation, forgeLevel, forgeMul, ownedList } from '../src/survival/shop.ts';
import { BOSS_EVERY, SPECIAL_BLACKOUT, SPECIAL_RUSH, SPECIAL_WHITEOUT, WIN_WAVE, isBossWave, planWave, specialOf, totalOf } from '../src/survival/waves.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { parseRoster, parseWorld } from '../src/wire.ts';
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

const place = (hand: Hand, x: number, z: number): void => {
  hand.ent.body.x = x;
  hand.ent.body.z = z;
  hand.ent.body.y = 0;
};

test('every fifth wave has a boss, three waves change the rules, and the rules come round again after the win wave', () => {
  for (const w of [5, 10, 15, 20, 25]) {
    assert.ok(isBossWave(w));
    assert.ok(planWave(w, 3).counts[KIND_BOSS] >= 1, `wave ${w}`);
  }
  assert.ok(!isBossWave(4) && !isBossWave(0));
  assert.equal(BOSS_EVERY, 5);
  assert.deepEqual([3, 7, 8].map(specialOf), [SPECIAL_WHITEOUT, SPECIAL_BLACKOUT, SPECIAL_RUSH]);
  assert.deepEqual([13, 12, 14, 18, 17, 19].map(specialOf), [SPECIAL_WHITEOUT, SPECIAL_BLACKOUT, SPECIAL_RUSH, SPECIAL_WHITEOUT, SPECIAL_BLACKOUT, SPECIAL_RUSH]);
  assert.equal(specialOf(5), 0);
  assert.equal(planWave(7, 4).counts[KIND_CASTER], 0, 'no casters in the dark');
  assert.ok(planWave(9, 2).counts[KIND_CASTER] >= 1);
  assert.equal(planWave(5, 2).counts[KIND_CASTER], 0, 'the first boss comes with a small crowd only');
  const white = planWave(3, 3);
  assert.equal(white.counts[KIND_BRUTE], 0);
  assert.ok(white.counts[KIND_SKITTER] + white.counts[KIND_CRAWLER] > totalOf(white) * 0.35, 'a whiteout is a swarm');
  assert.equal(SPECIAL_WHITEOUT + 1, SPECIAL_BLACKOUT);
  assert.equal(WIN_WAVE, 10);
  for (let w = 1; w <= 60; w++) assert.ok(totalOf(planWave(w, 4)) <= 130, `wave ${w} is not absurd`);
});

test('a hit pays by what it did, so a fast gun does not out-earn a slow one', async () => {
  const { hitPoints } = await import('../src/survival/waves.ts');
  assert.ok(hitPoints(9) < hitPoints(14));
  assert.equal(hitPoints(500), 10);
  assert.equal(hitPoints(0.2), 1);
});

test('a Sleetcaster lane hurts whoever is on it when it lands and misses whoever stepped off', () => {
  const { h, hands, sv } = room(2, 5, FROSTLINE_MAP);
  const [a, b] = hands;
  place(a, 7, -3);
  place(b, 10, -3);
  const f = sv.spawnFoe(KIND_CASTER, 1, [7, 2.5])!;
  Object.assign(f.body, { x: 7, y: 0, z: 2.5 });
  f.state = ST_CAST;
  f.cast = CAST_LANE;
  f.t = 0;
  f.target = a.ent.slot;
  f.yaw = 0;
  advance(h, 1.0);
  assert.ok(f.locked, 'the aim is fixed before it lands');
  assert.equal(a.ent.hp, MAX_HP, 'nothing yet');
  advance(h, 0.4);
  assert.ok(a.ent.hp < MAX_HP, 'the one on the lane is hit');
  assert.equal(b.ent.hp, MAX_HP, 'the one beside it is not');
});

test('stepping off the lane after the aim is fixed saves you, and a wall stops it', () => {
  const { h, hands, sv } = room(2);
  const [a, b] = hands;
  place(a, 7, -3);
  place(b, 7, -7);
  const f = sv.spawnFoe(KIND_CASTER, 1, [7, 2.5])!;
  Object.assign(f.body, { x: 7, y: 0, z: 2.5 });
  Object.assign(f, { state: ST_CAST, cast: CAST_LANE, t: 0, target: a.ent.slot, yaw: 0 });
  advance(h, 1.0);
  place(a, 9.5, -3);
  advance(h, 0.4);
  assert.equal(a.ent.hp, MAX_HP, 'it fired where you were');
  assert.equal(b.ent.hp, MAX_HP, 'the wall in the way took it');
});

test('Old Winter slams a ring and calls skitters, and the slam spares anyone outside it', () => {
  const { h, hands, sv } = room(2, 5, FROSTLINE_MAP);
  const [a, b] = hands;
  place(a, 2, 0);
  place(b, 6, 0);
  const boss = sv.spawnFoe(KIND_BOSS, 0, [0, 0])!;
  Object.assign(boss.body, { x: 0, y: 0, z: 0 });
  Object.assign(boss, { state: ST_CAST, cast: CAST_SLAM, t: 0, target: a.ent.slot });
  advance(h, 1.6);
  assert.ok(a.ent.hp < MAX_HP - 30, 'inside the ring');
  assert.equal(b.ent.hp, MAX_HP, 'outside it');
  sv.foes = [boss];
  const before = sv.foes.length;
  Object.assign(boss, { state: ST_CAST, cast: CAST_CALL, t: 0, cd: 0 });
  advance(h, 1.8);
  assert.equal(sv.foes.filter((f) => f.kind === KIND_SKITTER).length, 3);
  assert.equal(sv.foes.length, before + 3);
});

test('a gift picked up gives the whole team its effect for a while and then runs out', () => {
  const { h, hands, sv } = room(2);
  const [a, b] = hands;
  place(a, -3, 0);
  place(b, 3, 0);
  sv.gifts.leave(BUFF_EMBER, -3, 0.4);
  assert.equal(sv.frame().drops.length, 1);
  advance(h, 0.2);
  assert.equal(sv.frame().drops.length, 0, 'it was taken');
  assert.ok(sv.gifts.active(BUFF_EMBER), 'and the team has it, not only the one who walked over it');
  assert.equal(sv.frame().buffs[0].type, BUFF_EMBER);
  advance(h, 26);
  assert.ok(!sv.gifts.active(BUFF_EMBER));
  sv.gifts.leave(BUFF_THAW, 20, 20);
  advance(h, 23);
  assert.equal(sv.frame().drops.length, 0, 'one nobody takes fades');
});

test('Ember Tin, Gold Lantern and Hearth Smoke change damage dealt, points earned and damage taken', () => {
  const { hands, sv, h } = room(1);
  const [a] = hands;
  place(a, -3, 0);
  const p = sv.players.get(a.ent.slot)!;
  const f = sv.spawnFoe(0, 0, [0, 0])!;
  Object.assign(f.body, { x: -0.5, y: 0, z: 0 });
  f.state = ST_WALK;
  const shoot = (): { dmg: number; pts: number } => {
    f.hp = f.max = 1e6;
    const before = p.points;
    sv.fire.pellet(a.ent, [-3, 1.2, 0], [1, 0, 0], 40, h.t, 0);
    sv.fire.shotEnd(a.ent);
    return { dmg: 1e6 - f.hp, pts: p.points - before };
  };
  const base = shoot();
  sv.gifts.grant(BUFF_EMBER);
  assert.ok(Math.abs(shoot().dmg / base.dmg - 1.5) < 0.01, 'Ember hits half again as hard');
  sv.gifts.reset();
  sv.gifts.grant(BUFF_LANTERN);
  assert.equal(shoot().pts, base.pts * 2, 'Lantern doubles what a hit pays');
  sv.gifts.reset();
  sv.hurt(a.ent.slot, 40, f);
  const plain = MAX_HP - a.ent.hp;
  a.ent.hp = MAX_HP;
  sv.gifts.grant(BUFF_HEARTH);
  sv.hurt(a.ent.slot, 40, f);
  assert.ok(Math.abs(MAX_HP - a.ent.hp - plain / 2) <= 0.5, 'Hearth halves it, to the nearest point');
});

test('Thaw Bell slows every foe', () => {
  const walked = (thaw: boolean): number => {
    const { h, hands, sv } = room(1);
    place(hands[0], 4, 1);
    const f = sv.spawnFoe(0, 0, [-4, 1])!;
    Object.assign(f.body, { x: -4, y: 0, z: 1 });
    f.state = ST_CHASE;
    if (thaw) sv.gifts.grant(BUFF_THAW);
    advance(h, 1.5);
    return Math.hypot(f.body.x + 4, f.body.z - 1);
  };
  const slow = walked(true);
  const fast = walked(false);
  assert.ok(slow > 0.5 && slow < fast * 0.7, `${slow} against ${fast}`);
});

test('the forge sharpens the weapon in hand five times, each dearer, and every level hits harder', () => {
  const { h, hands, sv } = room(1);
  const [a] = hands;
  const p = sv.players.get(a.ent.slot)!;
  p.points = 100000;
  a.ent.weapon = 0;
  const forge = STATIONS.find((s) => s.kind === 'forge')!;
  let spent = 0;
  for (let level = 1; level <= 5; level++) {
    const before = p.points;
    assert.ok(buyStation(p, a.ent, forge.id), `level ${level}`);
    assert.equal(forgeLevel(p.wl, 0), level);
    assert.ok(before - p.points > spent, 'dearer each time');
    spent = before - p.points;
  }
  assert.ok(!buyStation(p, a.ent, forge.id), 'five is the last');
  assert.equal(forgeLevel(p.wl, 1), 0, 'the other guns are untouched');
  assert.ok(Math.abs(forgeMul(p.wl, 0) - 2) < 1e-9);
  void h;
});

test('the weapons of 0.5.0 can be bought at the walls, and the host lets you fire them', () => {
  const { h, hands, sv } = room(1);
  const [a] = hands;
  const p = sv.players.get(a.ent.slot)!;
  p.points = 100000;
  const walls = STATIONS.filter((s) => s.kind === 'wall');
  assert.deepEqual(walls.map((s) => s.item).sort((x, y) => x - y), [1, 2, 4, 5, 6, 7, 11, 12, 13, 14]);
  for (const s of walls) {
    assert.ok(buyStation(p, a.ent, s.id));
    assert.ok(h.loadoutOf(a.ent).includes(s.item));
    assert.deepEqual(h.loadoutOf(a.ent), ownedList(p.owned));
    const z = parseFrame(JSON.parse(JSON.stringify((SURVIVAL.frame as (x: Host) => unknown)(h))));
    assert.equal(z.players[0].owned, p.owned, 'every weapon bit reaches the other pages');
  }
});

test('a spare life brings you back up on your feet and is spent, then the next fall is a real one', () => {
  const { hands, sv } = room(1);
  const [a] = hands;
  const p = sv.players.get(a.ent.slot)!;
  const f = sv.spawnFoe(0, 0, [-3, 0])!;
  assert.equal(p.lives, startLives(1), 'a lone player starts with spare lives');
  p.lives = 1;
  sv.hurt(a.ent.slot, 500, f);
  assert.equal(p.st, 0, 'still on your feet');
  assert.equal(a.ent.hp, 50);
  assert.equal(p.lives, 0, 'and the life is spent');
  sv.hurt(a.ent.slot, 500, f);
  assert.equal(p.st, 0, 'a moment to get clear first');
  a.ent.protectUntil = 0;
  sv.hurt(a.ent.slot, 500, f);
  assert.equal(p.st, 1, 'the next time you go down');
  assert.ok(startLives(1) > startLives(2) && startLives(2) > startLives(3) && startLives(4) === 0, 'fewer players, more spare lives');
});

test('a foe that cannot get anywhere is put back outside so a wave can always end', () => {
  const { h, sv } = room(1);
  const op = OPENINGS[7];
  const f = sv.spawnFoe(KIND_SKITTER, 7, [op.x + op.dx * 6, op.z + op.dz * 6])!;
  Object.assign(f.body, { x: op.x + op.dx * 6, y: 0, z: op.z + op.dz * 6 });
  f.lost = 12;
  advance(h, 0.1);
  const at = OPENINGS.find((o) => spawnSpots(o).some(([x, z]) => Math.hypot(f.body.x - x, f.body.z - z) < 0.01));
  assert.ok(at, `put back at ${f.body.x}, ${f.body.z}, which is outside no opening`);
  assert.equal(f.op, at.id);
  assert.equal(f.lost, 0);
});

test('every kind, every state, the roof height and the extra bits survive the wire', () => {
  for (let kind = 0; kind < FOES.length; kind++) {
    for (const state of [0, 3, 6, ST_CAST, ST_STAGGER, ST_CHARGE, ST_SCALE, ST_DROP, ST_STUN]) {
      for (const y of [0, 2.3, 4.9]) {
        const r = unpackFoe(...packFoe({ id: 31, kind, state, x: 3.2, y, z: -4.1, yaw: 1, hp: 15, ph: 2 }));
        assert.equal(r.kind, kind);
        assert.equal(r.state, state);
        assert.equal(r.id, 31);
        assert.equal(r.hp, 15);
        assert.ok(Math.abs(r.y - y) <= 0.05, `height ${r.y} for ${y}`);
        assert.ok(Math.abs(r.x - 3.2) <= 0.02 && Math.abs(r.z + 4.1) <= 0.02);
      }
    }
  }
  const { h } = room(1);
  const raw = JSON.parse(h.buildSnapshot()[0]);
  assert.ok(parseWorld(raw)!.z);
  for (const bad of [{ ...raw.z, sp: 4 }, { ...raw.z, bf: [[9, 1]] }, { ...raw.z, dp: [[0, 999, 0, 1]] }, { ...raw.z, dp: Array.from({ length: 7 }, () => [0, 1, 1, 1]) }, { ...raw.z, bd: [2 ** 40] }]) assert.throws(() => parseFrame(bad));
});

test('a new host carries on with the gifts, the special wave, the sharpened weapons and the boss it last saw', () => {
  const { h, hands, sv } = room(2);
  sv.wave = 6;
  sv.phase = PHASE_ON;
  sv.special = 2;
  sv.queue = [2, 2, 2];
  const boss = sv.spawnFoe(KIND_BOSS, 0, [-8, -1.5])!;
  const caster = sv.spawnFoe(KIND_CASTER, 1, [0, -9])!;
  const p0 = sv.players.get(hands[0].ent.slot)!;
  p0.owned = 255;
  p0.wl = (3 << 0) | (5 << 18);
  p0.upg = 31;
  sv.gifts.grant(BUFF_THAW);
  sv.gifts.leave(BUFF_EMBER, 4, 4);
  advance(h, 0.5);
  const roster = parseRoster(JSON.parse(h.buildRoster()))!;
  const snap = parseWorld(JSON.parse(h.buildSnapshot()[0]))!;
  const recs = new Map(snap.e.map((r) => [r.slot, r]));
  const next = new Host(instanceOf(0), { rnd: mulberry32(9), bots: BOTS_OFF });
  next.adopt(roster, recs, new Map([['p0', 'Player 0'], ['p1', 'Player 1']]), 100, undefined, snap.z!.foes);
  const nsv = svOf(next);
  assert.equal(nsv.special, 2);
  assert.ok(nsv.gifts.active(BUFF_THAW));
  assert.equal(nsv.gifts.drops.length, 1);
  assert.equal(nsv.gifts.drops[0].type, BUFF_EMBER);
  const q = nsv.players.get(next.byPeer('p0')!.slot)!;
  assert.equal(q.owned, 255);
  assert.equal(q.wl, p0.wl);
  assert.equal(q.upg, 31);
  assert.ok(nsv.foes.some((f) => f.kind === KIND_BOSS), 'the boss is still there');
  assert.ok(nsv.foes.some((f) => f.kind === KIND_CASTER), 'and the caster');
  assert.equal(nsv.queue.filter((k) => k === 2).length + nsv.foes.filter((f) => f.kind === 2).length, 3, 'the heavies still to come are still to come');
  void boss;
  void caster;
});

test('lifetime numbers: a night is counted, the best wave is kept, and an older save still loads', async () => {
  const old = cleanCareer({ kills: 7, minutes: 3, longest: 40 });
  assert.equal(old.nights, 0);
  assert.equal(old.wave, 0);
  assert.equal(old.kills, 7);
  const rows = new Map<string, Career>([['me', old]]);
  const db: SharedStore = {
    update: async (_k, change) => {
      const value = change(rows.get('me') ?? null);
      rows.set('me', value);
      return { value };
    },
    list: async () => [],
  };
  const s = new Stats(() => db);
  s.night(9);
  s.night(4);
  assert.ok(await s.flush(1, true));
  const saved = rows.get('me')!;
  assert.equal(saved.nights, 2);
  assert.equal(saved.wave, 9);
  assert.equal(saved.kills, 7, 'what was there stays');
  assert.equal(addCareer(saved, { ...emptyCareer(), wave: 5 }).wave, 9, 'a best never goes down');
});

test('the new sounds are audible, short, and do not sit far from the old ones in level', () => {
  const rate = 48000;
  const names = Object.keys(STATION_SOUNDS);
  const rms = new Map<string, number>();
  for (const name of names) {
    const d = render(name, rate, mulberry32(3));
    const level = Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
    rms.set(name, level);
    assert.ok(d.length / rate <= 3.1, `${name} runs ${d.length / rate} s`);
    assert.ok(level > 0.04, `${name} is nearly silent (rms ${level})`);
    assert.ok(takesOf(name) >= 1);
  }
  const old = [...rms].filter(([n]) => ['sv-rip', 'sv-growl', 'sv-strike', 'sv-horn', 'sv-shatter'].includes(n)).map(([, v]) => v);
  const mean = old.reduce((a, b) => a + b, 0) / old.length;
  for (const [name, level] of rms) assert.ok(level > mean * 0.25 && level < mean * 3.5, `${name} rms ${level.toFixed(3)} against ${mean.toFixed(3)}`);
  console.log([...rms].map(([n, v]) => `${n} ${v.toFixed(3)}`).join(', '));
});
