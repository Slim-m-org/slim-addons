import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PHASE_RACING } from '../src/consts.ts';
import { giveBoost, LEGACY_TOP_SPEED, TOP_SPEED, VERGE } from '../src/kart.ts';
import { encodeMeta, parseMeta } from '../src/wire.ts';
import { Room } from './room.ts';

test('a host change in the lobby keeps the room racing at the new speed', () => {
  const room = new Room();
  room.add('p0', 'Ann');
  const b = room.add('p1', 'Ben');
  room.run(2);
  room.frozen.add('p0');
  room.giveHost('p1');
  room.run(2);
  b.sendCmd({ c: 'set', bots: 0, laps: 2, track: 1 });
  room.run(0.5);
  b.sendCmd({ c: 'go' });
  room.run(10, () => b.phase === PHASE_RACING);
  assert.equal(b.race!.top, TOP_SPEED);
});

test('a host that has no race yet does not lose the rules a page told it', () => {
  const room = new Room();
  room.add('p0', 'Ann');
  const b = room.add('p1', 'Ben');
  room.frozen.add('p0');
  room.giveHost('p1');
  assert.equal(b.race, null, 'the new host is still asking the room');
  room.add('p2', 'Cy');
  b.onMsg('p2', { c: 'ver', v: 2 });
  room.run(15, () => b.race !== null);
  room.run(1);
  assert.equal(b.race!.people.get('p2')?.ver, 2);
});

test('a rules announcement that did not go out is sent again', () => {
  const room = new Room();
  room.add('p0', 'Ann');
  const b = room.add('p1', 'Ben');
  let up = false;
  const real = (b as unknown as { net: { send(to: string, j: string): boolean } }).net;
  const send = real.send.bind(real);
  real.send = (to, j) => (up ? send(to, j) : false);
  room.run(2);
  assert.equal(room.sessions.get('p0')!.race!.people.get('p1')!.ver, 1);
  up = true;
  room.run(2);
  assert.ok(room.sessions.get('p0')!.race!.people.get('p1')!.ver >= 2);
});

test('pressed into a wall at the new speed is felt once in a while, not every step', () => {
  const room = new Room();
  let hits = 0;
  const a = room.add('p0', 'Ann', { wall: () => { hits++; } });
  room.add('p1', 'Ben');
  room.run(1);
  a.sendCmd({ c: 'go' });
  room.run(10, () => a.phase === PHASE_RACING);
  const d = a.driver;
  let steps = 0;
  const step = (side: number): void => {
    d.place(60, 0);
    d.top = TOP_SPEED;
    const edge = d.track.at(60, 0).hw + VERGE - 0.4;
    const at = d.track.at(60, side * edge);
    d.k.x = at.x;
    d.k.z = at.z;
    d.k.vx = Math.sin(at.yaw) * 30;
    d.k.vz = Math.cos(at.yaw) * 30;
    hits = 0;
    steps = 0;
    for (let i = 0; i < 90; i++) {
      giveBoost(d.k, 1, 1.6);
      (a as unknown as { driverStep(c: boolean, d: boolean): void }).driverStep(false, false);
      if (d.news.wall > 0) steps++;
    }
  };
  let most = 0;
  let pressed = 0;
  for (const side of [-1, 1]) {
    a.input.steer = side;
    a.input.throttle = 1;
    step(side);
    most = Math.max(most, hits);
    pressed = Math.max(pressed, steps);
  }
  assert.ok(pressed > 30, `the kart was pressed into the wall on ${pressed} steps`);
  assert.ok(most <= 8, `${most} wall hits in 1.5 s`);
});

test('an older host that sends no top speed does not drag a race at 46 down to 34', () => {
  const room = new Room();
  room.add('p0', 'Ann');
  const b = room.add('p1', 'Ben');
  room.run(1);
  room.sessions.get('p0')!.sendCmd({ c: 'go' });
  room.run(10, () => b.phase === PHASE_RACING);
  assert.equal(b.top, TOP_SPEED);
  const o = JSON.parse(encodeMeta(b.meta!)) as Record<string, unknown>;
  delete o.v;
  const m = parseMeta(o)!;
  (b as unknown as { ingestMeta(m: unknown): void }).ingestMeta(m);
  assert.equal(b.top, TOP_SPEED);
  const lobby = parseMeta({ ...o, p: 0 })!;
  (b as unknown as { ingestMeta(m: unknown): void }).ingestMeta(lobby);
  const next = parseMeta({ ...o, p: 1 })!;
  (b as unknown as { ingestMeta(m: unknown): void }).ingestMeta(next);
  assert.equal(b.top, LEGACY_TOP_SPEED, 'a new race from a host that never says gets the old speed');
});
