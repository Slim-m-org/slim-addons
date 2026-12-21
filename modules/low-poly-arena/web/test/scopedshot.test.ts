import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKSMAN, SHOT_ANGLE, SNIPER } from '../src/combat.ts';
import { dirFrom } from '../src/util.ts';
import { SIM_DT } from '../src/consts.ts';
import { LocalPlayer, type PlayerInput } from '../src/player.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { tracerStart } from '../src/shottrace.ts';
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
for (const weapon of [SNIPER, MARKSMAN]) {
  for (const secs of [0.3, 0.45, 0.9, 1.5, 3, 5.5, 9]) {
    test(`weapon ${weapon} scoped ${secs}s still: the shot goes through the reticle`, () => {
      const { p, now, rnd } = scoped(weapon, secs);
      assert.ok(miss(p, now, rnd) < 0.002);
    });
  }
}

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
