import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP } from '../src/consts.ts';
import { DIFFICULTIES, ENEMIES, E_BOTNET, E_CLONE, E_FIREWALL, E_MEDIC, E_POPUP, E_SPAM, E_TROLL, TOWERS } from '../src/content.ts';
import { cellFree, posAt } from '../src/levels.ts';
import { Sim } from '../src/sim.ts';
import { EV_BAN, EV_DIE } from '../src/sim-types.ts';

const mk = (over: Partial<ConstructorParameters<typeof Sim>[0]> = {}) => new Sim({ level: 0, diff: 1, endless: false, crew: 1, seed: 4, ...over });
const run = (s: Sim, secs: number) => { for (let i = 0; i < secs / STEP; i++) s.step(STEP); };
// A free cell next to the road at the start of level 0.
const NEAR: [number, number] = [4, 2];

function enemyAt(s: Sim, type: number, dist: number) {
  const e = s.addEnemy(type, type === E_POPUP ? s.level.routes.length : 0, dist, 1);
  return e;
}

test('placing costs money, refuses road cells, taken cells and an empty wallet', () => {
  const s = mk();
  const before = s.players[0].money;
  const r = s.place(0, 0, ...NEAR);
  assert.equal(r.ok, true);
  assert.equal(s.players[0].money, before - TOWERS[0].cost);
  assert.deepEqual(s.place(0, 0, ...NEAR), { ok: false, why: 'spot' });
  assert.deepEqual(s.place(0, 0, 3, 4), { ok: false, why: 'spot' });
  s.players[0].money = 10;
  assert.deepEqual(s.place(0, 0, 5, 2), { ok: false, why: 'cash' });
});

test('a player runs at most 22 towers', () => {
  const s = mk();
  s.players[0].money = 1e6;
  let placed = 0;
  for (let y = 0; y < 9 && placed < 40; y++) for (let x = 0; x < 14; x++) if (cellFree(s.level, x, y) && s.place(0, 7, x, y).ok) placed++;
  assert.equal(placed, 22);
});

test('selling pays back 70 percent of everything spent on the tower, and only its owner can', () => {
  const s = mk({ crew: 2 });
  s.players[0].money = 2000;
  const id = (s.place(0, 1, ...NEAR) as { id: number }).id;
  s.upgrade(0, id, 0);
  const t = s.tower(id)!;
  const spent = TOWERS[1].cost + TOWERS[1].up[0][0].cost;
  assert.equal(s.sellValue(t), Math.floor(spent * 0.7));
  assert.equal(s.sell(1, id).ok, false);
  const before = s.players[0].money;
  assert.equal(s.sell(0, id).ok, true);
  assert.equal(s.players[0].money, before + Math.floor(spent * 0.7));
  assert.equal(s.towers.length, 0);
});

test('upgrades are paid for, capped at tier 3 per path and 5 in all, and owner only', () => {
  const s = mk({ crew: 2 });
  s.players[0].money = 1e5;
  const id = (s.place(0, 0, ...NEAR) as { id: number }).id;
  assert.equal(s.upgrade(1, id, 0).ok, false);
  for (let i = 0; i < 3; i++) assert.equal(s.upgrade(0, id, 0).ok, true);
  assert.deepEqual(s.upgrade(0, id, 0), { ok: false, why: 'max' });
  assert.equal(s.upgrade(0, id, 1).ok, true);
  assert.equal(s.upgrade(0, id, 1).ok, true);
  assert.deepEqual(s.upgrade(0, id, 1), { ok: false, why: 'max' });
  const t = s.tower(id)!;
  assert.deepEqual([t.a, t.b], [3, 2]);
});

test('money can be sent to a teammate but not more than you hold, and never to yourself', () => {
  const s = mk({ crew: 2 });
  s.players[0].money = 100;
  s.players[1].money = 0;
  assert.equal(s.give(0, 1, 60), true);
  assert.deepEqual([s.players[0].money, s.players[1].money], [40, 60]);
  assert.equal(s.give(0, 1, 1000), true);
  assert.equal(s.players[0].money, 0);
  assert.equal(s.give(0, 0, 5), false);
  assert.equal(s.give(0, 1, 5), false);
});

test('the gamer hurts every enemy in range, flying or not, and ignores armor', () => {
  const s = mk();
  s.players[0].money = 1e4;
  s.place(0, 0, 1, 2);
  s.place(0, 0, 1, 7);
  const a = enemyAt(s, E_FIREWALL, 1.3);
  const b = enemyAt(s, E_POPUP, 2);
  const far = enemyAt(s, E_SPAM, 20);
  const hp = [a.hp, b.hp, far.hp];
  run(s, 1);
  assert.ok(a.hp < hp[0], 'ground enemy hurt');
  assert.ok(b.hp < hp[1], 'flier hurt');
  assert.equal(far.hp, hp[2]);
  assert.ok(hp[0] - a.hp > 4 * TOWERS[0].base.dmg! * 0.5 - 1, 'armor 4 did not eat the stink');
});

test('the fursuiter cannot hit a flier and its plush lingers about a second', () => {
  const s = mk();
  s.players[0].money = 1e4;
  s.place(0, 1, 1, 2);
  const flier = enemyAt(s, E_POPUP, 2);
  run(s, 3);
  assert.equal(flier.hp, flier.maxhp);
  const g = enemyAt(s, E_TROLL, 2);
  run(s, 0.9);
  assert.ok(s.lobs.length + s.zones.length > 0);
  assert.ok(g.hp < g.maxhp);
  const open = s.zones.length;
  run(s, 3);
  assert.ok(s.zones.length <= open);
});

test('the lingering patch slows what stands in it', () => {
  const s = mk();
  s.players[0].money = 1e4;
  s.place(0, 1, 1, 2);
  const g = enemyAt(s, E_TROLL, 2);
  let slowed = false;
  for (let i = 0; i < 120 && !slowed; i++) { s.step(STEP); slowed = g.slowT > 0; }
  assert.equal(slowed, true);
});

test('the gigachad shoves ground enemies back down the road and stuns', () => {
  const s = mk();
  s.players[0].money = 1e5;
  s.place(0, 2, 1, 2);
  const e = enemyAt(s, E_TROLL, 2.4);
  const s0 = e.s;
  s.step(STEP);
  for (let i = 0; i < 40 && e.s >= s0; i++) s.step(STEP);
  assert.ok(e.s < s0, 'pushed back');
  assert.ok(e.hp < e.maxhp);
});

test('the mod bans a weak enemy outright but never a boss', () => {
  const s = mk();
  s.players[0].money = 1e5;
  const id = (s.place(0, 5, 1, 2) as { id: number }).id;
  s.upgrade(0, id, 0);
  s.upgrade(0, id, 0);
  const weak = enemyAt(s, E_TROLL, 2);
  weak.maxhp = 5000;
  weak.hp = 1000;
  const boss = s.addEnemy(11, 0, 2.4, 1);
  boss.maxhp = 5000;
  boss.hp = 1000;
  let banned = false;
  for (let i = 0; i < 90; i++) { s.step(STEP); banned ||= s.events.some((e) => e[0] === EV_BAN); s.events.length = 0; }
  assert.equal(banned, true);
  assert.equal(s.enemies.includes(weak), false);
  assert.equal(s.enemies.includes(boss), true);
});

test('the hacker chains between enemies and pierces armor but hits a firewall much less', () => {
  const s = mk();
  s.players[0].money = 1e5;
  s.place(0, 4, 1, 2);
  const a = enemyAt(s, E_SPAM, 2);
  const b = enemyAt(s, E_SPAM, 2.8);
  run(s, 1.2);
  assert.ok(a.hp < a.maxhp && b.hp < b.maxhp, 'the arc jumped');
  const s2 = mk();
  s2.players[0].money = 1e5;
  s2.place(0, 4, 1, 2);
  const w = enemyAt(s2, E_FIREWALL, 2);
  const t = enemyAt(s2, E_TROLL, 2.2);
  t.hp = t.maxhp = w.maxhp = w.hp = 1000;
  run(s2, 1.2);
  assert.ok(w.maxhp - w.hp < (t.maxhp - t.hp) * 0.7, 'the firewall resists hacking');
});

test('the tinkerer lays mines on the road and a mine goes off under an enemy', () => {
  const s = mk();
  s.players[0].money = 1e5;
  s.place(0, 7, 4, 2);
  run(s, 5);
  assert.ok(s.mines.length >= 1 && s.mines.length <= 3);
  const m = s.mines[0];
  const r = s.level.routes[0];
  let best = 0;
  for (let d = 0; d < r.len; d += 0.05) if (Math.hypot(posAt(r, d).x - m.x, posAt(r, d).y - m.y) < Math.hypot(posAt(r, best).x - m.x, posAt(r, best).y - m.y)) best = d;
  const e = s.addEnemy(E_TROLL, 0, best, 1);
  e.hp = e.maxhp = 5000;
  const n = s.mines.length;
  s.step(STEP);
  assert.equal(s.mines.length, n - 1);
  assert.ok(e.hp < 5000);
});

test('dad stuns everything near him, fliers too', () => {
  const s = mk();
  s.players[0].money = 1e5;
  s.place(0, 6, 1, 2);
  const a = enemyAt(s, E_TROLL, 2);
  const f = enemyAt(s, E_POPUP, 1.5);
  s.step(STEP);
  for (let i = 0; i < 150 && a.stunT <= 0; i++) s.step(STEP);
  assert.ok(a.stunT > 0 || f.stunT > 0);
});

test('streamers pay after each wave and speed up the towers beside them', () => {
  const s = mk();
  s.players[0].money = 1e5;
  const g = s.place(0, 0, 4, 2) as { id: number };
  const base = s.tower(g.id)!.rateMul;
  s.place(0, 3, 4, 3);
  assert.ok(s.tower(g.id)!.rateMul > base);
  const before = s.players[0].money;
  s.startWave();
  s.list = [];
  s.step(STEP);
  assert.equal(s.phase, 'build');
  assert.ok(s.players[0].money - before >= TOWERS[3].base.income!);
});

test('a clone splits when killed, a botnet bursts into spambots, a medic heals', () => {
  const s = mk();
  const c = enemyAt(s, E_CLONE, 3);
  s.hurt(c, 1e5, 0, true);
  assert.equal(s.enemies.filter((e) => !e.dead && e.type === 7).length, 2);
  const b = enemyAt(s, E_BOTNET, 3);
  s.hurt(b, 1e5, 0, true);
  assert.equal(s.enemies.filter((e) => !e.dead && e.type === E_SPAM).length, 3);
  const s2 = mk();
  enemyAt(s2, E_MEDIC, 3);
  const t = enemyAt(s2, E_TROLL, 3.5);
  t.hp = t.maxhp * 0.5;
  run(s2, 2);
  assert.ok(t.hp > t.maxhp * 0.5);
});

test('armor cuts a hit but never below a fifth of it', () => {
  const s = mk();
  const f = enemyAt(s, E_FIREWALL, 3);
  const hp = f.hp;
  s.hurt(f, 100, 0, false);
  assert.equal(Math.round(hp - f.hp), 96);
  const hp2 = f.hp;
  s.hurt(f, 2, 0, false);
  assert.ok(Math.abs(hp2 - f.hp - 0.4) < 1e-6);
});

test('a leak costs lives and the boss costs more; no lives left loses the game', () => {
  const s = mk();
  const e = enemyAt(s, E_SPAM, 1);
  e.s = s.routeOf(e).len - 0.01;
  s.step(STEP);
  assert.equal(s.lives, DIFFICULTIES[1].lives - 1);
  const boss = s.addEnemy(11, 0, s.routeOf(e).len - 0.01, 1);
  s.step(STEP);
  assert.equal(s.lives, DIFFICULTIES[1].lives - 1 - ENEMIES[boss.type].leak);
  s.lives = 1;
  const x = enemyAt(s, E_SPAM, 1);
  x.s = s.routeOf(x).len - 0.01;
  s.step(STEP);
  assert.equal(s.phase, 'lost');
});

test('a kill pays the killer most of the bounty and shares the rest', () => {
  const s = mk({ crew: 3 });
  const e = enemyAt(s, E_TROLL, 3);
  const m = s.players.map((p) => p.money);
  s.hurt(e, 1e5, 1, true);
  const gain = ENEMIES[E_TROLL].bounty;
  assert.ok(Math.abs(s.players[1].money - m[1] - gain * 0.7) < 1e-6);
  assert.ok(Math.abs(s.players[0].money - m[0] - gain * 0.15) < 1e-6);
  assert.ok(s.events.some((ev) => ev[0] === EV_DIE));
});

test('a cleared wave pays everyone and opens a build break; wave 25 cleared wins unless endless', () => {
  const s = mk();
  s.startWave();
  s.list = [];
  const before = s.players[0].money;
  s.step(STEP);
  assert.equal(s.phase, 'build');
  assert.ok(s.players[0].money > before);
  const w = mk();
  w.wave = 24;
  w.startWave();
  w.list = [];
  w.step(STEP);
  assert.equal(w.phase, 'won');
  const e = mk({ endless: true });
  e.wave = 24;
  e.startWave();
  e.list = [];
  e.step(STEP);
  assert.equal(e.phase, 'build');
});

test('the build timer starts the next wave on its own; an early start works once', () => {
  const s = mk();
  run(s, 41);
  assert.equal(s.wave, 1);
  const t = mk();
  assert.equal(t.startWave(), true);
  assert.equal(t.startWave(), false);
});

test('a checkpoint rebuilds the match on a new sim', () => {
  const s = mk({ crew: 2 });
  s.players[0].money = 1e5;
  s.place(0, 1, ...NEAR);
  s.startWave();
  run(s, 4);
  const cp = s.checkpoint();
  const r = mk({ crew: 2 });
  r.restore(cp);
  assert.equal(r.towers.length, 1);
  assert.equal(r.enemies.length, s.enemies.length);
  assert.equal(r.wave, s.wave);
  assert.equal(r.spawned, s.spawned);
  assert.equal(Math.round(r.players[0].money), Math.round(s.players[0].money));
});

test('a stunned enemy cannot be stunned again until a second after it wakes, so stuns never chain', () => {
  const s = mk();
  const e = enemyAt(s, E_SPAM, 3);
  s.stunEnemy(e, 1);
  assert.ok(e.stunT > 0.9);
  run(s, 0.5);
  s.stunEnemy(e, 5);
  assert.ok(e.stunT < 0.6, 'a second stun while stunned is ignored');
  run(s, 0.8);
  assert.equal(e.stunT > 0, false);
  s.stunEnemy(e, 1);
  assert.equal(e.stunT > 0, false, 'still cooling down');
  run(s, 1.2);
  s.stunEnemy(e, 1);
  assert.ok(e.stunT > 0.9, 'stunnable again after the pause');
});

test('stink auras on one spot count for less each, so a pile of gamers does not scale', () => {
  const one = mk();
  one.players[0].money = 1e5;
  one.place(0, 0, 4, 2);
  const e1 = enemyAt(one, 11, 3);
  e1.hp = e1.maxhp = 1e6;
  run(one, 3);
  const dealt1 = e1.maxhp - e1.hp;
  const four = mk();
  four.players[0].money = 1e5;
  for (const c of [[4, 2], [5, 2], [3, 2], [4, 1]] as Array<[number, number]>) four.place(0, 0, c[0], c[1]);
  const e4 = enemyAt(four, 11, 3);
  e4.hp = e4.maxhp = 1e6;
  run(four, 3);
  const dealt4 = e4.maxhp - e4.hp;
  assert.ok(dealt4 > dealt1 * 1.4 && dealt4 < dealt1 * 3, `four gamers dealt ${dealt4 / dealt1} times one`);
});

test('the support towers each beat something: gigachad bosses, hacker fliers, mod trolls', () => {
  for (const [kind, enemy, plain] of [[2, 11, 0], [4, 3, 0], [5, 2, 0]] as Array<[number, number, number]>) {
    const s = mk();
    const e = enemyAt(s, enemy, 3);
    e.hp = e.maxhp = 1e6;
    s.hurt(e, 100, 0, true, kind);
    const strong = e.maxhp - e.hp;
    e.hp = e.maxhp;
    s.hurt(e, 100, 0, true, plain === kind ? 1 : 6);
    assert.ok(strong > (e.maxhp - e.hp) * 1.5, `tower ${kind} vs enemy ${enemy}`);
  }
});

test('the build countdown runs in real time however fast the game is going', () => {
  const s = mk();
  s.timeScale = 3;
  const before = s.buildT;
  run(s, 3);
  assert.ok(Math.abs(before - s.buildT - 1) < 0.1);
});

test('endless stops growing the crowd and grows toughness and speed instead', async () => {
  const { waveInfo, hpScale, lateSpeed } = await import('../src/waves.ts');
  const lv = mk().level;
  assert.equal(waveInfo(lv, 60, 4, 1).total, waveInfo(lv, 30, 4, 1).total);
  assert.ok(hpScale(60, 1, 4) > hpScale(30, 1, 4) * 3);
  assert.ok(lateSpeed(60) > lateSpeed(26) && lateSpeed(200) <= 1.5);
});

test('each extra copy of one tower costs 5% more', () => {
  const s = mk();
  s.players[0].money = 1e5;
  const base = TOWERS[0].cost;
  assert.equal(s.priceFor(0, 0), base);
  s.place(0, 0, 4, 2);
  assert.equal(s.priceFor(0, 0), Math.round(base * 1.05));
  assert.equal(s.priceFor(0, 1), TOWERS[1].cost);
});

test('an enemy shoved back by a shockwave cannot be shoved again straight away', () => {
  const s = mk();
  s.players[0].money = 1e5;
  s.place(0, 2, 4, 2);
  s.place(0, 2, 5, 2);
  const e = enemyAt(s, 0, 3);
  e.hp = e.maxhp = 1e6;
  e.s = 6;
  run(s, 0.5);
  assert.ok(e.s > 5, `two gigachads moved it back by ${6 - e.s} in one go`);
});
