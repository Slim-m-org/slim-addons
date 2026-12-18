import test from 'node:test';
import assert from 'node:assert/strict';
import { hiddenByThicket } from '../src/concealment.ts';
import { lineOfSight } from '../src/combat.ts';
import { SIM_DT, STAND_H } from '../src/consts.ts';
import { BASTION, HOLLOWS, STAND, TRENCH } from '../src/forestcover.ts';
import { worldOf } from '../src/maps.ts';
import { newBody, overlapping, stepBody } from '../src/physics.ts';

const forest = worldOf(1);
const ground = (x: number, z: number): number => forest.terrain!.height(x, z);

// Walks a body through each point, crouched or not, and reports whether it got to the last one on its feet.
function walk(via: Array<[number, number]>, crouch: boolean): { ok: boolean; y: number } {
  const b = newBody(via[0][0], ground(via[0][0], via[0][1]), via[0][1]);
  let k = 1;
  for (let i = 0; i < 60 * 40 && k < via.length; i++) {
    const [tx, tz] = via[k];
    if (Math.hypot(b.x - tx, b.z - tz) < 0.4) {
      k++;
      continue;
    }
    stepBody(forest, b, { fwd: 1, side: 0, yaw: Math.atan2(b.x - tx, b.z - tz), jump: false, sprint: false, crouch }, SIM_DT);
  }
  return { ok: k >= via.length && !overlapping(forest, b.x, b.y + 0.02, b.z, b.crouch ? 1.2 : STAND_H), y: b.y };
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-3;

test('everything added is mirrored through the centre, so neither seat has the better ground', () => {
  const boxes = forest.boxes.filter((b) => !b.hidden && b.color !== 0);
  for (const b of boxes) {
    const twin = boxes.find((o) => near(o.x0, -b.x1) && near(o.x1, -b.x0) && near(o.z0, -b.z1) && near(o.z1, -b.z0) && near(o.y0, b.y0) && near(o.y1, b.y1));
    assert.ok(twin, `box at ${b.x0},${b.z0} has no twin`);
  }
  const ts = forest.forest!.thickets;
  assert.ok(ts.length >= 20 && ts.length % 2 === 0);
  for (const t of ts) assert.ok(ts.some((o) => near(o.x, -t.x) && near(o.z, -t.z) && near(o.y, t.y)), `thicket at ${t.x},${t.z} has no twin`);
});

test('each hollow is a crawl: a crouched body goes through both ways, a standing one does not', () => {
  for (const s of [1, -1]) {
    for (const h of HOLLOWS) {
      const [cx, cz] = [h.x * s, h.z * s];
      const [ux, uz] = h.alongX ? [1, 0] : [0, 1];
      const via: Array<[number, number]> = [[cx - ux * 4.6, cz - uz * 4.6], [cx, cz], [cx + ux * 4.6, cz + uz * 4.6]];
      assert.ok(walk(via, true).ok, `the hollow at ${cx},${cz} cannot be crawled`);
      assert.ok(walk([...via].reverse(), true).ok, `the hollow at ${cx},${cz} cannot be crawled back`);
      assert.equal(walk(via, false).ok, false, `the hollow at ${cx},${cz} fits a standing body`);
    }
  }
});

test('the trench is deep enough to hide a crouched body, and can be walked end to end', () => {
  for (const s of [1, -1]) {
    const mid: [number, number] = [((TRENCH.ax + TRENCH.bx) / 2) * s, ((TRENCH.az + TRENCH.bz) / 2) * s];
    const lip = ground(mid[0] + 6 * s, mid[1] + 6 * s * 0.55);
    assert.ok(lip - ground(mid[0], mid[1]) > 1.4, 'the trench is too shallow');
    assert.ok(walk([[TRENCH.ax * s, TRENCH.az * s], mid, [TRENCH.bx * s, TRENCH.bz * s]], false).ok);
  }
});

test('the stand and the bastion are reached up their ramps, and the bastion has three ways in', () => {
  for (const s of [1, -1]) {
    const g = ground(STAND.x * s, STAND.z * s);
    const up = walk([[STAND.x * s, (STAND.z + 8.3 * 1) * s], [STAND.x * s, (STAND.z + 2.4) * s], [STAND.x * s, STAND.z * s]], false);
    assert.ok(up.y > g + 2.5, `the stand cannot be climbed, ended at ${up.y - g}`);
    const bg = ground(BASTION.x * s, BASTION.z * s);
    const roof = walk([[BASTION.x * s, (BASTION.z + 9) * s], [BASTION.x * s, (BASTION.z + 3) * s], [BASTION.x * s, BASTION.z * s]], false);
    assert.ok(roof.y > bg + 2.2, `the bastion roof cannot be reached, ended at ${roof.y - bg}`);
    const x = BASTION.x;
    const z = BASTION.z;
    const door = (a: Array<[number, number]>, crouch: boolean): boolean => walk(a.map(([px, pz]) => [(x + px) * s, (z + pz) * s] as [number, number]), crouch).ok;
    assert.ok(door([[0, -5], [0, 0]], false), 'the south door does not open');
    assert.ok(door([[5.5, 0], [0, 0]], false), 'the east door does not open');
    assert.ok(door([[-5, 0], [-1, 0]], true), 'the west crawl does not open');
    assert.equal(door([[-5, 0], [-1, 0]], false), false, 'the west crawl fits a standing body');
  }
});

test('thickets hide a body from the eye but not from a bullet, and are walked through', () => {
  const t = forest.forest!.thickets[0];
  const [fx, fz] = [t.x + 30, t.z];
  assert.ok(hiddenByThicket(forest, fx, ground(fx, fz) + 1.6, fz, t.x, t.y + 1.2, t.z), 'a bot at 30 m sees into the thicket');
  assert.equal(hiddenByThicket(forest, t.x + 3, t.y + 1.6, t.z, t.x, t.y + 1.2, t.z), false, 'a bot beside it is not fooled');
  assert.equal(hiddenByThicket(forest, fx, ground(fx, fz) + 1.6, fz, t.x - 30, t.y + 1.2, t.z + 30), false, 'foliage hides something that is not behind it');
  assert.equal(hiddenByThicket(forest, fx, t.y + 8, fz, t.x, t.y + 1.9, t.z), false, 'a head above the foliage is seen');
  assert.equal(walk([[t.x - 4, t.z], [t.x, t.z], [t.x + 4, t.z]], false).ok, true);
  const shot = lineOfSight(forest, fx, ground(fx, fz) + 1.6, fz, t.x, t.y + 1.2, t.z);
  assert.equal(shot, true, 'a thicket stops bullets');
});

test('every thicket is drawn as bushes that do not depend on grass or quality', () => {
  const bushes = forest.forest!.bushes;
  for (const t of forest.forest!.thickets) assert.ok(bushes.filter((b) => Math.hypot(b.x - t.x, b.z - t.z) < 1.2 && b.s >= 1.4).length >= 3, `thicket at ${t.x},${t.z} is not drawn`);
});
