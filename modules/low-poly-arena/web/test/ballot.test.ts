import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BALLOT_MS, playable, RETRY_MS, type Plan } from '../src/ballot.ts';
import { SIM_DT } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { worldOf } from '../src/maps.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { parseCmd, parseRoster } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

const YARD_TDM: Plan = { mode: 3, map: 2, bots: 0, level: 2 };

function room(...names: string[]): Host {
  const h = new Host(worldOf(0), { rnd: mulberry32(3), bots: 0 });
  for (const n of names) h.addHuman(n, n);
  return h;
}
const run = (h: Host, ms: number): void => {
  for (let t = 0; t < ms; t += SIM_DT * 1000) h.step(SIM_DT);
};
const suggest = (h: Host, who: string, plan = YARD_TDM): void => h.handleCmd(who, { c: 'suggest', plan });
const vote = (h: Host, who: string, yes: boolean): void => h.handleCmd(who, { c: 'vote', id: h.ballots.open?.id ?? 0, yes });

test('alone, a choice applies at once', () => {
  const h = room('a');
  h.handleCmd('a', { c: 'map', v: 2 });
  assert.equal(h.world.id, 2);
});

test('with company nobody changes the match alone, and every part of a passed vote applies together', () => {
  const h = room('a', 'b', 'c');
  for (const c of ['map', 'mode', 'bots', 'level', 'stress'] as const) h.handleCmd('a', { c, v: 1 } as never);
  assert.deepEqual(h.plan(), { mode: 0, map: 0, bots: 0, level: 1 });
  suggest(h, 'a');
  assert.equal(h.world.id, 0, 'one voice of three is not enough');
  vote(h, 'b', true);
  assert.deepEqual(h.plan(), YARD_TDM);
  assert.equal(h.ballots.open, null);
});

test('a no from half the room ends it, and the same person waits before asking again', () => {
  const h = room('a', 'b');
  suggest(h, 'a');
  vote(h, 'b', false);
  assert.equal(h.ballots.open, null);
  assert.equal(h.world.id, 0);
  suggest(h, 'a');
  assert.equal(h.ballots.open, null);
  suggest(h, 'b');
  assert.ok(h.ballots.open, 'somebody else may ask');
  vote(h, 'a', false);
  run(h, RETRY_MS + 100);
  suggest(h, 'a');
  assert.ok(h.ballots.open);
});

test('silence does not block: it passes when time runs out with more yes than no', () => {
  const h = room('a', 'b', 'c', 'd');
  suggest(h, 'a');
  run(h, BALLOT_MS - 500);
  assert.equal(h.world.id, 0);
  run(h, 1000);
  assert.equal(h.world.id, 2);
});

test('one vote at a time, one voice each, and a leaver no longer counts', () => {
  const h = room('a', 'b', 'c', 'd', 'e');
  suggest(h, 'a');
  suggest(h, 'b', { mode: 1, map: 0, bots: 0, level: 1 });
  assert.equal(h.ballots.open?.plan.mode, 3);
  vote(h, 'b', true);
  vote(h, 'b', true);
  vote(h, 'b', false);
  assert.deepEqual([h.ballots.open!.yes.size, h.ballots.open!.no.size], [1, 1]);
  vote(h, 'b', true);
  assert.equal(h.world.id, 0, 'two of five');
  h.removeHuman('e');
  h.removeHuman('d');
  assert.equal(h.world.id, 2, 'two of three');
});

test('a vote survives the host leaving', () => {
  const r = new FakeRoom();
  const [a, b, c] = [r.join('Ada', false), r.join('Bea', false), r.join('Cal', false)];
  r.run(1.5);
  b.session.suggest(YARD_TDM);
  r.run(1.5);
  assert.equal(c.session.ballot?.by, b.session.mySlot);
  r.leave(a);
  r.run(2);
  assert.deepEqual(c.session.ballot?.plan, YARD_TDM);
  c.session.vote(c.session.ballot!.id, true);
  r.run(2);
  assert.equal(c.session.world.id, 2);
  assert.equal(b.session.mode, 3);
  assert.equal(b.session.ballot, null);
});

test('only pairs the host can run are put to a vote, and bad messages are refused', () => {
  assert.ok(playable(YARD_TDM));
  for (const p of [{ mode: 3, map: 1 }, { mode: 2, map: 0 }, { mode: 0, map: 3 }, { mode: 9, map: 0 }]) assert.equal(playable({ ...p, bots: 0, level: 0 }), false);
  for (const v of [null, [1, 2], [0, 0, 0, 9], ['x', 0, 0, 0], [0, 0, 0, 0, 0]]) assert.equal(parseCmd({ t: 'c', c: 'suggest', v }), null);
  assert.equal(parseCmd({ t: 'c', c: 'vote', id: -1, v: 1 }), null);
  const h = room('a', 'b', 'c');
  suggest(h, 'a');
  const good = JSON.parse(h.buildRoster());
  assert.equal(parseRoster(good)?.bl?.by, h.ents.get(0)?.slot);
  for (const bl of [[], [[1], [], []], [good.bl[0], Array(99).fill(0), []], [good.bl[0], [999], []]]) assert.equal(parseRoster({ ...good, bl }), null);
});

test('hosts at different epochs number their votes differently', async () => {
  const { Host } = await import('../src/host.ts');
  const { world } = await import('./room.ts');
  const ids: number[] = [];
  for (const epoch of [1, 2]) {
    const h = new Host(world, { bots: 0 });
    h.epoch = epoch;
    h.addHuman('a', 'Ada');
    h.addHuman('b', 'Bea');
    h.ballots.suggest(h.byPeer('a')!, { mode: 1, map: 0, bots: 0, level: 1 });
    ids.push(h.ballots.open!.id);
  }
  assert.ok(ids[0] !== ids[1], `${ids}`);
});
