import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { svOf } from '../src/survival/game.ts';
import { PAD_SECS } from '../src/survival/layout.ts';
import { PHASE_ON, PHASE_OVER } from '../src/survival/pack.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { WIN_WAVE } from '../src/survival/waves.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { Hand, run } from './survivalbot.ts';

test('after the last wave the tram comes, the team walks to its pad, holds it and the night is won', () => {
  const h = new Host(instanceOf(0), { rnd: mulberry32(11), bots: BOTS_OFF });
  const hands = [new Hand(h, 'p0', 'P0'), new Hand(h, 'p1', 'P1')];
  h.setMode(MODES.indexOf(SURVIVAL));
  for (const hand of hands) hand.send(64);
  const sv = svOf(h);
  run(h, hands, 1);
  sv.wave = WIN_WAVE;
  sv.phase = PHASE_ON;
  sv.queue = [];
  sv.foes = [];
  run(h, hands, 3);
  assert.ok(sv.exitOpen, 'the tram shows up when the last wave is cleared');
  assert.ok(!sv.won, 'it takes time on the pad');
  const from = h.t;
  // What comes at them is the balance tests' business; here the pad is held.
  run(h, hands, 120, () => {
    sv.foes = [];
    sv.queue = [];
    return sv.won;
  });
  assert.ok(h.t - from >= (PAD_SECS - 3) * 1000, `won after ${((h.t - from) / 1000).toFixed(0)} s on the pad`);
  const z = sv.frame();
  assert.ok(sv.won, 'the team reached the pad and the night was won');
  assert.equal(z.phase, PHASE_OVER);
  assert.ok(z.won, 'the results say so');
});
