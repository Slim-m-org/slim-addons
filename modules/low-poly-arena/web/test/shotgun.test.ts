import test from 'node:test';
import assert from 'node:assert/strict';
import { damageAt, loadedBy, pelletDirs, reloadSeconds, WEAPONS } from '../src/combat.ts';
import { rayEntity, UPRIGHT } from '../src/hitbox.ts';
import { KIT, sim } from './balance.ts';

const SCATTER = 1;
const w = WEAPONS[SCATTER];
const SEEDS = 400;

// Shots needed to kill a standing target from `dist`, aimed at the chest and `off` metres to the side, one count per seed.
function shotsToKill(dist: number, seed: number, off = 0): number {
  const eye = 1.6;
  const pitch = Math.atan2(1.2 - eye, dist);
  const yaw = Math.atan2(-off, dist);
  let dmg = 0;
  for (const d of pelletDirs(0, pitch, seed * 7919, w)) {
    const hit = rayEntity(0, eye, 0, d[0], d[1], d[2], { ...UPRIGHT, x: off, y: 0, z: -dist, yaw: 0, pitch: 0, speed: 0, phase: 0 });
    void yaw;
    if (hit) dmg += damageAt(w, hit.t) * (hit.head ? w.headMul : 1);
  }
  return dmg <= 0 ? Infinity : Math.ceil(100 / dmg);
}

const share = (dist: number, atMost: number, off = 0): number => {
  let n = 0;
  for (let s = 1; s <= SEEDS; s++) if (shotsToKill(dist, s, off) <= atMost) n++;
  return n / SEEDS;
};

test('one blast kills at 2 and 4 m every time, and at 6 m nearly every time', () => {
  for (const d of [2, 4]) assert.equal(share(d, 1), 1, `${d} m`);
  assert.ok(share(6, 1) >= 0.95, `${share(6, 1)}`);
});

test('a blast on a target 0.15 m off the crosshair, as a strafing bot is, still kills at 5 m nearly every time', () => {
  assert.ok(share(5, 1, 0.15) >= 0.9, `${share(5, 1, 0.15)}`);
});

test('inside 8 m it needs at most two shots, and by 12 m it takes three or more', () => {
  assert.equal(share(8, 2), 1, 'two shots at 8 m');
  assert.equal(share(12, 2), 0, 'two shots never kill at 12 m');
  assert.ok(share(12, 3) < 0.2 && share(12, 6) >= 0.9, 'it takes about five at 12 m');
});

test('past 16 m it is hopeless: five shots do not kill', () => {
  assert.equal(share(18, 5), 0);
  assert.ok(damageAt(w, 30) < w.damage * 0.1);
});

test('the falloff only ever weakens a pellet', () => {
  let last = Infinity;
  for (let d = 0; d <= 40; d += 0.5) {
    const v = damageAt(w, d);
    assert.ok(v <= last + 1e-9, `${d} m`);
    last = v;
  }
});

test('it kills faster than every other chosen gun inside 8 m and slower than all of them at 16 m', () => {
  const others = KIT.filter((k) => k !== SCATTER && !WEAPONS[k].melee);
  for (const d of [3, 6, 8]) {
    const mine = sim(SCATTER, d, true, false, 600);
    for (const k of others) assert.ok(mine < sim(k, d, true, false, 600), `${WEAPONS[k].name} at ${d} m`);
  }
  const far = sim(SCATTER, 16, true, false, 600);
  for (const k of others) assert.ok(far > sim(k, 16, true, false, 600), `${WEAPONS[k].name} at 16 m`);
});

test('the pattern is dependable: the same seed gives the same pellets, and the centre pellet is on the crosshair', () => {
  const a = pelletDirs(1, 0.2, 55, w);
  assert.deepEqual(a, pelletDirs(1, 0.2, 55, w));
  assert.equal(a.length, w.pellets);
  const centre = pelletDirs(1, 0.2, 99, w)[0];
  assert.ok(Math.abs(centre[1] - Math.sin(0.2)) < 1e-9);
});

test('every pellet stays inside the spread cone', () => {
  const lim = (w.spreadDeg * 1.1 * Math.PI) / 180;
  for (let s = 1; s < 50; s++) for (const d of pelletDirs(0, 0, s, w)) assert.ok(Math.hypot(Math.atan2(-d[0], -d[2]), Math.asin(d[1])) <= lim + 1e-9);
});

test('shells go in one at a time: a part-empty tube fills sooner, and a shot can cut the reload short', () => {
  assert.ok(reloadSeconds(w, w.mag - 1) < reloadSeconds(w, 0) / 2);
  assert.equal(reloadSeconds(w, 0), w.reload);
  assert.equal(loadedBy(w, 0, 0.2), 0);
  assert.ok(loadedBy(w, 0, 1.2) >= 2 && loadedBy(w, 0, 1.2) < w.mag);
  assert.equal(loadedBy(w, w.mag - 1, 10), 1);
  assert.equal(loadedBy(WEAPONS[0], 0, 5), 0, 'a magazine gun loads nothing until the reload ends');
});
