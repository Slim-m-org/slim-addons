import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMBO } from '../src/consts.ts';
import { E_TROLL } from '../src/content.ts';
import { Sim } from '../src/sim.ts';
import { EV_COMBO } from '../src/sim-types.ts';

const mk = () => new Sim({ level: 0, diff: 1, endless: false, crew: 2, seed: 4 });
const combos = (s: Sim) => s.events.filter((e) => e[0] === EV_COMBO).length;

test('two different tower kinds on one enemy set off a combo, one kind alone does not', () => {
  const s = mk();
  const e = s.addEnemy(E_TROLL, 0, 5, 1);
  s.hurt(e, 1, 0, true, -1, 0);
  s.hurt(e, 1, 0, true, -1, 0);
  assert.equal(combos(s), 0, 'the same kind twice');
  const before = e.hp;
  s.hurt(e, 1, 1, true, -1, 4);
  assert.equal(combos(s), 1);
  assert.ok(before - e.hp > e.maxhp * COMBO.share * 0.99, 'the bonus is a share of max health');
});

test('a combo waits out its cooldown and is credited to the hitter', () => {
  const s = mk();
  const e = s.addEnemy(E_TROLL, 0, 5, 1);
  s.hurt(e, 1, 0, true, -1, 0);
  s.hurt(e, 1, 1, true, -1, 4);
  const dealt = s.players[1].dealt;
  s.hurt(e, 1, 0, true, -1, 0);
  assert.equal(combos(s), 1, 'no second combo inside the cooldown');
  assert.ok(dealt > 1, 'the bonus counts as the hitter damage');
});

test('a hit that comes too late after the other kind is not a combo, and a spent-off share does nothing', () => {
  const s = mk();
  const e = s.addEnemy(E_TROLL, 0, 5, 1);
  s.hurt(e, 1, 0, true, -1, 0);
  s.t += COMBO.window + 0.5;
  s.hurt(e, 1, 1, true, -1, 4);
  assert.equal(combos(s), 0);
  const keep = COMBO.share;
  COMBO.share = 0;
  try {
    s.t += COMBO.cooldown + 1;
    s.hurt(e, 1, 0, true, -1, 0);
    assert.equal(combos(s), 0);
  } finally { COMBO.share = keep; }
});
