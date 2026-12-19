import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENEMIES, TOWERS } from '../src/content.ts';
import { STEP } from '../src/consts.ts';
import { Sim } from '../src/sim.ts';

function flexDamage(kind: number, enemy: number, weak: boolean): number {
  const s = new Sim({ level: 0, diff: 1, endless: false, crew: 1, seed: 3 });
  s.players[0].money = 1e6;
  s.buildT = 999;
  const placed = s.place(0, kind, 8, 3);
  assert.ok(placed.ok);
  const t = s.towers[0];
  s.startWave();
  s.enemies.length = 0;
  let e = s.addEnemy(enemy, 0, 0, 1);
  for (let d = 0; d < 30 && Math.hypot(e.x - t.x, e.y - t.y) > 1.6; d += 0.25) {
    s.enemies.length = 0;
    e = s.addEnemy(enemy, 0, d, 1);
  }
  assert.ok(Math.hypot(e.x - t.x, e.y - t.y) <= 1.6, 'the enemy is on the road next to the tower');
  e.hp = e.maxhp = 1e6;
  const saved = ENEMIES[enemy].res[kind];
  if (!weak) delete ENEMIES[enemy].res[kind];
  try {
    t.cd = 0;
    s.step(STEP);
    return e.maxhp - e.hp;
  } finally {
    if (saved !== undefined) ENEMIES[enemy].res[kind] = saved;
  }
}

test('the gigachad flexes at least 70% harder on a boss as on anything else', () => {
  assert.ok(flexDamage(2, 11, true) > 1.7 * flexDamage(2, 11, false));
});

test('the mod bans harder on trolls and speedrunners than on the rest', () => {
  assert.ok(flexDamage(5, 2, true) > 1.7 * flexDamage(5, 2, false));
  assert.ok(flexDamage(5, 10, true) > 1.5 * flexDamage(5, 10, false));
});

test('the streamer pays for itself within four waves', () => {
  const t = TOWERS[3];
  assert.ok(t.cost / t.base.income! <= 4, `${t.cost} pays ${t.base.income} a wave`);
  const s = new Sim({ level: 0, diff: 1, endless: false, crew: 1, seed: 3 });
  s.players[0].money = 1e6;
  s.place(0, 3, 8, 3);
  const before = s.players[0].money;
  s.buildT = 0.05;
  for (let i = 0; i < 30 * 70 && s.wave < 2; i++) s.step(STEP);
  assert.ok(s.players[0].money - before > t.base.income! * 0.9, 'a wave in, the streamer has paid out');
});

test('a tinkerer mine hits harder the more enemies are bunched on it', () => {
  const boom = (n: number): number => {
    const s = new Sim({ level: 0, diff: 1, endless: false, crew: 1, seed: 3 });
    s.players[0].money = 1e6;
    s.buildT = 999;
    s.place(0, 7, 8, 3);
    const es = Array.from({ length: n }, () => { const e = s.addEnemy(0, 0, 0, 1); e.hp = e.maxhp = 1e6; return e; });
    const at = es[0];
    for (const e of es) { e.x = at.x; e.y = at.y; e.v = 0; }
    s.mines.push({ id: 9999, x: at.x, y: at.y, tid: s.towers[0].id, slot: 0, rad: 0.9, dmg: 100, stun: 0, slow: 0, slowT: 0 });
    s.step(1e-6);
    return es[0].maxhp - es[0].hp;
  };
  assert.ok(boom(4) > 1.6 * boom(1));
});
