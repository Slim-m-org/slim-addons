import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { EV_HOP, EV_LAND, newBoat, Sim } from '../src/sim.ts';
import type { Input } from '../src/sim.ts';

const idle: Input = { mx: 0, my: 0, dash: false, use: false, hop: false };
const hopIn: Input = { ...idle, hop: true };
const inputs = (a: Input, b: Input = idle): Array<Input | null> => [a, b, null, null, null, null, null, null];

function duel(): Sim {
  const s = new Sim(2);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, 0, 0, 0);
  s.boats[1] = newBoat(1, 5, 0, Math.PI);
  return s;
}

const run = (s: Sim, secs: number, inp: Array<Input | null>): void => {
  for (let i = 0; i < secs / C.STEP; i++) s.step(C.STEP, inp);
};

test('a hop rises, peaks at a readable height, and lands about half a second later', () => {
  const s = duel();
  const b = s.boats[0]!;
  s.step(C.STEP, inputs(hopIn));
  assert.ok(b.z > 0);
  let peak = 0;
  let steps = 1;
  while (b.z > 0 && steps < 200) { s.step(C.STEP, inputs(idle)); peak = Math.max(peak, b.z); steps++; }
  const air = steps * C.STEP;
  assert.ok(peak > 1.2 && peak < 2, `peak ${peak}`);
  assert.ok(air > 0.45 && air < 0.7, `air time ${air}`);
  assert.equal(b.z, 0);
  assert.equal(s.events.filter((e) => e[0] === EV_HOP).length, 1);
  assert.equal(s.events.filter((e) => e[0] === EV_LAND).length, 1);
});

test('a hop has a cooldown, and a second press in the air or too soon does nothing', () => {
  const s = duel();
  const b = s.boats[0]!;
  s.step(C.STEP, inputs(hopIn));
  const vz = b.vz;
  s.step(C.STEP, inputs(hopIn));
  assert.ok(b.vz < vz, 'no second takeoff in the air');
  while (b.z > 0) s.step(C.STEP, inputs(idle));
  s.step(C.STEP, inputs(hopIn));
  assert.equal(b.z, 0, 'still cooling down right after landing');
  run(s, C.HOP_CD, inputs(idle));
  s.step(C.STEP, inputs(hopIn));
  assert.ok(b.z > 0, 'ready again after the cooldown');
});

test('hopping dodges a ram that would otherwise land', () => {
  const rammed = duel();
  rammed.boats[1]!.vx = -30;
  run(rammed, 0.4, inputs(idle));
  assert.ok(rammed.boats[0]!.vx < -2, 'a boat that stays down is knocked back');

  const dodged = duel();
  dodged.boats[1]!.vx = -30;
  dodged.step(C.STEP, inputs(hopIn));
  run(dodged, 0.35, inputs(idle));
  assert.ok(Math.abs(dodged.boats[0]!.vx) < 0.5, 'a boat in the air is not touched');
  assert.ok(dodged.boats[1]!.x < 0, 'the ram sailed underneath');
});

test('a landing shoves a boat beside it and credits the hopper', () => {
  const s = duel();
  s.boats[1]!.x = 2.8;
  run(s, 0.1, inputs(hopIn));
  const before = s.boats[1]!.vx;
  run(s, 0.7, inputs(idle));
  assert.ok(s.boats[1]!.vx > before + 1 || s.boats[1]!.x > 3.5, 'pushed away');
  assert.equal(s.boats[1]!.hitBy, 0);
});

test('a landing far from anyone moves nobody', () => {
  const s = duel();
  s.boats[1]!.x = 12;
  run(s, 1, inputs(hopIn));
  assert.ok(Math.abs(s.boats[1]!.vx) < 0.01);
});

test('a boat cannot dash while it is in the air', () => {
  const s = duel();
  s.step(C.STEP, inputs(hopIn));
  s.step(C.STEP, inputs({ ...idle, mx: 1, dash: true }));
  assert.equal(s.boats[0]!.dashCd, 0);
});

test('a hop over the edge only counts when the boat lands', () => {
  const s = new Sim(1);
  s.place([0, 1]);
  const b = s.boats[0]!;
  b.x = C.R0 - 0.2; b.y = 0; b.vx = 9; b.vy = 0;
  s.step(C.STEP, inputs(hopIn));
  for (let i = 0; i < 20; i++) s.step(C.STEP, inputs(idle));
  assert.ok(b.alive, 'still afloat in the air');
  run(s, 1, inputs(idle));
  assert.equal(b.alive, false);
});

test('pogo springs hop again almost at once and land harder', () => {
  const plain = duel();
  plain.boats[1]!.x = 2.8;
  run(plain, 0.8, inputs(hopIn));
  const springs = duel();
  springs.boats[1]!.x = 2.8;
  springs.boats[0]!.pogo = 9;
  run(springs, 0.8, inputs(hopIn));
  assert.ok(springs.boats[1]!.vx > plain.boats[1]!.vx * 2, 'a harder shove');
  run(springs, 0.6, inputs(hopIn));
  assert.ok(springs.boats[0]!.hopCd <= C.POGO_CD, 'ready to hop again within the springs cooldown');
});

test('a hop made by the host lands in the sim through the input counter', async () => {
  const { Host } = await import('../src/host.ts');
  const host = new Host('me', { send: () => true, events: () => undefined, seed: 3 });
  host.settings.bots = 2;
  host.addHuman('me', 'Me');
  host.command({ c: 'start' });
  for (let i = 0; i < 4 * 60; i++) host.update(1 / 60);
  host.input('me', { x: 0, y: 0, d: 0, u: 0, h: 0 });
  host.update(1 / 60);
  host.input('me', { x: 0, y: 0, d: 0, u: 0, h: 1 });
  host.update(1 / 30);
  const me = host.sim.boats[host.byId('me')!.slot]!;
  assert.ok(me.z > 0);
});
