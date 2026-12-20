import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NightLog, NightWatch, addNight, cleanNights, clock, fastest, furthest, type NightRow, type Nights } from '../src/survival/nights.ts';
import { PHASE_ON, PHASE_OVER, PHASE_PREP, type SvFrame } from '../src/survival/pack.ts';

const frame = (wave: number, phase: number, o: Partial<SvFrame> = {}): SvFrame => ({ wave, phase, won: false, time: wave * 600, crew: 2, players: [{ slot: 1 }, { slot: 2 }], ...o }) as unknown as SvFrame;

test('a time reads as minutes, seconds and tenths', () => {
  assert.equal(clock(7), '0:00.7');
  assert.equal(clock(7614), '12:41.4');
  assert.equal(clock(36615), '1:01:01.5');
});

test('a run is handed over once, to somebody who was there from the start', () => {
  const w = new NightWatch();
  assert.equal(w.step(4, frame(0, PHASE_PREP), 1), null);
  assert.equal(w.step(4, frame(10, PHASE_ON), 1), null);
  const end = frame(10, PHASE_OVER, { won: true, time: 7614 });
  assert.deepEqual(w.step(4, end, 1), { map: 4, crew: 2, won: true, time: 7614, wave: 10 });
  assert.equal(w.step(4, end, 1), null);
  w.step(4, frame(0, PHASE_PREP), 1);
  assert.equal(w.step(4, frame(3, PHASE_OVER), 1)?.wave, 3, 'the next night counts too');
});

test('joining late, watching and an older host leave no record', () => {
  const late = new NightWatch();
  late.step(4, frame(6, PHASE_ON), 1);
  assert.equal(late.step(4, frame(10, PHASE_OVER, { won: true }), 1), null);
  const watching = new NightWatch();
  watching.step(4, frame(1, PHASE_ON), 7);
  assert.equal(watching.step(4, frame(10, PHASE_OVER, { won: true }), 7), null);
  const old = new NightWatch();
  old.step(4, frame(1, PHASE_ON, { time: 0 }), 1);
  assert.equal(old.step(4, frame(10, PHASE_OVER, { won: true, time: 0 }), 1), null);
});

test('only a faster escape and a further wave replace what is saved, per map and team size', () => {
  const n = { map: 4, crew: 2, won: true, time: 8000, wave: 10 };
  let s: Nights = addNight({}, n);
  s = addNight(s, { ...n, time: 9000, wave: 10 });
  assert.equal(s['4-2'].time, 8000);
  s = addNight(s, { ...n, time: 7000 });
  assert.equal(s['4-2'].time, 7000);
  s = addNight(s, { ...n, won: false, time: 100, wave: 19 });
  assert.deepEqual(s['4-2'], { time: 7000, wave: 19, at: 100 });
  s = addNight(s, { ...n, crew: 4 });
  assert.deepEqual(Object.keys(s), ['4-2', '4-4']);
});

test('what others wrote is checked', () => {
  assert.deepEqual(cleanNights({ '4-2': { time: -5, wave: 'x', at: 1e99 }, '4-9': { time: 1 }, junk: 1, '3-1': { time: 12.7, wave: 3 } }), { '4-2': { time: 0, wave: 0, at: 864000 }, '3-1': { time: 12, wave: 3, at: 0 } });
  assert.deepEqual(cleanNights('no'), {});
});

test('team mates of one run share a line, and the fastest is first', () => {
  const row = (name: string, time: number, wave: number, at: number, me = false): NightRow => ({ name, me, value: { '4-2': { time, wave, at } } });
  const rows = [row('Ada', 8000, 12, 9000), row('Bea', 7000, 19, 12000, true), row('Cy', 7000, 19, 12000), row('Dee', 0, 19, 11000)];
  assert.deepEqual(fastest(rows, 4, 2).map((e) => [e.names, e.time, e.me]), [[['Bea', 'Cy'], 7000, true], [['Ada'], 8000, false]]);
  assert.deepEqual(furthest(rows, 4, 2).map((e) => [e.names, e.wave]), [[['Dee'], 19], [['Bea', 'Cy'], 19], [['Ada'], 12]]);
  assert.deepEqual(fastest(rows, 3, 2), []);
});

test('a night that could not be saved is tried again and not lost', async () => {
  let down = true;
  let held: unknown = null;
  const log = new NightLog(() => ({ update: async (_k, change) => { if (down) throw new Error('offline'); held = change(held); }, list: async () => [{ value: held, name: 'Ada', mine: true }] }));
  log.add({ map: 4, crew: 1, won: true, time: 5000, wave: 10 });
  assert.equal(await log.flush(), false);
  down = false;
  assert.equal(await log.flush(), true);
  assert.equal(await log.flush(), false, 'nothing is left to send');
  assert.equal(fastest(await log.board(), 4, 1)[0].time, 5000);
});
