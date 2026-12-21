import test from 'node:test';
import assert from 'node:assert/strict';
import { looseness, MARKSMAN, SHOT_ANGLE, SNIPER, WEAPONS } from '../src/combat.ts';
import { dirFrom } from '../src/util.ts';
import { SIM_DT } from '../src/consts.ts';
import { LocalPlayer, type PlayerInput } from '../src/player.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { muzzleStart, tracerStart } from '../src/shottrace.ts';
import { world } from './room.ts';

const idle: PlayerInput = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };

function scoped(weapon: number, secs: number): { p: LocalPlayer; now: number; rnd: () => number } {
  const p = new LocalPlayer();
  p.place(28, 0, 9, 0.4, 1);
  p.alive = true;
  p.loadout = [weapon];
  p.weapon = weapon;
  const rnd = mulberry32(7);
  let now = 0;
  for (let i = 0; i < secs / SIM_DT; i++, now += SIM_DT * 1000) p.step(world, { ...idle, aim: true }, now, SIM_DT, rnd, 0);
  return { p, now, rnd };
}

// The error between where the reticle points and where the claimed shot goes, in degrees.
function miss(p: LocalPlayer, now: number, rnd: () => number): number {
  const res = p.step(world, { ...idle, aim: true, fire: true }, now, SIM_DT, rnd, 0);
  const before = { yaw: p.viewYaw(), pitch: p.viewPitch() };
  assert.equal(res.shots.length, 1);
  const s = res.shots[0];
  const dy = (s.yaw / SHOT_ANGLE - before.yaw) * Math.cos(before.pitch);
  const dp = s.pitch / SHOT_ANGLE - before.pitch;
  return (Math.hypot(dy, dp) * 180) / Math.PI;
}

// A scope held at any moment of the breath must send the bullet through the reticle.
for (const secs of [0.3, 0.45, 0.9, 1.5, 3, 5.5, 9]) {
  test(`sniper scoped ${secs}s still: the shot goes through the reticle`, () => {
    const { p, now, rnd } = scoped(SNIPER, secs);
    assert.ok(miss(p, now, rnd) < 0.002);
  });
}

test('the marksman rifle has no breath, so its scope is dead still and the shot is on the reticle', () => {
  const { p, now, rnd } = scoped(MARKSMAN, 4);
  assert.equal(p.viewYaw(), p.viewYaw(0));
  assert.ok(miss(p, now, rnd) < 0.002);
});

test('an unsteady sniper scope really wanders, so the shot tests above prove something', () => {
  const { p } = scoped(SNIPER, 9);
  const a = p.viewPitch();
  const b = (() => scoped(SNIPER, 9.5).p.viewPitch())();
  assert.ok(Math.abs(a - b) > 0.0005, `${a} ${b}`);
});

const deg = (r: number): number => (r * 180) / Math.PI;

// Letting go of the scope must not snap the view, whatever moment of the breath it happens at.
for (const secs of [0.3, 0.9, 2, 5, 9]) {
  test(`letting go of the scope after ${secs}s moves the view smoothly`, () => {
    const { p, now, rnd } = scoped(SNIPER, secs);
    let t = now;
    let [yaw, pitch] = [p.viewYaw(), p.viewPitch()];
    let worst = 0;
    for (let i = 0; i < 40; i++, t += SIM_DT * 1000) {
      p.step(world, idle, t, SIM_DT, rnd, 0);
      worst = Math.max(worst, deg(Math.abs(p.viewYaw() - yaw)), deg(Math.abs(p.viewPitch() - pitch)));
      [yaw, pitch] = [p.viewYaw(), p.viewPitch()];
    }
    assert.ok(worst < 0.2, `${worst} degrees in one tick`);
  });
}

test('the picture between two ticks is between their sways', () => {
  const { p } = scoped(SNIPER, 9);
  assert.ok(Math.abs(p.viewYaw(0.5) - p.viewYaw(1)) < (0.1 * Math.PI) / 180);
  assert.notEqual(p.viewYaw(0), p.viewYaw(1));
});

test('the tracer of a scoped shot leaves from the line of sight, not below it', () => {
  const o = [10, 1.6, 4];
  const [yaw, pitch] = [0.4, -0.05];
  const from = tracerStart(o, yaw, pitch, 1);
  const f = dirFrom(yaw, pitch);
  const rel = from.map((v, i) => v - o[i]);
  const along = rel[0] * f[0] + rel[1] * f[1] + rel[2] * f[2];
  assert.ok(Math.hypot(rel[0] - f[0] * along, rel[1] - f[1] * along, rel[2] - f[2] * along) < 1e-9);
  assert.ok(tracerStart(o, yaw, pitch, 0)[1] < from[1] - 0.05, 'the hip tracer still leaves from the gun');
});


for (const secs of [2, 4]) {
  for (const off of [3, 6]) {
    test(`the picture does not jump when the scope is let go until tick ${off} and taken up again after ${secs}s`, () => {
      const { p, now, rnd } = scoped(SNIPER, secs);
      let t = now;
      let [yaw, pitch] = [p.viewYaw(), p.viewPitch()];
      let worst = 0;
      for (let i = 0; i < 60; i++, t += SIM_DT * 1000) {
        p.step(world, { ...idle, aim: i < 3 || i > off }, t, SIM_DT, rnd, 0);
        worst = Math.max(worst, deg(Math.abs(p.viewYaw() - yaw)), deg(Math.abs(p.viewPitch() - pitch)));
        [yaw, pitch] = [p.viewYaw(), p.viewPitch()];
      }
      assert.ok(worst < 0.2, `${worst} degrees in one tick`);
    });
  }
}

for (const secs of [1.5, 2, 3, 4]) {
  test(`a shot on the tick the scope is let go, after ${secs}s, still goes through the reticle`, () => {
    const { p, now, rnd } = scoped(SNIPER, secs);
    const res = p.step(world, { ...idle, aim: false, fire: true }, now, SIM_DT, rnd, 0);
    assert.ok(p.aim > 0.85, 'the scope is still up');
    const s = res.shots[0];
    const [by, bp] = [p.viewYaw(), p.viewPitch()];
    const off = (Math.hypot((s.yaw / SHOT_ANGLE - by) * Math.cos(bp), s.pitch / SHOT_ANGLE - bp) * 180) / Math.PI;
    const spread = looseness(WEAPONS[SNIPER], p.aim, 0, true);
    assert.ok(off <= spread + 0.002, `${off} degrees, spread ${spread}`);
  });
}

test('a quick tap off and on of the scope keeps some steadiness, eased rather than snapped', () => {
  const { p, now, rnd } = scoped(SNIPER, 4);
  const before = p.steadiness();
  let t = now;
  p.step(world, idle, t, SIM_DT, rnd, 0);
  t += SIM_DT * 1000;
  p.step(world, { ...idle, aim: true }, t, SIM_DT, rnd, 0);
  assert.ok(before > 0.5 && p.steadiness() === 0);
});

test('the tracer leaves the hip muzzle, the line of sight, and halfway between at half aim', () => {
  const o = [3, 1.6, -2];
  const [yaw, pitch] = [0.7, 0.1];
  const f = dirFrom(yaw, pitch);
  const sight = [o[0] + f[0] * 0.8, o[1] + f[1] * 0.8, o[2] + f[2] * 0.8];
  const hip = muzzleStart(o, yaw, pitch, 0);
  const half = tracerStart(o, yaw, pitch, 0.5);
  half.forEach((v, i) => assert.ok(Math.abs(v - (hip[i] + sight[i]) / 2) < 1e-9));
  tracerStart(o, yaw, pitch, 0).forEach((v, i) => assert.ok(Math.abs(v - hip[i]) < 1e-9));
  tracerStart(o, yaw, pitch, 1).forEach((v, i) => assert.ok(Math.abs(v - sight[i]) < 1e-9));
});
