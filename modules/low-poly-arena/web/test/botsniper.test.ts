import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVEL_EASY, LEVEL_HARD, LEVEL_LABELS, LEVEL_NORMAL } from '../src/botlevel.ts';
import { deadWithin, sightings } from './botduel.ts';
import { BotBrain } from '../src/bot.ts';
import { SNIPER } from '../src/combat.ts';
import { navOf, worldOf } from '../src/maps.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

const PINE = { map: 1, from: 40, to: 110 };
// The most often a person may be dead two seconds after a sniper bot first sees them: standing still, and on the move.
const BANDS: Array<[level: number, standing: number, moving: number]> = [[LEVEL_EASY, 0.03, 0.01], [LEVEL_NORMAL, 0.12, 0.05], [LEVEL_HARD, 0.2, 0.1]];

test('a sniper bot seldom kills within two seconds of seeing somebody at 40 to 110 m, and less often on the move', (t) => {
  for (const [level, standing, moving] of BANDS) {
    const [still, walking] = [0, 6].map((speed) => deadWithin(sightings({ ...PINE, level, speed, secs: 2.1, trials: 100 }), 2));
    t.diagnostic(`${LEVEL_LABELS[level]}: ${Math.round(still * 100)} % standing, ${Math.round(walking * 100)} % moving`);
    assert.ok(still <= standing, `${LEVEL_LABELS[level]} standing ${still}`);
    assert.ok(walking <= moving, `${LEVEL_LABELS[level]} moving ${walking}`);
  }
});

test('its scope glints well before the first shot, and its later shots are aimed too', () => {
  const seen = sightings({ ...PINE, level: LEVEL_HARD, speed: 0, secs: 8, trials: 60 });
  const glints = seen.filter((s) => s.glint < 1);
  assert.ok(glints.length > seen.length / 2, 'most are in the open from the start');
  assert.ok(glints.every((s) => s.died > s.glint + 1), 'at least a second of warning');
  const later = seen.flatMap((s) => s.hits.slice(1));
  assert.ok(later.length > 20 && later.filter(Boolean).length / later.length > 0.25, `${later.filter(Boolean).length} of ${later.length} later shots hit`);
});

test('the scope only steadies a bot at scoping range, up close it aims like a rifle bot', () => {
  const world = worldOf(0);
  const rms = (weapon: number, dist: number): number => {
    const brain = new BotBrain(world, navOf(0), mulberry32(7), 0.5, 0, LEVEL_EASY) as unknown as { resampleError(me: object, d: number, s: number): void; errYaw: number };
    const me = { x: 0, y: 0, z: 0, crouch: false, hp: 100, weapon, mag: 5 };
    let sum = 0;
    for (let i = 0; i < 200; i++) {
      brain.resampleError(me, dist, 0);
      sum += brain.errYaw ** 2;
    }
    return Math.sqrt(sum / 200);
  };
  assert.equal(rms(SNIPER, 8), rms(0, 8));
  assert.ok(rms(SNIPER, 40) < rms(0, 40) * 0.6);
});

interface Inner { resampleError(me: object, d: number, s: number): void; errYaw: number; onTarget: number; reactLeft: number; sees(): boolean; pickTarget(me: object, others: object[]): void }
const inner = (seed = 7): Inner => new BotBrain(worldOf(0), navOf(0), mulberry32(seed), 0.5, 0, LEVEL_EASY) as unknown as Inner;
const self = (weapon: number): object => ({ x: 0, y: 0, z: 0, crouch: false, hp: 100, weapon, mag: 5 });
const prey = { slot: 3, x: 0, y: 0, z: -40, crouch: false };

test('a scoped bot aims worse on a new target and settles within a few seconds', () => {
  const rms = (seen: number): number => {
    const b = inner();
    b.onTarget = seen;
    let sum = 0;
    for (let i = 0; i < 200; i++) {
      b.resampleError(self(SNIPER), 40, 0);
      sum += b.errYaw ** 2;
    }
    return Math.sqrt(sum / 200);
  };
  assert.ok(rms(0) > rms(8) * 1.5, `${rms(0)} then ${rms(8)}`);
});

test('picking a new target restarts the settling, and a sniper in hand waits before its first shot on any map', () => {
  const b = inner();
  b.sees = () => true;
  b.onTarget = 9;
  b.pickTarget(self(SNIPER), [prey]);
  assert.equal(b.onTarget, 0);
  const wait = (weapon: number): number => {
    const c = inner();
    c.sees = () => true;
    c.pickTarget(self(weapon), [prey]);
    return c.reactLeft;
  };
  assert.ok(wait(SNIPER) - wait(0) > 1, `${wait(SNIPER)} against ${wait(0)}`);
});
