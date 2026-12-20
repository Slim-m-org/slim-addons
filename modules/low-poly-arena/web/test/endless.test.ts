import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF, SIM_DT } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { KIND_BOSS, KIND_BRUTE, KIND_COMMON, KIND_SKITTER, KIND_WAILER, ST_DYING, growth } from '../src/survival/foes.ts';
import { svOf } from '../src/survival/game.ts';
import { PHASE_ON, parseSave, saveToWire } from '../src/survival/pack.ts';
import { runSummon } from '../src/survival/gamesteps.ts';
import { planWave, spawnGap, totalOf } from '../src/survival/waves.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { advance, Hand } from './survivalbot.ts';
import { NIGHT_MAP } from './nightmap.ts';

// How many on the field when some fall, and how many of them.
for (const [at, down] of [[20, 99], [24, 12], [24, 9], [24, 1]]) test(`every foe of a late rush turns up when ${down} fall at ${at}`, () => {
  const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
  const hands = Array.from({ length: 4 }, (_, i) => new Hand(h, `p${i}`, `P${i}`));
  h.setMode(MODES.indexOf(SURVIVAL), NIGHT_MAP);
  for (const hand of hands) hand.send(64);
  advance(h, 0.5);
  const sv = svOf(h);
  sv.hurt = () => undefined;
  sv.wave = 18;
  sv.breakMs = 1;
  advance(h, 0.2);
  assert.equal(sv.phase, PHASE_ON);
  const seen = new Set<number>();
  let called = 0;
  const spawn = sv.spawnFoe.bind(sv);
  const planned = sv.queue.length + sv.foes.length;
  sv.spawnFoe = (...a: Parameters<typeof spawn>) => { const f = spawn(...a); if (!f) called++; return f; };
  const leftOf = (): number => sv.queue.length + sv.foes.filter((f) => f.state !== ST_DYING).length;
  let left = leftOf();
  let vanished = 0;
  for (let i = 0; i < 240 / SIM_DT && sv.phase === PHASE_ON; i++) {
    for (const f of sv.foes) seen.add(f.seq);
    // Everything that has been on the field for a moment falls at once, the way a grenade or a trap takes a crowd.
    const alive = sv.foes.filter((f) => f.state !== ST_DYING);
    let fell = 0;
    if (alive.length >= at || sv.queue.length === 0) for (const f of alive.slice(0, down)) { f.state = ST_DYING; f.t = 0; fell++; }
    h.step(SIM_DT);
    const now = leftOf();
    if (now < left - fell) vanished += left - fell - now;
    left = now;
  }
  assert.equal(called, 0, `${called} foes had nowhere to go`);
  assert.equal(vanished, 0, `the count fell by ${vanished} with nobody killed`);
  assert.ok(seen.size >= planned, `${seen.size} of ${planned} came`);
});

test('a call never makes a wave longer while there are foes still to come', () => {
  const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
  new Hand(h, 'p0', 'P').send(64);
  h.setMode(MODES.indexOf(SURVIVAL), NIGHT_MAP);
  advance(h, 0.5);
  const sv = svOf(h);
  const wailer = sv.spawnFoe(KIND_WAILER)!;
  const left = (): number => sv.queue.length + sv.foes.length;
  sv.queue = [KIND_BRUTE, KIND_COMMON, KIND_SKITTER];
  const before = left();
  runSummon(sv, wailer, KIND_SKITTER, 4);
  assert.equal(left(), before);
  assert.deepEqual(sv.queue, [KIND_BRUTE]);
  const boss = sv.spawnFoe(KIND_BOSS)!;
  const then = left();
  runSummon(sv, boss, KIND_SKITTER, 2);
  assert.equal(left(), then + 2, 'a boss with nobody left to call brings new ones');
});

test('in an endless night every wave is harder than the one like it five waves before', () => {
  for (const players of [1, 2, 3, 4]) {
    for (let w = 16; w <= 40; w++) {
      const before = growth(KIND_COMMON, w - 5, players);
      const now = growth(KIND_COMMON, w, players);
      assert.ok(now.hp >= before.hp * 1.25, `wave ${w} health ${now.hp} after ${before.hp}`);
      assert.ok(now.speed >= before.speed);
      assert.ok(totalOf(planWave(w, players)) >= totalOf(planWave(w - 5, players)), `wave ${w} crowd`);
      assert.ok(spawnGap(w, players) <= spawnGap(w - 5, players) + 1e-9, `wave ${w} gap`);
    }
  }
});

test('the clock of a run starts with the first wave and survives a new host', () => {
  const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
  new Hand(h, 'p0', 'P').send(64);
  h.setMode(MODES.indexOf(SURVIVAL), NIGHT_MAP);
  advance(h, 5);
  const sv = svOf(h);
  assert.equal(sv.frame().time, 0);
  sv.breakMs = 1;
  advance(h, 10);
  const f = sv.frame();
  assert.ok(Math.abs(f.time - 100) <= 2, `${f.time}`);
  assert.equal(f.crew, 1);
  const saved = parseSave(JSON.parse(JSON.stringify(saveToWire(sv.save()))));
  assert.equal(saved.time, f.time);
  assert.equal(saved.crew, 1);
});
