import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMS_ORDER } from '../src/armsrace.ts';
import { FakeRoom } from './room.ts';

const ARMS = 1;

function armsRoom(): { room: FakeRoom; a: ReturnType<FakeRoom['join']>; b: ReturnType<FakeRoom['join']> } {
  const room = new FakeRoom();
  const a = room.join('Ada', false);
  const b = room.join('Bea', false);
  for (const m of [a, b]) m.session.playing = true;
  room.run(4);
  b.session.setOption('mode', ARMS);
  room.run(4);
  return { room, a, b };
}

test('everyone is told the mode, switches to the first weapon and cannot change it', () => {
  const { room, a, b } = armsRoom();
  for (const m of [a, b]) {
    assert.equal(m.session.mode, ARMS);
    assert.equal(m.session.me.weapon, ARMS_ORDER[0], `${m.name} holds the first weapon`);
    assert.deepEqual(m.session.me.loadout, [ARMS_ORDER[0]]);
    assert.equal(m.session.myLevel(), 1);
  }
  b.manual = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: 2, aim: false };
  room.run(1);
  assert.equal(b.session.me.weapon, ARMS_ORDER[0]);
});

test('when the host moves a player up, that player and everyone else see it', () => {
  const { room, a, b } = armsRoom();
  const host = a.session.host!;
  const ent = host.byPeer(b.id)!;
  ent.level = 3;
  ent.weapon = ARMS_ORDER[3];
  room.run(2);
  assert.equal(b.session.me.weapon, ARMS_ORDER[3]);
  assert.equal(b.session.myLevel(), 4);
  assert.equal(b.session.me.infiniteAmmo, true);
  const row = a.session.scoreboard().find((r) => r.name === 'Bea')!;
  assert.equal(row.level, 3);
  assert.equal(a.session.scoreboard()[0].name, 'Bea', 'the scoreboard puts the higher weapon first');
});

test('the level survives the host leaving', () => {
  const { room, a, b } = armsRoom();
  const c = room.join('Cy', false);
  c.session.playing = true;
  room.run(3);
  const ent = a.session.host!.byPeer(b.id)!;
  ent.level = 5;
  ent.weapon = ARMS_ORDER[5];
  room.run(2);
  room.leave(a);
  room.run(3);
  assert.ok(b.session.isHost || c.session.isHost);
  assert.equal(b.session.mode, ARMS);
  assert.equal(b.session.me.weapon, ARMS_ORDER[5]);
  assert.equal(b.session.myLevel(), 6);
  assert.equal(c.session.me.weapon, ARMS_ORDER[0]);
});

test('leaving the mode gives the weapons and ammo back', () => {
  const { room, b } = armsRoom();
  b.session.setOption('mode', 0);
  room.run(5);
  assert.equal(b.session.me.infiniteAmmo, false);
  assert.deepEqual(b.session.me.loadout, b.session.world.loadout);
});
