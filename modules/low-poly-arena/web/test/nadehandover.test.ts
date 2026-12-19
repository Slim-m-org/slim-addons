import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_HP } from '../src/consts.ts';
import { blastAt } from '../src/grenades.ts';
import type { PlayerInput } from '../src/player.ts';
import { FakeRoom, type Member } from './room.ts';

const IDLE: PlayerInput = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false, grenade: false };

function threeInARoom(): { room: FakeRoom; a: Member; b: Member; c: Member } {
  const room = new FakeRoom();
  const [a, b, c] = ['Ada', 'Bea', 'Cy'].map((n) => room.join(n, false));
  for (const m of [a, b, c]) {
    m.session.playing = true;
    m.manual = { ...IDLE };
  }
  room.choose({ bots: 0 });
  room.run(1.5);
  for (const e of room.host().session.host!.humans()) e.protectUntil = 0;
  return { room, a, b, c };
}

function throwFrom(room: FakeRoom, m: Member): void {
  m.session.me.place(28, 0, 9, Math.PI, m.session.me.rc);
  m.session.me.alive = true;
  room.run(0.3);
  m.manual = { ...IDLE, grenade: true };
  room.run(0.5);
  m.manual = { ...IDLE };
  room.run(0.3);
}

test('a throw the host refuses disappears from the thrower\'s page instead of going off', () => {
  const { room, b } = threeInARoom();
  const booms: unknown[] = [];
  (b.session as unknown as { fx: { boomed?: (at: unknown) => void } }).fx.boomed = (at) => booms.push(at);
  room.host().session.host!.byPeer(b.id)!.lastThrow = 1e12;
  throwFrom(room, b);
  assert.equal(b.session.nades.live.length, 1, 'shown at once');
  room.run(3.5);
  assert.equal(b.session.nades.live.length, 0);
  assert.equal(booms.length, 0, 'no blast for a throw nobody accepted');
});

test('a throw the host accepts stays and goes off', () => {
  const { room, b } = threeInARoom();
  const booms: unknown[] = [];
  (b.session as unknown as { fx: { boomed?: (at: unknown) => void } }).fx.boomed = (at) => booms.push(at);
  throwFrom(room, b);
  room.run(4);
  assert.equal(booms.length, 1);
});

test('a grenade in the air when the host leaves still goes off, and hurts whoever is there', () => {
  const { room, a, b, c } = threeInARoom();
  throwFrom(room, c);
  const flying = b.session.nades.live[0];
  assert.ok(flying, 'the other page has it in the air');
  const [bx, by, bz] = blastAt(flying.flight);
  room.leave(a);
  room.run(1);
  assert.equal(room.host(), b);
  const victim = b.session.host!.byPeer(b.id)!;
  Object.assign(victim.body, { x: bx, y: by - 0.2, z: bz });
  victim.protectUntil = 0;
  victim.hp = MAX_HP;
  room.run(4);
  assert.ok(victim.hp < MAX_HP, `hp ${victim.hp}`);
});
