import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLS, ROWS, WAVES } from '../src/consts.ts';
import { DIFFICULTIES, ENEMIES, MAX_TIER, TOWERS, canUpgrade, spentOn, statsOf } from '../src/content.ts';
import { LEVELS, cellFree, laneOf, posAt, routeFor, slowAt } from '../src/levels.ts';
import { spawnList, waveGroups, waveInfo } from '../src/waves.ts';

test('every tower has two paths of three tiers and the upgrades cost more than the last step down', () => {
  for (const t of TOWERS) {
    assert.equal(t.up[0].length, MAX_TIER, t.key);
    assert.equal(t.up[1].length, MAX_TIER, t.key);
    for (const path of t.up) for (let i = 1; i < path.length; i++) assert.ok(path[i].cost > path[i - 1].cost, `${t.key} tier ${i}`);
  }
  assert.ok(TOWERS.length >= 8);
  assert.equal(TOWERS.filter((t) => /fursuit|furry/i.test(t.key)).length, 1);
});

test('a tower may go three tiers deep on one path but only five in all', () => {
  assert.equal(canUpgrade(0, 0, 0), true);
  assert.equal(canUpgrade(3, 2, 0), false);
  assert.equal(canUpgrade(3, 1, 1), true);
  assert.equal(canUpgrade(2, 3, 1), false);
  assert.equal(canUpgrade(3, 1, 0), false);
  assert.equal(canUpgrade(1, 3, 1), false, 'a fourth tier on a path is never allowed');
});

test('each upgrade changes at least one stat, so every step is a real choice', () => {
  for (const t of TOWERS) {
    for (let p = 0; p < 2; p++) {
      for (let i = 0; i < MAX_TIER; i++) {
        const before = p === 0 ? statsOf(t.id, i, 0) : statsOf(t.id, 0, i);
        const after = p === 0 ? statsOf(t.id, i + 1, 0) : statsOf(t.id, 0, i + 1);
        assert.notDeepEqual(before, after, `${t.key} path ${p} tier ${i + 1}`);
      }
    }
  }
});

test('spentOn adds the tower and its upgrades', () => {
  const t = TOWERS[0];
  assert.equal(spentOn(0, 2, 1), t.cost + t.up[0][0].cost + t.up[0][1].cost + t.up[1][0].cost);
});

test('the enemy roster has fliers, armor, fast, healers, splitters and bosses', () => {
  assert.ok(ENEMIES.length >= 10);
  assert.ok(ENEMIES.some((e) => e.air && !e.boss));
  assert.ok(ENEMIES.some((e) => e.armor >= 4));
  assert.ok(ENEMIES.some((e) => e.speed >= 2.5));
  assert.ok(ENEMIES.some((e) => e.key === 'medic'));
  assert.ok(ENEMIES.some((e) => e.key === 'clone') && ENEMIES.some((e) => e.key === 'botnet'));
  assert.ok(ENEMIES.filter((e) => e.boss).length >= 3);
});

test('three difficulties get harder in lives and enemy health', () => {
  assert.equal(DIFFICULTIES.length, 3);
  assert.ok(DIFFICULTIES[0].lives > DIFFICULTIES[1].lives && DIFFICULTIES[1].lives > DIFFICULTIES[2].lives);
  assert.ok(DIFFICULTIES[0].hp < DIFFICULTIES[1].hp && DIFFICULTIES[1].hp < DIFFICULTIES[2].hp);
});

test('both levels have a road that is not buildable and open ground around it', () => {
  assert.equal(LEVELS.length, 2);
  for (const lv of LEVELS) {
    assert.equal(lv.grid.length, ROWS);
    for (const row of lv.grid) assert.equal(row.length, COLS);
    for (const r of lv.routes) {
      let n = 0;
      for (let d = 0; d < r.len; d += 0.5) {
        const p = posAt(r, d);
        const cx = Math.floor(p.x);
        const cy = Math.floor(p.y);
        if (cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS) { assert.equal(cellFree(lv, cx, cy), false, `${lv.key} ${cx},${cy}`); n++; }
      }
      assert.ok(n > 20);
    }
    let free = 0;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (cellFree(lv, x, y)) free++;
    assert.ok(free > 50, `${lv.key} has ${free} spots`);
  }
});

test('the second level forks and its junction changes every wave; the first never forks', () => {
  assert.equal(LEVELS[0].routes.length, 1);
  assert.equal(LEVELS[1].routes.length, 2);
  assert.deepEqual([1, 2, 3, 4].map((w) => laneOf(LEVELS[1], w)), ['A', 'B', 'split', 'A']);
  assert.equal(routeFor(LEVELS[1], 1, 5), 0);
  assert.equal(routeFor(LEVELS[1], 2, 5), 1);
  assert.deepEqual([0, 1, 2, 3].map((n) => routeFor(LEVELS[1], 3, n)), [0, 1, 0, 1]);
  assert.equal(routeFor(LEVELS[0], 7, 3), 0);
});

test('the wet patch on the first level slows the road and nothing else does', () => {
  assert.ok(slowAt(LEVELS[0], 10.5, 2.5) < 1);
  assert.equal(slowAt(LEVELS[0], 5.5, 1.5), 1);
  assert.equal(slowAt(LEVELS[1], 10.5, 2.5), 1);
});

test('25 waves, bosses on 10, 20 and 25, and endless waves keep coming with bosses on fives', () => {
  const boss = (w: number) => waveInfo(LEVELS[0], w, 1, 1).boss;
  for (let w = 1; w <= WAVES; w++) assert.equal(boss(w), w === 10 || w === 20 || w === 25, `wave ${w}`);
  assert.equal(boss(30), true);
  assert.equal(boss(31), false);
  assert.ok(waveInfo(LEVELS[0], 40, 1, 1).total > waveInfo(LEVELS[0], 25, 1, 1).total);
});

test('every enemy kind shows up somewhere in the 25 waves', () => {
  const seen = new Set<number>();
  for (let w = 1; w <= WAVES; w++) waveInfo(LEVELS[0], w, 1, 1).counts.forEach((n, i) => { if (n > 0) seen.add(i); });
  for (const e of ENEMIES) if (e.key !== 'mini') assert.ok(seen.has(e.id), e.key);
});

test('waves grow, and more players bring more enemies', () => {
  assert.ok(waveInfo(LEVELS[0], 12, 1, 1).total > waveInfo(LEVELS[0], 3, 1, 1).total);
  assert.ok(waveInfo(LEVELS[0], 8, 4, 1).total > waveInfo(LEVELS[0], 8, 1, 1).total);
});

test('the spawn list is sorted in time and matches the groups', () => {
  const g = waveGroups(14, 2);
  const list = spawnList(g);
  assert.equal(list.length, g.reduce((a, x) => a + x.count, 0));
  for (let i = 1; i < list.length; i++) assert.ok(list[i].t >= list[i - 1].t);
});

test('fliers and bosses stay out of the first five waves', () => {
  for (let w = 1; w <= 5; w++) {
    const i = waveInfo(LEVELS[0], w, 1, 1);
    assert.equal(i.air, false);
    assert.equal(i.boss, false);
  }
});
