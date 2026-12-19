import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Comeback } from '../src/comeback.ts';

test('a lost ping is asked again until the host answers', () => {
  const asked: number[] = [];
  const b = new Comeback((n) => asked.push(n));
  b.pend();
  for (let t = 0; t <= 5000; t += 100) assert.ok(b.waiting(t));
  assert.ok(asked.length >= 5 && asked.length <= 7, `${asked.length} asks in 5 s`);
  b.pong(asked[asked.length - 1]);
  assert.ok(!b.waiting(5100));
  const before = asked.length;
  b.waiting(9000);
  assert.equal(asked.length, before, 'quiet once answered');
});

test('a slow answer to an earlier ask since the return still counts', () => {
  const asked: number[] = [];
  const b = new Comeback((n) => asked.push(n));
  b.pend();
  const first = asked[0];
  for (let t = 0; t <= 2500; t += 100) b.waiting(t);
  b.pong(first);
  assert.ok(!b.waiting(2600));
});
