import assert from 'node:assert/strict';
import { test } from 'node:test';
import { endClock, endText, type EndRow } from '../src/endclock.ts';
import { FINISH_GRACE_MS } from '../src/consts.ts';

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
