import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Fx } from '../src/fx.ts';
import { EV_DIE, EV_PULSE, EV_THROW } from '../src/sim-types.ts';

const fx = () => new Fx({ sound: () => undefined, slot: () => 0, tower: () => ({ x: 5, y: 5 }) });

test('money numbers from a crowd dying together add up to one', () => {
  const f = fx();
  for (let i = 0; i < 5; i++) f.events([[EV_DIE, 0, 50 + i, 50, 0, 4]]);
  assert.equal(f.texts.length, 1);
  assert.equal(f.texts[0].s, '+20');
});

test('the gigachad winds up, then cracks the ground, throws enemies and kicks the screen', () => {
  const f = fx();
  f.events([[EV_PULSE, 1, 31, 3], [EV_THROW, 0, 60, 50]]);
  assert.equal(f.cracks.length, 0, 'nothing lands during the wind-up');
  assert.equal(f.shake, 0);
  f.update(0.3);
  assert.equal(f.cracks.length, 1);
  assert.equal(f.flings.length, 1);
  assert.ok(f.shake > 5);
  assert.ok(f.puffs.length > 10, 'debris');
  f.shakeScale = 0;
  assert.equal(f.shakePx, 0, 'reduced motion switches the kick off');
});

test('effects that nobody draws never pile up without bound', () => {
  const f = fx();
  for (let i = 0; i < 5000; i++) f.events([[EV_DIE, i, 50 + (i % 40), 50, 0, 4], [EV_PULSE, 1, 31, 3]]);
  for (const list of [f.puffs, f.texts, f.cracks, f.shots, f.rings, f.charges]) assert.ok(list.length <= 600, `${list.length} entries kept`);
});
