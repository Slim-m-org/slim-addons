import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { EV_BUMP, EV_DASH, EV_LAUNCH, EV_PAD, EV_PICK, EV_SINK, newBoat, ringAt, Sim } from '../src/sim.ts';
import type { Input } from '../src/sim.ts';

const none = (): Array<Input | null> => new Array(8).fill(null);
const run = (s: Sim, secs: number, inputs: Array<Input | null> = none()): void => {
  for (let i = 0; i < secs / C.STEP; i++) s.step(C.STEP, inputs);
};
const pair = (): Sim => {
  const s = new Sim(3);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, -2, 0, 0);
  s.boats[1] = newBoat(1, 2, 0, Math.PI);
  return s;
};
const evs = (s: Sim, kind: number) => s.events.filter((e) => e[0] === kind);

test('the pond shrinks on a schedule and ends at nothing', () => {
  assert.equal(ringAt(0), C.R0);
  assert.equal(ringAt(C.SHRINK_DELAY), C.R0);
  assert.ok(Math.abs(ringAt(C.SHRINK_DELAY + C.SHRINK_TIME) - C.R_MIN) < 1e-9);
  assert.ok(Math.abs(ringAt(C.SHRINK_DELAY + C.SHRINK_TIME + C.FINAL_TIME) - C.R_END) < 1e-9);
  assert.equal(ringAt(1000), 0);
  assert.ok(ringAt(30) < ringAt(20));
});

test('placing boats spreads them on a circle facing the middle', () => {
  const s = new Sim(5);
  s.place([0, 2, 5]);
  assert.equal(s.alive().length, 3);
  for (const b of s.alive()) {
    assert.ok(Math.abs(Math.hypot(b.x, b.y) - C.R0 * 0.58) < 1e-6);
    const toMiddle = Math.atan2(-b.y, -b.x);
    assert.ok(Math.abs(Math.cos(b.ang) - Math.cos(toMiddle)) < 1e-6);
  }
});

test('a boat accelerates toward its input and settles at a top speed', () => {
  const s = new Sim(1);
  s.lobby = true;
  s.place([0]);
  const b = s.boats[0]!;
  b.x = 0; b.y = 0; b.vx = 0; b.vy = 0;
  const inp = none();
  inp[0] = { mx: 1, my: 0, dash: false, use: false };
  run(s, 0.5, inp);
  assert.ok(b.vx > 4);
  for (let i = 0; i < 180; i++) { b.x = 0; s.step(C.STEP, inp); }
  assert.ok(b.vx > 9 && b.vx < C.ACCEL / C.DRAG + 0.1);
  assert.ok(Math.abs(b.vy) < 1e-9);
});

test('input is clamped so diagonals are not faster', () => {
  const s = new Sim(1);
  s.place([0]);
  const b = s.boats[0]!;
  b.x = 0; b.y = 0;
  const inp = none();
  inp[0] = { mx: 5, my: 5, dash: false, use: false };
  run(s, 3, inp);
  assert.ok(Math.hypot(b.vx, b.vy) < C.ACCEL / C.DRAG + 0.2);
});

test('a boat without input slides to a stop', () => {
  const s = new Sim(1);
  s.place([0]);
  const b = s.boats[0]!;
  b.x = 0; b.y = 0; b.vx = 8;
  run(s, 6);
  assert.ok(Math.hypot(b.vx, b.vy) < 0.01);
});

test('a dash adds speed once and then waits out its cooldown', () => {
  const s = new Sim(1);
  s.place([0]);
  const b = s.boats[0]!;
  b.x = 0; b.y = 0; b.vx = 0; b.vy = 0;
  const inp = none();
  inp[0] = { mx: 1, my: 0, dash: true, use: false };
  s.step(C.STEP, inp);
  assert.ok(b.vx > C.DASH_SPEED * 0.9);
  assert.equal(evs(s, EV_DASH).length, 1);
  assert.ok(b.dashCd > C.DASH_CD - 0.05);
  const v = b.vx;
  s.step(C.STEP, inp);
  assert.ok(b.vx < v + 1);
  assert.equal(evs(s, EV_DASH).length, 1);
  run(s, C.DASH_CD + 0.1);
  s.step(C.STEP, inp);
  assert.equal(evs(s, EV_DASH).length, 2);
});

test('a dash with no input goes where the boat is facing', () => {
  const s = new Sim(1);
  s.place([0]);
  const b = s.boats[0]!;
  b.x = 0; b.y = 0; b.ang = Math.PI / 2;
  const inp = none();
  inp[0] = { mx: 0, my: 0, dash: true, use: false };
  s.step(C.STEP, inp);
  assert.ok(b.vy > 10 && Math.abs(b.vx) < 0.5);
});

test('two boats bounce and share the momentum', () => {
  const s = pair();
  s.boats[0]!.vx = 8;
  run(s, 0.5);
  assert.ok(s.boats[1]!.vx > 3);
  assert.ok(s.boats[0]!.vx < 3);
  assert.ok(evs(s, EV_BUMP).length >= 1);
  assert.equal(s.boats[0]!.hitBy, 1);
  assert.equal(s.boats[1]!.hitBy, 0);
});

test('boats never overlap after a step', () => {
  const s = new Sim(9);
  s.place([0, 1, 2, 3, 4, 5, 6, 7]);
  const inp = none();
  for (let i = 0; i < 8; i++) inp[i] = { mx: -Math.cos(i), my: -Math.sin(i), dash: i % 2 === 0, use: false };
  for (let i = 0; i < 240; i++) {
    s.step(C.STEP, inp);
    const live = s.alive();
    for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) {
      assert.ok(Math.hypot(live[a].x - live[b].x, live[a].y - live[b].y) > 2.9, `overlap at step ${i}`);
    }
  }
});

test('a dashing boat wins the shove against a still one', () => {
  const s = pair();
  const inp = none();
  inp[0] = { mx: 1, my: 0, dash: true, use: false };
  run(s, 0.9, inp);
  assert.ok(s.boats[1]!.x > 4.5, String(s.boats[1]!.x));
});

test('a heavy hull shoves a light boat and barely moves itself', () => {
  const s = pair();
  s.boats[0]!.heavy = 5;
  s.boats[0]!.vx = 7;
  s.boats[1]!.vx = -7;
  run(s, 0.2);
  assert.ok(Math.abs(s.boats[0]!.vx) < 2, 'heavy barely moves');
  assert.ok(s.boats[1]!.vx > 4, 'light is thrown back');
});

test('a heavy hull wears off and the boat is light again', () => {
  const s = new Sim(1);
  s.place([0]);
  s.boats[0]!.heavy = C.HEAVY_TIME;
  run(s, C.HEAVY_TIME + 0.1);
  assert.equal(s.boats[0]!.heavy, 0);
});

test('a boat past the edge sinks, and the push is credited to the last hit', () => {
  const s = pair();
  s.boats[1]!.x = C.R0 - 1.2;
  s.boats[1]!.y = 0;
  s.boats[0]!.x = C.R0 - 3.4;
  s.boats[0]!.y = 0;
  s.boats[0]!.vx = 14;
  run(s, 1.5);
  const sink = evs(s, EV_SINK);
  assert.equal(sink.length, 1);
  assert.equal(sink[0][1], 1);
  assert.equal(sink[0][4], 0);
  assert.equal(s.boats[1]!.alive, false);
  assert.ok(s.boats[1]!.sink > 0.5);
});

test('driving yourself off the edge credits nobody', () => {
  const s = new Sim(1);
  s.place([0, 1]);
  s.boats[0]!.x = C.R0 - 0.5; s.boats[0]!.y = 0; s.boats[0]!.vx = 9;
  s.boats[1]!.x = 0; s.boats[1]!.y = 0;
  run(s, 0.5);
  assert.equal(evs(s, EV_SINK)[0][4], -1);
});

test('a stale hit stops counting after the credit window', () => {
  const s = pair();
  s.boats[1]!.hitBy = 0;
  s.boats[1]!.hitAge = C.CREDIT_WINDOW + 1;
  s.boats[1]!.x = C.R0 + 1;
  s.boats[1]!.y = 0;
  s.step(C.STEP, none());
  assert.equal(evs(s, EV_SINK)[0][4], -1);
});

test('a sinking boat takes no part in collisions', () => {
  const s = pair();
  s.boats[0]!.alive = false;
  s.boats[0]!.sink = 0.1;
  s.boats[0]!.x = 3.5;
  s.boats[1]!.x = 4;
  run(s, 0.1);
  assert.equal(evs(s, EV_BUMP).length, 0);
});

test('the pond edge closing in sinks a boat that stays put', () => {
  const s = new Sim(1);
  s.place([0, 1]);
  s.boats[0]!.x = 15; s.boats[0]!.y = 0;
  s.boats[1]!.x = 0; s.boats[1]!.y = 0;
  run(s, C.SHRINK_DELAY + C.SHRINK_TIME * 0.5);
  assert.equal(s.boats[0]!.alive, false);
  assert.equal(s.boats[1]!.alive, true);
});

test('the lobby has a wall instead of a drop', () => {
  const s = new Sim(1);
  s.lobby = true;
  s.place([0]);
  s.boats[0]!.x = C.R0 - 1; s.boats[0]!.vx = 12;
  run(s, 2);
  assert.equal(s.boats[0]!.alive, true);
  assert.ok(Math.hypot(s.boats[0]!.x, s.boats[0]!.y) <= C.R0);
  assert.equal(s.pickups.length, 0);
});

test('pickups appear on a timer inside the pond, never more than the cap', () => {
  const s = new Sim(7);
  s.place([0, 1]);
  for (const b of s.boats) if (b) { b.x = 0; b.y = b.slot * 2.5; }
  run(s, 40);
  assert.ok(s.pickups.length > 0 && s.pickups.length <= C.PICKUP_MAX);
  for (const k of s.pickups) assert.ok(Math.hypot(k.x, k.y) < s.ring);
});

test('driving over a heavy hull pickup makes you heavy', () => {
  const s = new Sim(1);
  s.place([0]);
  s.boats[0]!.x = 0; s.boats[0]!.y = 0;
  s.pickups.push({ id: 5, kind: C.PICK_HEAVY, x: 0.5, y: 0, age: 0 });
  s.step(C.STEP, none());
  assert.ok(s.boats[0]!.heavy > 6);
  assert.equal(s.pickups.length, 0);
  assert.equal(evs(s, EV_PICK).length, 1);
});

test('a magnet pulls other boats in and not the owner', () => {
  const s = new Sim(1);
  s.place([0, 1]);
  s.boats[0]!.x = 0; s.boats[0]!.y = 0; s.boats[0]!.magnet = 5;
  s.boats[1]!.x = 6; s.boats[1]!.y = 0;
  run(s, 0.6);
  assert.ok(s.boats[1]!.x < 5.5);
  assert.ok(Math.abs(s.boats[0]!.x) < 0.01);
});

test('a bounce pad pickup is held, dropped with use, and flings the next boat over it', () => {
  const s = new Sim(1);
  s.place([0, 1]);
  s.boats[0]!.x = -6; s.boats[0]!.y = 0;
  s.boats[1]!.x = 6; s.boats[1]!.y = 6;
  s.pickups.push({ id: 9, kind: C.PICK_PAD, x: -6, y: 0, age: 0 });
  s.step(C.STEP, none());
  assert.equal(s.boats[0]!.item, C.PICK_PAD);
  const inp = none();
  inp[0] = { mx: 0, my: 0, dash: false, use: true };
  s.step(C.STEP, inp);
  assert.equal(s.boats[0]!.item, 0);
  assert.equal(s.pads.length, 1);
  assert.equal(evs(s, EV_PAD).length, 1);
  s.boats[0]!.x = -12;
  s.boats[1]!.x = -6.5; s.boats[1]!.y = 0; s.boats[1]!.vx = -2;
  s.events = [];
  s.step(C.STEP, none());
  assert.equal(evs(s, EV_LAUNCH).length, 1);
  assert.ok(Math.abs(s.boats[1]!.vx) > 14);
  assert.equal(s.boats[1]!.hitBy, 0);
});

test('a second pad pickup cannot be taken while one is held', () => {
  const s = new Sim(1);
  s.place([0]);
  s.boats[0]!.item = C.PICK_PAD;
  s.boats[0]!.x = 0; s.boats[0]!.y = 0;
  s.pickups.push({ id: 3, kind: C.PICK_PAD, x: 0, y: 0, age: 0 });
  s.step(C.STEP, none());
  assert.equal(s.pickups.length, 1);
});

test('pads expire', () => {
  const s = new Sim(1);
  s.place([0]);
  s.pads.push({ id: 1, x: 5, y: 5, owner: 0, age: 0 });
  run(s, C.PAD_LIFE + 0.5);
  assert.equal(s.pads.length, 0);
});

test('same seed, same inputs, same match', () => {
  const play = (): string => {
    const s = new Sim(42);
    s.place([0, 1, 2, 3]);
    const inp = none();
    for (let i = 0; i < 4; i++) inp[i] = { mx: Math.cos(i), my: Math.sin(i), dash: false, use: false };
    run(s, 20, inp);
    return JSON.stringify(s.boats.map((b) => b && [b.x.toFixed(6), b.y.toFixed(6), b.alive]));
  };
  assert.equal(play(), play());
});

test('garbage input values do not poison the simulation', () => {
  const s = new Sim(1);
  s.place([0]);
  const inp = none();
  inp[0] = { mx: NaN, my: Infinity, dash: false, use: false };
  run(s, 1, inp);
  assert.ok(Number.isFinite(s.boats[0]!.x) && Number.isFinite(s.boats[0]!.vx));
});

test('pickups come faster once the pond has shrunk', () => {
  const s = new Sim(7);
  s.place([0, 1]);
  (s as unknown as { pickTimer: number }).pickTimer = 0;
  s.t = 60;
  s.ring = C.R_MIN;
  s.step(C.STEP, none());
  const left = (s as unknown as { pickTimer: number }).pickTimer;
  assert.ok(left < C.PICKUP_EVERY * 0.7);
});
