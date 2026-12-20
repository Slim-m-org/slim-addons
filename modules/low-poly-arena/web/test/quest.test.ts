import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF, SIM_DT } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { liveEntries, openBetween } from '../src/survival/entries.ts';
import { KIND_BOSS, KIND_SKITTER, ST_DYING } from '../src/survival/foes.ts';
import { svOf } from '../src/survival/game.ts';
import { restoreGame, saveOf } from '../src/survival/gamesave.ts';
import { useStation } from '../src/survival/gameuse.ts';
import { DOORS, NO_STRIKE, OPENINGS, SQUARE_MAP, STATIONS, activateLayout } from '../src/survival/layout.ts';
import { parseFrame, parseSave, saveToWire } from '../src/survival/pack.ts';
import { ALL_LANTERNS, BELL_DAWN, BELL_STOPPED, BELL_TOLLS, ROPE_SECS, SILENT_BOSS, TOLL_PACE, tollPace } from '../src/survival/quest.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { pickUse } from '../src/survival/use.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { advance, Hand } from './survivalbot.ts';

const MODE = MODES.indexOf(SURVIVAL);
const questStations = STATIONS_OF();

function STATIONS_OF(): typeof STATIONS {
  activateLayout(SQUARE_MAP);
  return STATIONS.filter((s) => s.kind === 'quest');
}

function night(): { h: Host; hand: Hand; sv: ReturnType<typeof svOf>; stand(x: number, z: number, y?: number): void } {
  const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
  const hand = new Hand(h, 'p0', 'Player 0');
  h.setMode(MODE, SQUARE_MAP);
  hand.send(64);
  advance(h, 0.5);
  hand.ent.protectUntil = Infinity;
  const stand = (x: number, z: number, y = 0): void => void Object.assign(hand.ent.body, { x, y, z });
  return { h, hand, sv: svOf(h), stand };
}

function lanternsOut(sv: ReturnType<typeof svOf>, h: Host): void {
  const p = [...sv.players.values()][0];
  for (const s of questStations.filter((q) => q.item > 0)) useStation(sv, p, h.byPeer('p0')!, { kind: 'station', id: s.id });
}

test('a red lantern only goes out once the town has power, and each brings four skitters', () => {
  const { h, sv } = night();
  sv.doors = (1 << DOORS.length) - 1;
  lanternsOut(sv, h);
  assert.equal(sv.quest.lanterns, 0, 'nothing is lit before the generator runs');
  sv.grid = 1;
  lanternsOut(sv, h);
  assert.equal(sv.quest.lanterns, ALL_LANTERNS);
  assert.equal(sv.foes.filter((f) => f.kind === KIND_SKITTER).length, 12);
  lanternsOut(sv, h);
  assert.equal(sv.foes.length, 12, 'a lantern that is out does nothing more');
});

test('the rope stops the bell only when held through a toll with every lantern out', () => {
  const { h, hand, sv, stand } = night();
  const rope = questStations.find((s) => s.item === 0)!;
  stand(rope.x - 0.8, rope.z);
  assert.deepEqual(pickUse(rope.x - 0.8, rope.z, 0, sv.useState()), { kind: 'station', id: rope.id });
  const hold = (secs: number): void => {
    hand.use = true;
    for (let t = 0; t < secs; t += 0.05) {
      stand(rope.x - 0.8, rope.z);
      hand.send(64);
      h.step(0.05);
    }
    hand.use = false;
    hand.send(64);
  };
  sv.breakMs = 1e9;
  sv.grid = 1;
  hold(1);
  assert.equal(sv.quest.rope, 0, 'no toll, no rope');
  sv.strikeAt = h.t + 2500;
  hold(1);
  assert.equal(sv.quest.rope, 0, 'the lanterns still burn');
  sv.quest.lanterns = ALL_LANTERNS;
  sv.strikeAt = h.t + 2500;
  hold(2);
  assert.ok(sv.quest.rope > 1.5, `held ${sv.quest.rope.toFixed(1)} s`);
  const held = sv.quest.rope;
  advance(h, 1);
  assert.ok(sv.quest.rope < held, 'it slips when let go');
  sv.strikeAt = h.t + 2500;
  hold(ROPE_SECS + 0.5);
  assert.equal(sv.quest.bell, BELL_STOPPED);
  assert.equal(sv.strikeAt, NO_STRIKE);
  for (const wave of [5, 8]) {
    sv.wave = wave;
    (sv as unknown as { startWave(): void }).startWave();
    assert.equal(sv.strikeAt, NO_STRIKE, 'and it never tolls again');
  }
});

test('with the bell stopped the Bellringer is weaker, and his end on the tenth wave is the end of the night', () => {
  const { h, sv } = night();
  sv.wave = 10;
  const loud = sv.spawnFoe(KIND_BOSS)!;
  assert.ok(Math.hypot(loud.body.x, loud.body.z) < 8, 'he comes from behind the tower');
  sv.foes = [];
  sv.quest.bell = BELL_STOPPED;
  const quiet = sv.spawnFoe(KIND_BOSS)!;
  assert.ok(Math.abs(quiet.max / loud.max - SILENT_BOSS) < 0.01);
  const other = sv.spawnFoe(0)!;
  sv.phase = 1;
  sv.fire.damage(quiet, 1e9, -1, false);
  assert.equal(sv.quest.bell, BELL_DAWN);
  assert.equal(other.state, ST_DYING, 'the rest stand down with him');
  advance(h, 8);
  assert.ok(sv.won && sv.over);
});

test('with the bell still ringing his end is only the end of a wave', () => {
  const { sv } = night();
  sv.wave = 10;
  sv.fire.damage(sv.spawnFoe(KIND_BOSS)!, 1e9, -1, false);
  assert.equal(sv.quest.bell, BELL_TOLLS);
  assert.equal(sv.won, false);
});

test('a toll stops every foe on its feet for three seconds, turned to the tower, and then they run', () => {
  const { h, sv, stand } = night();
  stand(0, 14);
  sv.breakMs = 1e9;
  const f = sv.spawnFoe(0, 0, [10, 14], true)!;
  advance(h, 1);
  sv.strikeAt = h.t + 2900;
  h.step(SIM_DT);
  const was = { x: f.body.x, z: f.body.z };
  advance(h, 2.5);
  assert.ok(Math.hypot(f.body.x - was.x, f.body.z - was.z) < 0.05, 'it stands still');
  const toTower = Math.atan2(f.body.x, f.body.z);
  assert.ok(Math.cos(f.yaw - toTower) > 0.95, 'it looks at the tower');
  assert.equal(tollPace(sv), 1);
  advance(h, 0.6);
  assert.equal(tollPace(sv), TOLL_PACE);
  advance(h, 1);
  assert.ok(Math.hypot(f.body.x - was.x, f.body.z - was.z) > 0.5, 'and comes on again');
});

test('the lane doors open by themselves once the quarters on both sides are open, in any order', () => {
  activateLayout(SQUARE_MAP);
  const [west, depot, terrace] = [3, 12, 16];
  assert.equal(openBetween(west | depot), west | depot, 'the lanes need the terrace');
  assert.equal(openBetween(west | terrace), west | terrace | 32);
  assert.equal(openBetween(depot | terrace), depot | terrace | 64);
  assert.equal(openBetween(west | depot | terrace), 127);
});

test('foes come in by windows near somebody, two or more for each quarter', () => {
  activateLayout(SQUARE_MAP);
  const at = (x: number, z: number): { slot: number; x: number; y: number; z: number } => ({ slot: 0, x, y: 0, z });
  assert.deepEqual(liveEntries(127, []).length, OPENINGS.length, 'with nobody standing, any will do');
  for (const [x, z, area] of [[0, 12, 0], [0, -13, 1], [-22, 4, 2], [24, 5, 3]]) {
    const live = liveEntries(127, [at(x, z)]);
    const own = live.filter((id) => OPENINGS[id].area === area);
    assert.ok(own.length >= 2, `${own.length} windows in quarter ${area}`);
    assert.equal(live.length, own.length + 1, 'and one from next door');
  }
  assert.ok(liveEntries(0, [at(0, 12)]).every((id) => OPENINGS[id].area === 0), 'none behind a shut gate');
});

test('the lanterns, the bell and the rope ride the frame and the save', () => {
  const { h, sv } = night();
  sv.quest.restore(5, BELL_STOPPED);
  const f = parseFrame(JSON.parse(JSON.stringify((SURVIVAL.frame as (x: Host) => unknown)(h))));
  assert.deepEqual([f.lanterns, f.bell, f.rope], [5, BELL_STOPPED, 0]);
  const saved = parseSave(JSON.parse(JSON.stringify(saveToWire(saveOf(sv)))));
  sv.quest.reset();
  restoreGame(sv, saved, []);
  assert.deepEqual([sv.quest.lanterns, sv.quest.bell], [5, BELL_STOPPED]);
});
