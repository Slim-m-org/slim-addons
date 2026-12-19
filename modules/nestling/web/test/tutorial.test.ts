import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Tutorial } from '../src/tutorial.ts';

test('the lesson waits for the move it teaches and refuses others', () => {
  const t = new Tutorial(() => undefined, () => undefined);
  assert.equal(t.view?.pend?.seat, 0);
  assert.equal(t.act({ t: 'f', p: [0, 1] }), false);
  assert.match(t.rejected, /Next/);
  t.next();
  assert.equal(t.step, 1);
  assert.equal(t.act({ t: 's', d: [0, 1] }), false);
  assert.equal(t.step, 1);
  assert.equal(t.act({ t: 'f', p: [0, 1] }), true);
  assert.equal(t.step, 2);
  assert.equal(t.rejected, '');
});

test('the lesson has a fixed hand and finishes after the last step', () => {
  const t = new Tutorial(() => undefined, () => undefined);
  assert.equal(t.priv?.hand.length, 5);
  assert.equal(t.finished, false);
  t.step = 6;
  assert.equal(t.finished, true);
});
