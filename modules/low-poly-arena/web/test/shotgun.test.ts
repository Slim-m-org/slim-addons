import test from 'node:test';
import assert from 'node:assert/strict';
import { damageAt, pelletDirs, WEAPONS } from '../src/combat.ts';
import { rayEntity, UPRIGHT } from '../src/hitbox.ts';

const SCATTER = 1;
const w = WEAPONS[SCATTER];
const SEEDS = 400;

// Shots needed to kill a standing target from `dist`, aimed at the chest, one count per seed.
function shotsToKill(dist: number, seed: number): number {
  const eye = 1.6;
  const pitch = Math.atan2(1.2 - eye, dist);
  let dmg = 0;
  for (const d of pelletDirs(0, pitch, seed * 7919, w)) {
    const hit = rayEntity(0, eye, 0, d[0], d[1], d[2], { ...UPRIGHT, x: 0, y: 0, z: -dist, yaw: 0, pitch: 0, speed: 0, phase: 0 });
    if (hit) dmg += damageAt(w, hit.t) * (hit.head ? w.headMul : 1);
  }
  return dmg <= 0 ? Infinity : Math.ceil(100 / dmg);
}

const share = (dist: number, atMost: number): number => {
  let n = 0;
  for (let s = 1; s <= SEEDS; s++) if (shotsToKill(dist, s) <= atMost) n++;
  return n / SEEDS;
};

test('a body-centred blast kills with one shot at 3, 6 and 7 m, every time', () => {
  for (const d of [3, 6, 7]) assert.equal(share(d, 1), 1, `${d} m`);
});

test('it takes two shots by 14 m, and almost always lands them', () => {
  assert.equal(share(14, 1), 0, 'no single blast kills at 14 m');
  assert.ok(share(14, 2) >= 0.9, `two shots at 14 m: ${share(14, 2)}`);
});

test('past 25 m it is useless, and at 10 m it is still a hard hitter', () => {
  assert.equal(share(25, 3), 0, 'three shots at 25 m do not kill');
  assert.ok(share(10, 2) === 1, 'two shots always kill at 10 m');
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
