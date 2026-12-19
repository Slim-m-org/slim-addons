import test from 'node:test';
import assert from 'node:assert/strict';
import { newBoat } from '../src/sim.ts';
import { View } from '../src/view.ts';
import { DEFAULT_SETTINGS, PH_PLAYING } from '../src/wire.ts';
import type { Snap, StateMsg } from '../src/wire.ts';

const snap = (n: number, t: number, x: number, ep = 1, extra: Partial<Snap> = {}): Snap => {
  const b = newBoat(0, x, 0, 0);
  b.vx = 10;
  return { ep, n, t, ph: PH_PLAYING, pt: t, simT: t, ring: 15, boats: [b], pickups: [], pads: [], hill: null, hillScore: [], hillGoal: 20, events: [], ...extra };
};
const st = (ep: number): StateMsg => ({ ep, ph: PH_PLAYING, rd: 1, rw: -1, win: -1, ar: 0, md: 0, settings: { ...DEFAULT_SETTINGS }, members: [], away: [], wait: '', rr: 0, bk: new Array(8).fill(-1), rdy: [] });

test('playback sits a moment behind and lands between two snapshots', () => {
  const v = new View();
  v.onSnap(snap(1, 1.0, 0), 1000);
  v.onSnap(snap(2, 1.05, 0.5), 1050);
  v.onSnap(snap(3, 1.1, 1.0), 1100);
  const f = v.frame(1100 + 5, 75)!;
  assert.ok(Math.abs(f.boats[0].x - 0.3) < 0.01, String(f.boats[0].x));
});

test('with no snapshots there is no frame', () => {
  assert.equal(new View().frame(0, 75), null);
});

test('a late snapshot is dropped and the newest wins', () => {
  const v = new View();
  assert.ok(v.onSnap(snap(5, 1, 0), 0));
  assert.equal(v.onSnap(snap(4, 0.9, 0), 0), null);
  assert.equal(v.onSnap(snap(5, 1, 0), 0), null);
  assert.ok(v.onSnap(snap(6, 1.05, 0), 0));
});

test('past the newest snapshot a boat is carried on a little and then held', () => {
  const v = new View();
  v.onSnap(snap(1, 1.0, 0), 1000);
  v.onSnap(snap(2, 1.05, 0.5), 1050);
  const soon = v.frame(1050 + 75 + 60, 75)!.boats[0].x;
  const late = v.frame(1050 + 75 + 2000, 75)!.boats[0].x;
  assert.ok(soon > 0.5 && soon < 0.5 + 0.12 * 10 + 0.01);
  assert.ok(Math.abs(late - (0.5 + 0.12 * 10)) < 1e-6);
});

test('a newer epoch replaces everything, an older one is ignored', () => {
  const v = new View();
  v.onState(st(1));
  v.onSnap(snap(10, 5, 3), 0);
  assert.ok(v.onSnap(snap(1, 0.1, 7, 2), 0));
  assert.equal(v.ep, 2);
  assert.equal(v.last!.n, 1);
  assert.equal(v.onSnap(snap(99, 9, 0, 1), 0), null);
  assert.equal(v.onState(st(1)), false);
  assert.equal(v.onState(st(2)), true);
});

test('the clock offset follows the fastest packets, so a jitter spike does not skip ahead', () => {
  const v = new View();
  for (let i = 0; i < 20; i++) v.onSnap(snap(i + 1, i * 0.05, i), 2000 + i * 50);
  v.onSnap(snap(21, 1.0, 21), 3000 + 400);
  const f = v.frame(3000 + 400 + 5, 75)!;
  assert.ok(f.boats[0].x <= 21 + 0.12 * 10 + 0.01, `${f.boats[0].x}`);
});

test('an angle crossing the wrap is interpolated the short way', () => {
  const v = new View();
  const a = snap(1, 1, 0);
  a.boats[0].ang = 3.1;
  const b = snap(2, 1.1, 0);
  b.boats[0].ang = -3.1;
  v.onSnap(a, 1000);
  v.onSnap(b, 1100);
  v.onSnap(snap(3, 1.2, 0), 1200);
  const f = v.frame(1100, 75)!;
  assert.ok(Math.abs(Math.abs(f.boats[0].ang) - Math.PI) < 0.2);
});

test('reset forgets the host that was followed', () => {
  const v = new View();
  v.onState(st(3));
  v.onSnap(snap(1, 1, 0, 3), 0);
  v.reset();
  assert.equal(v.ep, 0);
  assert.equal(v.st, null);
  assert.equal(v.frame(0, 75), null);
});
