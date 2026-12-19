import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { EV_ANCHOR, EV_BLAST, EV_BUOY, newBoat, Sim } from '../src/sim.ts';
import type { Input } from '../src/sim.ts';

const idle: Input = { mx: 0, my: 0, dash: false, use: false, hop: false };
const mk = (): Sim => {
  const s = new Sim(1);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, 0, 0, 0);
  s.boats[1] = newBoat(1, 6, 0, Math.PI);
  return s;
};
const go = (s: Sim, secs: number, a: Input = idle, b: Input = idle): void => {
  for (let i = 0; i < secs / C.STEP; i++) s.step(C.STEP, [a, b, null, null, null, null, null, null]);
};
const grab = (s: Sim, kind: number): void => {
  s.pickups.push({ id: 99, kind, x: 0, y: 0, age: 1 });
  s.step(C.STEP, [idle, idle, null, null, null, null, null, null]);
};

test('there are eight pickups, each with its own name, and no magnet among them', () => {
  assert.equal(C.PICK_COUNT, 8);
  assert.equal(C.PICK_NAMES.length, 8);
  assert.equal(new Set(C.PICK_NAMES).size, 8);
  assert.ok(!C.PICK_NAMES.some((n) => /magnet/i.test(n)));
});

test('every kind turns up on the water over enough rounds', () => {
  const seen = new Set<number>();
  for (let seed = 1; seed < 40; seed++) {
    const s = new Sim(seed);
    s.place([0, 1]);
    s.t = 10;
    for (let i = 0; i < 6; i++) { s.pickTimer = 0; s.step(0.5, [null, null, null, null, null, null, null, null]); }
    for (const k of s.pickups) seen.add(k.kind);
  }
  assert.equal(seen.size, 8);
});

test('no pickup ever pulls or pushes the other boats toward the one who holds it', () => {
  for (const kind of [C.PICK_HEAVY, C.PICK_TURBO, C.PICK_BUBBLE, C.PICK_POGO, C.PICK_BUOY]) {
    const s = mk();
    grab(s, kind);
    go(s, 0.8);
    assert.ok(Math.abs(s.boats[1]!.vx) < 0.01, `kind ${kind} moved a bystander`);
  }
});

test('turbo gives a boat more speed and a faster dash recharge', () => {
  const plain = mk();
  go(plain, 1.5, { ...idle, mx: 1 });
  const fast = mk();
  grab(fast, C.PICK_TURBO);
  go(fast, 1.5, { ...idle, mx: 1 });
  assert.ok(fast.boats[0]!.vx > plain.boats[0]!.vx * 1.25);
  const charged = mk();
  const b = charged.boats[0]!;
  b.dashCd = 1;
  b.turbo = 5;
  go(charged, 0.25);
  assert.ok(Math.abs(b.dashCd - 0.5) < 0.05, 'the cooldown runs at double speed');
});

test('turbo wears off after its time', () => {
  const s = mk();
  grab(s, C.PICK_TURBO);
  go(s, C.TURBO_TIME + 0.2);
  assert.equal(s.boats[0]!.turbo, 0);
});

test('a bubble boat is hard to shove and bounces the rammer back', () => {
  const s = mk();
  grab(s, C.PICK_BUBBLE);
  assert.ok(s.boats[0]!.bubble > C.BUBBLE_TIME - 0.5);
  s.boats[1]!.x = -4;
  s.boats[1]!.vx = 14;
  go(s, 0.5);
  assert.ok(s.boats[0]!.vx < 5, 'a 14 speed ram moves a bubble boat much less than a plain one');
  assert.ok(s.boats[1]!.vx < 0);
});

test('shockwave is held, then thrown with use, and sends nearby boats away', () => {
  const s = mk();
  grab(s, C.PICK_BLAST);
  assert.equal(s.boats[0]!.item, C.PICK_BLAST);
  s.boats[1]!.x = 4;
  go(s, 0.05, { ...idle, use: true });
  assert.equal(s.boats[0]!.item, 0);
  assert.ok(s.boats[1]!.vx > 4);
  assert.equal(s.boats[1]!.hitBy, 0);
  assert.ok(s.events.some((e) => e[0] === EV_BLAST));
});

test('shockwave does nothing to a boat out of its reach', () => {
  const s = mk();
  grab(s, C.PICK_BLAST);
  s.boats[1]!.x = C.BLAST_R + 3;
  go(s, 0.05, { ...idle, use: true });
  assert.ok(Math.abs(s.boats[1]!.vx) < 0.01);
});

test('an anchor plants the boat: it stops, cannot be moved, then lets go', () => {
  const s = mk();
  grab(s, C.PICK_ANCHOR);
  s.boats[0]!.vx = 9;
  go(s, 0.02, { ...idle, use: true });
  assert.ok(s.boats[0]!.anchor > 2);
  assert.ok(s.events.some((e) => e[0] === EV_ANCHOR));
  s.boats[1]!.x = -4;
  s.boats[1]!.vx = 18;
  go(s, 0.5);
  assert.ok(Math.abs(s.boats[0]!.vx) < 0.5 && Math.abs(s.boats[0]!.x) < 0.8, 'held in place');
  go(s, C.ANCHOR_TIME);
  assert.equal(s.boats[0]!.anchor, 0);
  go(s, 0.5, { ...idle, mx: -1 });
  assert.ok(s.boats[0]!.vx < -2, 'steers again');
});

test('a planted boat cannot steer, hop or dash', () => {
  const s = mk();
  s.boats[0]!.anchor = 2;
  go(s, 0.5, { mx: 1, my: 0, dash: true, use: false, hop: true });
  assert.equal(s.boats[0]!.z, 0);
  assert.ok(Math.abs(s.boats[0]!.vx) < 0.5);
});

test('a lifebuoy saves a boat from the edge once, and is spent', () => {
  const s = mk();
  grab(s, C.PICK_BUOY);
  const b = s.boats[0]!;
  b.x = C.R0 + 0.3; b.y = 0; b.vx = 5;
  go(s, 0.1);
  assert.ok(b.alive);
  assert.equal(b.buoy, 0);
  assert.ok(Math.hypot(b.x, b.y) < C.R0 - 0.5);
  assert.ok(s.events.some((e) => e[0] === EV_BUOY));
  b.x = C.R0 + 0.3; b.y = 0;
  go(s, 0.1);
  assert.equal(b.alive, false);
});

test('a lifebuoy does not last forever', () => {
  const s = mk();
  grab(s, C.PICK_BUOY);
  go(s, C.BUOY_TIME + 0.5);
  assert.equal(s.boats[0]!.buoy, 0);
});

test('a boat holding an item leaves the next item pickup where it is', () => {
  const s = mk();
  grab(s, C.PICK_PAD);
  s.pickups.push({ id: 100, kind: C.PICK_BLAST, x: 0, y: 0, age: 1 });
  go(s, 0.05);
  assert.equal(s.boats[0]!.item, C.PICK_PAD);
  assert.equal(s.pickups.length, 1);
});

test('a boat holding an item still takes an effect pickup', () => {
  const s = mk();
  grab(s, C.PICK_PAD);
  s.pickups.push({ id: 100, kind: C.PICK_TURBO, x: 0, y: 0, age: 1 });
  go(s, 0.05);
  assert.ok(s.boats[0]!.turbo > 0);
  assert.equal(s.boats[0]!.item, C.PICK_PAD);
});

test('the pickup rush twist brings pickups faster than a calm pond', () => {
  const count = (mod: number): number => {
    const s = new Sim(3);
    s.mod = mod;
    s.place([0, 1]);
    let made = 0;
    let seen = 0;
    for (let i = 0; i < 20 * 60; i++) {
      s.step(C.STEP, [null, null, null, null, null, null, null, null]);
      if (s.pickups.length > seen) made += s.pickups.length - seen;
      seen = s.pickups.length;
      s.pickups = [];
      seen = 0;
    }
    return made;
  };
  assert.ok(count(4) > count(0) * 1.5);
});
