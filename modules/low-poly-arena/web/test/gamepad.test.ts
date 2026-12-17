import test from 'node:test';
import assert from 'node:assert/strict';
import { aimFriction, Gamepad, hintLines, kindOf, lookCurve, startHint, stick, type PadLike } from '../src/gamepad.ts';
import type { ViewEnt } from '../src/interp.ts';

function pad(over: { axes?: number[]; down?: number[]; id?: string } = {}): PadLike {
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: over.down?.includes(i) === true, value: over.down?.includes(i) ? 1 : 0 }));
  return { id: over.id ?? 'Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', connected: true, axes: over.axes ?? [0, 0, 0, 0], buttons };
}

function rig(first: () => PadLike | null): Gamepad {
  let t = 0;
  return new Gamepad(() => [first()], () => (t += 100));
}

test('a stick inside the dead zone is nothing and leaves it from zero', () => {
  assert.deepEqual(stick(0.1, 0.1), [0, 0]);
  const [x] = stick(0.2, 0);
  assert.ok(x > 0 && x < 0.1, `just out of the zone ${x}`);
  const [fx, fy] = stick(1, 1);
  assert.ok(Math.abs(Math.hypot(fx, fy) - 1) < 1e-9, 'a corner is capped to a full push');
  assert.deepEqual(stick(Number.NaN, 0), [0, 0]);
});

test('the look curve is gentle for small pushes and exact at the ends', () => {
  assert.equal(lookCurve(0), 0);
  assert.ok(Math.abs(lookCurve(1) - 1) < 1e-9);
  assert.ok(lookCurve(0.5) < 0.5);
  assert.ok(lookCurve(0.8) > lookCurve(0.4));
});

test('the pad moves, looks and fires, and its buttons are edges where they should be', () => {
  let p = pad({ axes: [0.9, -1, 0.6, 0.0], down: [7, 0] });
  const g = rig(() => p);
  g.lookScale = () => 1;
  const f = g.poll(0.016);
  assert.ok(f.fwd > 0.7 && f.side > 0.5, 'stick up is forward, right is right');
  assert.ok(f.dyaw < 0, 'stick right turns right');
  assert.ok(f.fire && f.jump && !f.aim);
  p = pad({ down: [2, 3, 5] });
  const e = g.poll(0.016);
  assert.ok(e.reload && e.switchToggle && e.zip);
  const again = g.poll(0.016);
  assert.ok(!again.reload && !again.switchToggle && !again.zip, 'held buttons do not repeat');
});

test('looking down the stick looks down, and the sensitivity scale reaches the turn', () => {
  let scale = 1;
  const g = rig(() => pad({ axes: [0, 0, 0, 1] }));
  g.lookScale = () => scale;
  const a = g.poll(0.1);
  assert.ok(a.dpitch < 0);
  scale = 0.25;
  const b = g.poll(0.1);
  assert.ok(Math.abs(b.dpitch) < Math.abs(a.dpitch) * 0.3);
});

test('aim slowdown near an enemy can be switched off with the view button and right stick', () => {
  let p = pad({ axes: [0, 0, 1, 0] });
  const g = rig(() => p);
  g.lookScale = () => 1;
  g.friction = () => 1;
  const slow = Math.abs(g.poll(0.1).dyaw);
  p = pad({ axes: [0, 0, 1, 0], down: [8] });
  g.poll(0.1);
  p = pad({ axes: [0, 0, 1, 0], down: [8, 11] });
  g.poll(0.1);
  assert.equal(g.assist, false);
  p = pad({ axes: [0, 0, 1, 0] });
  const fast = Math.abs(g.poll(0.1).dyaw);
  assert.ok(slow < fast * 0.7, `${slow} against ${fast}`);
});

test('the right stick press strikes once, and not while it switches the aim help', () => {
  let down: number[] = [11];
  const g = rig(() => pad({ down }));
  assert.equal(g.poll(0.016).melee, true);
  assert.equal(g.poll(0.016).melee, false, 'held does not repeat');
  down = [];
  g.poll(0.016);
  down = [8, 11];
  assert.equal(g.poll(0.016).melee, false);
});

test('the menu button starts and pauses, and a missing or blocked pad does nothing at all', () => {
  let p: PadLike | null = pad({ down: [9] });
  const g = rig(() => p);
  let starts = 0;
  g.onStart = () => starts++;
  g.poll(0.016);
  g.poll(0.016);
  assert.equal(starts, 1, 'once per press');
  p = null;
  assert.equal(g.poll(0.016).active, false);
  const blocked = new Gamepad(() => {
    throw new Error('SecurityError: gamepad is not allowed here');
  });
  assert.equal(blocked.poll(0.016).active, false);
  assert.equal(blocked.connected, false);
  assert.equal(blocked.hint(true), null);
  const none = new Gamepad(() => []);
  assert.equal(none.poll(0.016).active, false);
});

test('left stick click sprints until the stick is let go', () => {
  let p = pad({ axes: [0, -1, 0, 0] });
  const g = rig(() => p);
  p = pad({ axes: [0, -1, 0, 0], down: [10] });
  assert.equal(g.poll(0.016).sprint, true);
  p = pad({ axes: [0, -1, 0, 0] });
  assert.equal(g.poll(0.016).sprint, true);
  p = pad({ axes: [0, 0, 0, 0] });
  assert.equal(g.poll(0.016).sprint, false);
});

test('hints name the buttons of the device in use', () => {
  assert.equal(kindOf('054c-09cc-Wireless Controller'), 'playstation');
  assert.equal(kindOf('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)'), 'xbox');
  assert.equal(kindOf('57e-2009-Pro Controller'), 'switch');
  assert.equal(kindOf('Some Pad'), 'generic');
  assert.match(startHint('playstation'), /Options/);
  assert.match(hintLines('playstation').join(' '), /Fire R2.*Jump Cross/);
  assert.match(hintLines('xbox').join(' '), /Fire RT.*Jump A/);
  const g = rig(() => pad({ id: '054c-09cc-Wireless Controller', axes: [0.8, 0, 0, 0] }));
  g.poll(0.016);
  assert.match(g.hint(false)?.join(' ') ?? '', /R2/);
  g.keyboardUsed();
  assert.equal(g.hint(false), null, 'a player on the keyboard sees no pad hints in play');
  assert.match(g.hint(true)?.[0] ?? '', /Options/);
});

const view = (x: number, z: number): ViewEnt => ({ slot: 1, name: 'x', bot: false, x, y: 0, z, yaw: 0, pitch: 0, speed: 0, phase: 0, alive: true, watching: false, scoped: false, crouch: false, ground: true, protect: false, reloading: false, hp: 100, weapon: 0, kills: 0, deaths: 0, lastShotAt: 0, meleeAt: 0, swings: 0 });

test('only an enemy near the middle of the view slows the aim', () => {
  const eye: [number, number, number] = [0, 1.6, 0];
  assert.ok(aimFriction([view(0, -20)], eye, 0, 0) > 0.7, 'dead ahead');
  assert.equal(aimFriction([view(15, -20)], eye, 0, 0), 0, 'off to the side');
  assert.equal(aimFriction([view(0, 20)], eye, 0, 0), 0, 'behind');
  assert.equal(aimFriction([{ ...view(0, -20), alive: false }], eye, 0, 0), 0, 'dead');
  assert.equal(aimFriction([view(0, -200)], eye, 0, 0), 0, 'too far');
});
