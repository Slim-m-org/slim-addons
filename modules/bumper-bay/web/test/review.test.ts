import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { parsePeer } from '../../../../web-shared/src/net.ts';
import { NET_CONFIG } from '../src/netconfig.ts';
import { CLOSED_TEXT } from '../src/ui.ts';
import { cut } from '../../../../web-shared/src/util.ts';
import { BOTS_OFF, PH_COUNTDOWN, PH_LOBBY, PH_PLAYING, cleanName, decodeState, encodeState } from '../src/wire.ts';
import type { Snap } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

const here = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8');
// Node's own isWellFormed needs a newer lib than the project compiles against.
const wellFormed = (t: string): boolean => !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(t);
const party = '\u{1F389}';

function match(room: FakeRoom, target = 7) {
  const a = room.join('Ada');
  const b = room.join('Bea');
  a.session.command({ c: 'set', bots: BOTS_OFF, target });
  a.session.command({ c: 'start' });
  return { a, b };
}

test('names are cut by code point, never inside an emoji, and lone surrogates are dropped', () => {
  const long = `x${party.repeat(40)}`;
  assert.ok(wellFormed(cleanName(long)));
  assert.equal([...cleanName(long)].length, 24);
  assert.equal(cut(`ab\ud83dcd`, 10), 'abcd');
  assert.ok(wellFormed(parsePeer({ id: 'a', name: `x${party.repeat(60)}` }, NET_CONFIG)!.name));
  const host = new Host('a', { send: () => true, events: () => undefined, seed: 1 }, 1);
  host.addHuman('a', long);
  const st = decodeState(JSON.parse(encodeState(host.state())))!;
  assert.ok(wellFormed(st.members[0].name));
});

test('the manifest describes this game, not an old one', () => {
  const d = JSON.parse(here('../../manifest.json')).description as string;
  assert.ok(!/magnet/i.test(d) && !/anyone in the game can change/i.test(d));
  assert.match(d, /Only the host starts/);
});

test('a newcomer made host with no state asks the others and carries the match on, and old guests follow', () => {
  const room = new FakeRoom();
  const { a, b } = match(room);
  room.run(8);
  assert.equal(a.session.state()!.ph, PH_PLAYING);
  const c = room.join('Cy');
  room.handoff(c.id);
  room.run(4);
  const st = c.session.state()!;
  assert.equal(st.ph, PH_PLAYING, 'the match was not dropped to the lobby');
  assert.equal(st.rd, 1);
  assert.ok(st.ep > 1);
  const n0 = b.session.view.last!.n;
  room.run(3);
  assert.ok(b.session.view.last!.n > n0, 'an old guest keeps getting snapshots');
  assert.equal(b.session.state()!.ep, st.ep);
});

test('with nobody who has a state, a newcomer host starts fresh at once', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  room.handoff(a.id);
  assert.ok(a.session.isHost);
});

test('a host change in the countdown or the first seconds keeps the calm and the grace', () => {
  const room = new FakeRoom();
  const { a, b } = match(room);
  room.run(1);
  assert.equal(a.session.state()!.ph, PH_COUNTDOWN);
  room.handoff(b.id);
  room.run(1);
  const h = b.session.host!;
  assert.equal(h.sim.grace, C.START_GRACE);
  assert.equal(h.sim.calm, C.OPENING_CALM);
  room.run(C.COUNTDOWN);
  room.handoff(a.id);
  room.run(1);
  assert.equal(a.session.host!.sim.grace, C.START_GRACE, 'a handover during play too');
});

test('a hidden tab that keeps sending its heartbeat is away after the limit, so a lone rival cannot give the match away', () => {
  const room = new FakeRoom();
  const { a, b } = match(room, 3);
  room.run(6);
  b.session.setHidden(true);
  (b.session as unknown as { update: () => void }).update = () => undefined;
  for (let t = 0; t < 40; t++) {
    room.run(1);
    b.session.beat(room.now);
  }
  assert.equal(a.session.state()!.wait, 'Bea', 'the match waits');
  assert.deepEqual(a.session.state()!.members.map((m) => m.wins), [0, 0]);
});

test('the closed-connection texts are plain words', () => {
  for (const t of Object.values(CLOSED_TEXT)) assert.ok(!/globalThis/.test(t), t);
  assert.match(CLOSED_TEXT.replaced, /another window/);
});

test('a host taking over a lobby seats every member with a boat, snapshot or not', () => {
  const old = new Host('a', { send: () => true, events: () => undefined, seed: 1 }, 1);
  old.addHuman('a', 'Ada');
  old.addHuman('b', 'Bea');
  old.update(0.1);
  const snap = old.snap();
  snap.boats = snap.boats.filter((b) => b.slot === old.byId('a')!.slot);
  const fresh = new Host('a', { send: () => true, events: () => undefined, seed: 1 }, 2);
  fresh.restore(old.state(), snap, new Set(['a', 'b']));
  assert.equal(fresh.ph, PH_LOBBY);
  for (const m of fresh.members) assert.ok(fresh.sim.boats[m.slot], `${m.name} has a boat`);
});

test('ids of pickups and pads continue above the highest in the snapshot', () => {
  const old = new Host('a', { send: () => true, events: () => undefined, seed: 1 }, 1);
  old.addHuman('a', 'Ada');
  old.addHuman('b', 'Bea');
  old.command({ c: 'set', bots: BOTS_OFF });
  old.command({ c: 'start' });
  for (let i = 0; i < 600; i++) old.update(1 / 60);
  const snap: Snap = { ...old.snap(), pickups: [{ id: 41, kind: 0, x: 1, y: 1, age: 0 }], pads: [{ id: 57, x: 0, y: 0, owner: 0, age: 0 }] };
  const fresh = new Host('a', { send: () => true, events: () => undefined, seed: 1 }, 2);
  fresh.restore(old.state(), snap, new Set(['a', 'b']));
  assert.ok(fresh.sim.nextId > 57);
});

test('the readme says what the heavy hull does now', () => {
  assert.ok(here('../../README.md').includes(`Heavy hull: much heavier for ${C.HEAVY_TIME} seconds`));
});

test('people are seated when they press Play, not while on the start screen, and keep the seat across a host change', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea', 7, false);
  room.run(0.5);
  assert.equal(a.session.state()!.members.filter((m) => !m.bot).length, 1, 'Bea is on the start screen');
  b.session.seat();
  room.run(0.5);
  assert.equal(a.session.state()!.members.filter((m) => !m.bot).length, 2);
  room.handoff(b.id);
  room.run(2);
  assert.equal(b.session.state()!.members.filter((m) => !m.bot).length, 2, 'both stay seated after the host changed');
  const c = room.join('Cy', 7, false);
  room.run(0.5);
  assert.ok(!b.session.state()!.members.some((m) => m.id === c.id));
});
