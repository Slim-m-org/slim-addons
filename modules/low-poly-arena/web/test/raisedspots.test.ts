import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF, MAX_HP, SIM_DT } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { svOf } from '../src/survival/game.ts';
import { FROSTLINE_MAP, HALL_SPAWNS, OPENINGS, SQUARE_MAP, activateLayout, spawnSpots } from '../src/survival/layout.ts';
import { buildStation } from '../src/survival/map.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { Hand } from './survivalbot.ts';
import { reachableSpots, type Spot } from './townaudit.ts';

const LIMIT_SECS = 70;
const SEEDS = [3, 11, 29];

// One spot out of each 3 m cell and floor, up to a count, so that every raised place is tried without trying every square metre.
function raisedSpots(map: number): Spot[] {
  activateLayout(map);
  const all = reachableSpots(buildStation({ open: true, id: map }), 40000, HALL_SPAWNS).filter((s) => s.y > 0.65);
  const cells = new Map<string, Spot>();
  for (const s of all) cells.set(`${Math.round(s.x / 3)},${Math.round(s.z / 3)},${Math.round(s.y / 0.7)}`, s);
  const list = [...cells.values()].sort((a, b) => a.x - b.x || a.z - b.z);
  const step = Math.max(1, Math.ceil(list.length / 24));
  return list.filter((_, i) => i % step === 0);
}

// A player who never moves, can be hurt, and stands where `spot` is; returns the seconds until the first hit, or Infinity.
function secondsToHit(map: number, spot: Spot, foes: number, seed: number): number {
  const h = new Host(instanceOf(0), { rnd: mulberry32(seed), bots: BOTS_OFF });
  const hand = new Hand(h, 'p0', 'P0');
  h.setMode(MODES.indexOf(SURVIVAL), map);
  hand.send(64);
  for (let i = 0; i < 20; i++) h.step(SIM_DT);
  const sv = svOf(h);
  sv.doors = (1 << 30) - 1;
  sv.boards.fill(0);
  sv.applyWorld();
  sv.wave = 6;
  const e = hand.ent;
  Object.assign(e.body, { x: spot.x, y: spot.y, z: spot.z });
  e.protectUntil = 0;
  sv.breakMs = 1e9;
  for (let i = 0; i < foes; i++) {
    const op = OPENINGS[(i * 7 + seed) % OPENINGS.length];
    const [x, z] = spawnSpots(op)[i % 3];
    sv.spawnFoe(0, op.id, [x, z], true);
  }
  for (let t = 0; t < LIMIT_SECS; t += SIM_DT) {
    hand.send(64);
    h.step(SIM_DT);
    if (e.hp < MAX_HP) return t;
  }
  return Infinity;
}

for (const map of [SQUARE_MAP, FROSTLINE_MAP]) {
  test(`on map ${map} a foe, and a crowd of eight, reach and hit a player standing still on every raised spot`, () => {
    const spots = raisedSpots(map);
    assert.ok(spots.length >= 8, `${spots.length} raised spots`);
    const missed: string[] = [];
    for (const spot of spots) {
      for (const foes of [1, 8]) {
        for (const seed of SEEDS) {
          const secs = secondsToHit(map, spot, foes, seed);
          if (secs === Infinity) missed.push(`${foes} foe(s), seed ${seed} at ${spot.x.toFixed(1)},${spot.y.toFixed(1)},${spot.z.toFixed(1)}`);
        }
      }
    }
    assert.equal(missed.length, 0, `${missed.length} never hit within ${LIMIT_SECS} s, first: ${missed.slice(0, 3).join(' | ')}`);
  });
}
