import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NightLog, NightWatch, addNight, cleanNights, clock, fastest, furthest, type NightRow, type Nights } from '../src/survival/nights.ts';
import { PHASE_ON, PHASE_OVER, PHASE_PREP, type SvFrame } from '../src/survival/pack.ts';

const frame = (wave: number, phase: number, o: Partial<SvFrame> = {}): SvFrame => ({ wave, phase, won: false, time: wave * 600, kills: wave * 20, crew: 2, players: [{ slot: 1 }, { slot: 2 }], ...o }) as unknown as SvFrame;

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
  assert.deepEqual(w.step(4, end, 1), { map: 4, crew: 2, won: true, time: 7614, wave: 10, kills: 200 });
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
  const n = { map: 4, crew: 2, won: true, time: 8000, wave: 10, kills: 300 };
  let s: Nights = addNight({}, n);
  s = addNight(s, { ...n, time: 9000, wave: 10 });
  assert.equal(s['14-2'].time, 8000);
  s = addNight(s, { ...n, time: 7000 });
  assert.equal(s['14-2'].time, 7000);
  s = addNight(s, { ...n, won: false, time: 20000, wave: 19, kills: 900 });
  assert.deepEqual(s['14-2'], { time: 7000, kills: 300, wave: 19, at: 20000, atKills: 900 });
  s = addNight(s, { ...n, won: false, time: 15000, wave: 19, kills: 910 });
  assert.equal(s['14-2'].at, 15000, 'the same wave reached sooner counts');
  assert.equal(addNight({}, { ...n, time: 80 })['14-2'].time, 0, 'eight seconds is no escape');
  s = addNight(s, { ...n, crew: 4 });
  assert.deepEqual(Object.keys(s), ['14-2', '14-4']);
});

test('what others wrote is checked', () => {
  const cleaned = cleanNights({ '14-2': { time: -5, wave: 'x', at: 1e99 }, '14-9': { time: 1 }, junk: 1, '3-1': { time: 5000.7, kills: 12, wave: 3, at: 9 }, '3-2': { time: 1, wave: 10 } });
  assert.deepEqual(Object.keys(cleaned).sort(), ['14-2', '3-1', '3-2']);
  assert.deepEqual(cleaned['14-2'], { time: 0, kills: 0, wave: 0, at: 864000, atKills: 0 });
  assert.equal(cleaned['3-1'].time, 5000);
  assert.equal(cleaned['3-2'].time, 0);
  assert.deepEqual(cleanNights('no'), {});
});

test('a new host that starts one wave back does not lose the record', () => {
  const w = new NightWatch();
  w.step(4, frame(1, PHASE_ON), 1);
  w.step(4, frame(5, PHASE_ON, { time: 3000 }), 1);
  w.step(4, frame(4, PHASE_PREP, { time: 2980 }), 1);
  assert.equal(w.step(4, frame(10, PHASE_OVER, { won: true, time: 7000 }), 1)?.time, 7000);
  w.step(4, frame(7, PHASE_ON, { time: 4000 }), 1);
  assert.equal(w.step(4, frame(10, PHASE_OVER, { won: true, time: 7000 }), 1), null, 'another run somebody walks into late still does not count');
});

test('two lone players with the same time keep their own lines', () => {
  const best = { time: 5000, kills: 300, wave: 10, at: 5000, atKills: 300 };
  const rows: NightRow[] = ['Ada', 'Bea'].map((name) => ({ name, me: false, value: { '14-1': best, '14-2': best } }));
  assert.deepEqual(fastest(rows, 4, 1).map((e) => e.names), [['Ada'], ['Bea']]);
  assert.deepEqual(furthest(rows, 4, 1).map((e) => e.names), [['Ada'], ['Bea']]);
  assert.deepEqual(fastest(rows, 4, 2).map((e) => e.names), [['Ada', 'Bea']]);
  rows[1].value = { '14-2': { ...best, kills: 280 } };
  assert.equal(fastest(rows, 4, 2).length, 2, 'the same time in two runs is two lines');
});

test('a list that cannot be read keeps what was read before', async () => {
  let down = false;
  const log = new NightLog(() => ({ update: async () => undefined, list: async () => { if (down) throw new Error('busy'); return [{ value: { '14-1': { time: 5000, wave: 10 } }, name: 'Ada', mine: true }]; } }));
  assert.equal((await log.board()).length, 1);
  down = true;
  assert.equal((await log.board()).length, 1);
});

test('team mates of one run share a line, and the fastest is first', () => {
  const row = (name: string, time: number, wave: number, at: number, me = false): NightRow => ({ name, me, value: { '14-2': { time, kills: 100, wave, at, atKills: 200 } } });
  const rows = [row('Ada', 8000, 12, 9000), row('Bea', 7000, 19, 12000, true), row('Cy', 7000, 19, 12000), row('Dee', 0, 19, 11000)];
  assert.deepEqual(fastest(rows, 4, 2).map((e) => [e.names, e.time, e.me]), [[['Bea', 'Cy'], 7000, true], [['Ada'], 8000, false]]);
  assert.deepEqual(furthest(rows, 4, 2).map((e) => [e.names, e.wave]), [[['Dee'], 19], [['Bea', 'Cy'], 19], [['Ada'], 12]]);
  assert.deepEqual(fastest(rows, 3, 2), []);
});

test('a night that could not be saved is tried again and not lost', async () => {
  let down = true;
  let held: unknown = null;
  const log = new NightLog(() => ({ update: async (_k, change) => { if (down) throw new Error('offline'); held = change(held); }, list: async () => [{ value: held, name: 'Ada', mine: true }] }));
  log.add({ map: 4, crew: 1, won: true, time: 5000, wave: 10, kills: 300 });
  assert.equal(await log.flush(), false);
  down = false;
  assert.equal(await log.flush(), true);
  assert.equal(await log.flush(), false, 'nothing is left to send');
  assert.equal(fastest(await log.board(), 4, 1)[0].time, 5000);
});
