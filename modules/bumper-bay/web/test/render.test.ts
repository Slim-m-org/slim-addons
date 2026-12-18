import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { Fx } from '../src/fx.ts';
import { easedRing } from '../src/render.ts';
import { PH_PLAYING, PH_ROUND_END } from '../src/wire.ts';
import { EV_SINK } from '../src/sim.ts';

test('the pond keeps its ring while playing and swells back after a round', () => {
  assert.equal(easedRing({ ph: PH_PLAYING, pt: 5, ring: 3 }), 3);
  assert.equal(easedRing({ ph: PH_ROUND_END, pt: 0, ring: 3 }), 3);
  assert.equal(easedRing({ ph: PH_ROUND_END, pt: 3, ring: 3 }), C.R0);
  const mid = easedRing({ ph: PH_ROUND_END, pt: 0.8, ring: 3 });
  assert.ok(mid > 3 && mid < C.R0);
});

test('knock outs go to a short feed, not floating text', () => {
  const fx = new Fx({ sound() {} }, (s) => `P${s}`);
  for (let i = 0; i < 5; i++) fx.events([[EV_SINK, i, 10, 10, 1]]);
  assert.equal(fx.texts.length, 0);
  assert.equal(fx.feed.length, 3);
  fx.update(5);
  assert.equal(fx.feed.length, 0);
});
