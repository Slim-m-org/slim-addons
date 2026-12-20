import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Attention, alertFor, easyToMiss, needsMe, titleFor } from '../src/attention.ts';
import { LOST_SHOW_MS } from '../src/consts.ts';
import type { PrivView, PubView } from '../src/view.ts';

const view = (o: Partial<PubView>): PubView => ({ phase: 'turn', pend: null, ...o }) as PubView;
const priv = (opts: string[]): PrivView => ({ v: 1, seat: 0, hand: [], goal: '', opts });

test('the table waits on a person for their move, or for their private goal in the setup', () => {
  assert.equal(needsMe(view({ pend: { seat: 1 } as PubView['pend'] }), null, 1), true);
  assert.equal(needsMe(view({ pend: { seat: 1 } as PubView['pend'] }), null, 0), false);
  assert.equal(needsMe(view({ pend: { seat: 1 } as PubView['pend'] }), null, -1), false);
  assert.equal(needsMe(view({ phase: 'setup' }), priv(['a', 'b']), 0), true);
  assert.equal(needsMe(view({ phase: 'setup' }), priv([]), 0), false);
  assert.equal(needsMe(view({ phase: 'over', pend: { seat: 0 } as PubView['pend'] }), null, 0), false);
  assert.equal(needsMe(null, null, 0), false);
});

test('a turn pings once however often the table is drawn, and again for the next turn', () => {
  const a = new Attention();
  assert.equal(a.step(false, -1e9, ''), null);
  assert.deepEqual(a.step(true, -1e9, ''), { kind: 'turn' });
  for (let i = 0; i < 5; i++) assert.equal(a.step(true, -1e9, ''), null);
  assert.equal(a.step(false, -1e9, ''), null);
  assert.deepEqual(a.step(true, -1e9, ''), { kind: 'turn' });
  assert.equal(a.turn, 2);
});

test('going from the goal pick straight to the first turn counts as a new turn', () => {
  const a = new Attention();
  assert.deepEqual(a.step(true, -1e9, '', 'setup'), { kind: 'turn' });
  assert.equal(a.step(true, -1e9, '', 'setup'), null);
  assert.deepEqual(a.step(true, -1e9, '', 'turn'), { kind: 'turn' });
  assert.equal(a.step(true, -1e9, '', 'turn'), null);
});

test('a nudge pings once, wins over the turn it arrives with, and is ignored when it is not your turn', () => {
  const a = new Attention();
  assert.equal(a.step(false, 100, 'Ada'), null);
  assert.deepEqual(a.step(true, 200, 'Ada'), { kind: 'nudge', by: 'Ada' });
  assert.equal(a.step(true, 200, 'Ada'), null);
  assert.deepEqual(a.step(true, 900, 'Ben'), { kind: 'nudge', by: 'Ben' });
});

test('the banner and tab title say who is waiting, and a plain turn only where it could be missed', () => {
  const now = 50000;
  const nudged = alertFor(true, { by: 'Ada', at: now - 1000, now }, false, '3');
  assert.equal(nudged?.text, 'Ada is waiting for you');
  assert.equal(alertFor(true, { by: 'Ada', at: now - LOST_SHOW_MS - 1, now }, false, '3'), null);
  assert.equal(alertFor(true, { by: '', at: -1e9, now }, true, '3')?.text, 'Your turn');
  assert.equal(alertFor(false, { by: 'Ada', at: now, now }, true, '3'), null);
  assert.equal(titleFor('Nestling', nudged, true), 'Ada is waiting for you - Nestling');
  assert.equal(titleFor('Nestling', nudged, false), 'Nestling');
  assert.equal(titleFor('Nestling', null, true), 'Nestling');
});

test('a hidden, unfocused or tiny window is easy to miss; a roomy focused one is not', () => {
  const ok = { hidden: false, focused: true, width: 1200, height: 800 };
  assert.equal(easyToMiss(ok), false);
  assert.equal(easyToMiss({ ...ok, hidden: true }), true);
  assert.equal(easyToMiss({ ...ok, focused: false }), true);
  assert.equal(easyToMiss({ ...ok, width: 300 }), true);
  assert.equal(easyToMiss({ ...ok, height: 400 }), true);
  assert.equal(easyToMiss({ ...ok, width: 390, height: 844 }), false);
});
