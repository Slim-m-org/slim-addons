import assert from 'node:assert/strict';
import { test } from 'node:test';
import { endClock, endText, type EndRow } from '../src/endclock.ts';
import { FINISH_GRACE_MS, PHASE_RACING, PHASE_RESULTS } from '../src/consts.ts';
import { Race } from '../src/race.ts';
import { encodeState, parseState } from '../src/wire.ts';

const row = (name: string, finishMs: number, over: Partial<EndRow> = {}): EndRow => ({ name, bot: false, finishMs, present: true, ...over });

test('there is no clock until somebody has finished', () => {
  assert.equal(endClock([row('Ada', -1), row('Bea', -1)], 50000), null);
});

test('after the first finish it counts the grace time down and names who is still out', () => {
  const c = endClock([row('Ada', 100000), row('Bea', -1), row('Pip', -1, { bot: true })], 100000 + 4000);
  assert.ok(c);
  assert.equal(c.seconds, Math.ceil((FINISH_GRACE_MS - 4000) / 1000));
  assert.deepEqual(c.waiting, ['Bea']);
});

test('a bot that finishes first starts the clock for the people', () => {
  const c = endClock([row('Pip', 90000, { bot: true }), row('Ada', -1)], 95000);
  assert.ok(c);
  assert.equal(c.seconds, Math.ceil((FINISH_GRACE_MS - 5000) / 1000));
});

test('no clock when every present person is done or gone', () => {
  assert.equal(endClock([row('Ada', 1000), row('Bea', -1, { present: false })], 5000), null);
});

test('it never goes below zero', () => {
  const c = endClock([row('Ada', 1000), row('Bea', -1)], 1000 + FINISH_GRACE_MS + 9000);
  assert.equal(c?.seconds, 0);
});

test('the words differ for the driver still racing and for one waiting', () => {
  const c = { seconds: 12, waiting: ['Bea', 'Cy', 'Dee'] };
  assert.equal(endText(c, true), 'Race ends in 12s');
  assert.equal(endText(c, false), 'Waiting for Bea, Cy +1  12s');
});

test('the gap to the winner is written the way it is said', async () => {
  const { fmtGap } = await import('../src/util.ts');
  assert.equal(fmtGap(168), '+0.168');
  assert.equal(fmtGap(5200), '+5.200');
  assert.equal(fmtGap(75250), '+1:15.250');
  assert.equal(fmtGap(0), '');
});

// Ada finishes; the others either stand still while their pages report, or say nothing at all.
function promisedAndActual(mode: 'still' | 'silent'): { promised: number; actual: number } {
  const race = new Race(4);
  race.setBots(0);
  for (const [id, n] of [['a', 'Ada'], ['b', 'Bea'], ['c', 'Cy']]) race.join(id, n);
  race.start();
  const report = (id: string, moving: boolean): void => {
    const r = race.racerOf(id)!;
    race.report(id, { x: r.k.x, z: r.k.z, yaw: 0, vx: moving ? 20 : 0, vz: 0, flags: 0 });
  };
  let lastClock = 0;
  const tick = (): void => {
    race.step(16.7);
    if (race.phase === PHASE_RACING) lastClock = race.clock;
    report('a', true);
    if (mode === 'still') { report('b', false); report('c', false); }
  };
  for (let i = 0; i < 600 && race.phase !== PHASE_RACING; i++) tick();
  for (let i = 0; i < 240; i++) tick();
  race.racerOf('a')!.finishMs = race.clock;
  (race as unknown as { firstFinishAt: number }).firstFinishAt = race.clock;
  tick();
  const promised = race.endsAtMs();
  for (let i = 0; i < 20000 && race.phase !== PHASE_RESULTS; i++) tick();
  assert.equal(race.phase, PHASE_RESULTS);
  return { promised, actual: lastClock };
}

test('the host promises the real end when the people left are standing still', () => {
  const { promised, actual } = promisedAndActual('still');
  assert.ok(Math.abs(promised - actual) < 1500, `promised ${promised} ended ${actual}`);
  assert.ok(promised < 20000, 'earlier than the fixed grace would have said');
});

test('the host promises the real end when the people left have gone silent', () => {
  const { promised, actual } = promisedAndActual('silent');
  assert.ok(Math.abs(promised - actual) < 1500, `promised ${promised} ended ${actual}`);
});

test('the clock uses the host time, and still shows when nobody present is left to wait for', () => {
  const c = endClock([row('Ada', 1000), row('Bea', -1, { present: false })], 5000, 12000);
  assert.equal(c?.seconds, 7);
  assert.equal(endText(c!, false), 'Race ends in 7s');
});

test('the end time travels in the state frame, and an older frame without it still parses', () => {
  const base = { phase: 2, clock: 5, karts: [], slicks: [], pods: [], boxes: 1 };
  assert.equal(parseState(JSON.parse(encodeState({ ...base, endsAt: 24000.4 })))?.endsAt, 24000);
  const old = JSON.parse(encodeState(base));
  assert.equal('e' in old, false);
  assert.equal(parseState(old)?.endsAt, -1);
});
