import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { FakeRoom } from './room.ts';
import { BOTS_FILL, BOTS_OFF, PH_LOBBY, PH_PLAYING, decodeState, encodeInput, decodeInput, encodeState } from '../src/wire.ts';

const IN = { x: 0, y: 0, d: 0, u: 0, h: 0 };

// A match of the named people with no bots; `talking` say something every step, the rest go quiet.
function match(names: string[], bots = BOTS_OFF): Host {
  const host = new Host(names[0], { send: () => true, events: () => undefined, seed: 5 }, 1);
  host.command({ c: 'set', bots });
  for (const n of names) host.addHuman(n, n.toUpperCase());
  host.command({ c: 'start' });
  return host;
}

function run(host: Host, seconds: number, talking: string[]): void {
  for (let i = 0; i < seconds * 20; i++) {
    for (const id of talking) host.input(id, IN);
    host.update(0.05);
  }
}

test('a player who goes quiet is marked away after about three seconds', () => {
  const host = match(['a', 'b', 'c']);
  run(host, C.COUNTDOWN + 1, ['a', 'b', 'c']);
  run(host, 2, ['a', 'b']);
  assert.equal(host.byId('c')!.gone, false);
  run(host, 2, ['a', 'b']);
  assert.equal(host.byId('c')!.gone, true);
  assert.equal(host.waiting, '', 'two people are still here, so the match goes on');
  run(host, 0.5, ['a', 'b', 'c']);
  assert.equal(host.byId('c')!.gone, false, 'and they are back the moment they speak');
});

test('with one human left and no bots the match waits for the away player and nobody collects wins', () => {
  const host = match(['a', 'b']);
  run(host, C.COUNTDOWN + 2, ['a', 'b']);
  assert.equal(host.ph, PH_PLAYING);
  run(host, 4, ['a']);
  assert.equal(host.waiting, 'B');
  const t = host.sim.t;
  run(host, 60, ['a']);
  assert.equal(host.sim.t, t, 'the water stands still');
  assert.equal(host.ph, PH_PLAYING);
  assert.deepEqual(host.members.map((m) => m.wins), [0, 0]);
  run(host, 1, ['a', 'b']);
  assert.equal(host.waiting, '');
  assert.ok(host.sim.t > t, 'the match goes on when they come back');
});

test('while waiting, the host can take everyone back to the lobby, and a guest cannot', () => {
  const host = match(['a', 'b']);
  run(host, C.COUNTDOWN + 2, ['a', 'b']);
  run(host, 4, ['a']);
  assert.equal(host.waiting, 'B');
  host.command({ c: 'lobby' }, 'b');
  assert.equal(host.ph, PH_PLAYING);
  host.command({ c: 'lobby' }, 'a');
  assert.equal(host.ph, PH_LOBBY);
  run(host, 0.2, ['a']);
  assert.equal(host.waiting, '');
});

test('with a bot in the match nobody is waited for', () => {
  const host = match(['a', 'b'], BOTS_FILL);
  run(host, C.COUNTDOWN + 2, ['a', 'b']);
  run(host, 6, ['a']);
  assert.equal(host.waiting, '');
  assert.equal(host.byId('b')!.gone, true);
  assert.ok(!host.sim.boats[host.byId('b')!.slot]!.alive, 'the quiet boat is out meanwhile');
});

test('a hidden tab that keeps its heartbeat is not away, and gets far longer than a visible one', () => {
  const host = match(['a', 'b', 'c']);
  run(host, C.COUNTDOWN + 1, ['a', 'b', 'c']);
  host.input('c', { ...IN, v: 0 });
  run(host, 10, ['a', 'b']);
  assert.equal(host.byId('c')!.gone, false, 'ten seconds hidden is not gone');
  run(host, C.HIDDEN_AWAY, ['a', 'b']);
  assert.equal(host.byId('c')!.gone, true);
});

test('the hidden flag and the wait name survive the wire', () => {
  assert.equal(decodeInput(JSON.parse(encodeInput({ ...IN, v: 0 })))!.v, 0);
  assert.equal(decodeInput(JSON.parse(encodeInput(IN)))!.v, undefined);
  const host = match(['a', 'b']);
  run(host, C.COUNTDOWN + 2, ['a', 'b']);
  run(host, 4, ['a']);
  const st = decodeState(JSON.parse(encodeState(host.state())))!;
  assert.equal(st.wait, 'B');
  assert.equal(st.members.find((m) => m.id === 'b')!.gone, true);
});

test('a hidden guest page keeps sending a heartbeat that says it is hidden', () => {
  const room = new FakeRoom();
  room.join('Ada');
  const b = room.join('Bea');
  room.run(0.5);
  const sent: string[] = [];
  const real = b.session as unknown as { deps: { send: (to: string, j: string) => boolean } };
  const send = real.deps.send;
  real.deps.send = (to, json) => { sent.push(json); return send(to, json); };
  b.session.setHidden(true);
  b.session.beat(room.now + 1000);
  b.session.beat(room.now + 2000);
  const hidden = sent.filter((j) => JSON.parse(j).m === 'in');
  assert.ok(hidden.length >= 2 && hidden.every((j) => JSON.parse(j).v === 0));
  b.session.setHidden(false);
  b.session.beat(room.now + 3000);
  assert.equal(sent.filter((j) => JSON.parse(j).m === 'in').length, hidden.length + 1, 'a visible page needs no timer, and its next frame is not marked hidden');
  assert.equal(JSON.parse(sent[sent.length - 1]).v, undefined);
});
