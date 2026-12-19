import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMBO } from '../src/consts.ts';
import { E_TROLL } from '../src/content.ts';
import { cellFree, posAt } from '../src/levels.ts';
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

function lone(kind: number, b: number): number {
  const s = new Sim({ level: 0, diff: 1, endless: false, crew: 1, seed: 3 });
  s.players[0].money = 99999;
  const p = posAt(s.level.routes[0], 6);
  let spot: [number, number] = [0, 0];
  let best = 99;
  for (let y = 0; y < 10; y++) for (let x = 0; x < 20; x++) if (cellFree(s.level, x, y) && Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < best) { best = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y); spot = [x, y]; }
  const r = s.place(0, kind, spot[0], spot[1]) as { id: number };
  for (let i = 0; i < b; i++) s.upgrade(0, r.id, 1);
  s.phase = 'wave';
  s.list = [];
  s.addEnemy(E_TROLL, 0, 5, 50);
  let n = 0;
  for (let i = 0; i < 450 && s.enemies.length; i++) { s.lives = 20; s.step(1 / 30); n += combos(s); s.events = []; }
  return n;
}

test('one dad never sets off a combo alone, at any upgrade, and his fire counts as dad', () => {
  for (let b = 0; b <= 3; b++) assert.equal(lone(6, b), 0, `dad with ${b} grill upgrades`);
  const s = mk();
  s.players[0].money = 9999;
  const e = s.addEnemy(E_TROLL, 0, 5, 50);
  s.zones.push({ x: e.x, y: e.y, r: 2, t: 5, dps: 10, slow: 0, slowT: 0, slot: 0, burn: 0, kind: 6 });
  s.step(1 / 30);
  s.events = [];
  s.hurt(e, 1, 0, false, -1, 1);
  assert.equal(combos(s), 1, 'dad fire then a fursuiter hit is two kinds');
});
