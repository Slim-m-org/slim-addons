import test from 'node:test';
import assert from 'node:assert/strict';
import { lineOfSight } from '../src/combat.ts';
import { SIM_DT, STAND_H } from '../src/consts.ts';
import { navOf, worldOf } from '../src/maps.ts';
import { newBody, overlapping, stepBody } from '../src/physics.ts';
import { L1, SLAB } from '../src/yard.ts';
import { YARD_ROUTES } from '../src/yardsneak.ts';

const yard = worldOf(2);
const nav = navOf(2);

function walk(via: Array<[number, number]>, crouch: boolean): boolean {
  const b = newBody(via[0][0], SLAB, via[0][1]);
  let k = 1;
  for (let i = 0; i < 60 * 30 && k < via.length; i++) {
    const [tx, tz] = via[k];
    if (Math.hypot(b.x - tx, b.z - tz) < 0.3) {
      k++;
      continue;
    }
    stepBody(yard, b, { fwd: 1, side: 0, yaw: Math.atan2(b.x - tx, b.z - tz), jump: false, sprint: false, crouch }, SIM_DT);
  }
  return k >= via.length && b.onGround && Math.abs(b.y - SLAB) < 0.05 && !overlapping(yard, b.x, b.y + 0.02, b.z, b.crouch ? 1.2 : STAND_H);
}

test('every way into the culvert and the sump house can be walked end to end', () => {
  for (const r of YARD_ROUTES) assert.ok(walk(r.via, r.crouch), `${r.spot} by the ${r.way} cannot be walked`);
});

test('a crawl fits a crouched body in both directions and never a standing one', () => {
  for (const r of YARD_ROUTES.filter((x) => x.crouch)) {
    assert.equal(walk(r.via, false), false, `${r.spot} by the ${r.way} fits a standing body`);
    assert.ok(walk([...r.via].reverse(), true), `${r.spot} by the ${r.way} cannot be left`);
  }
});

test('each hiding spot has two ways in and a grenade can roll in', () => {
  for (const spot of new Set(YARD_ROUTES.map((r) => r.spot))) {
    const ways = YARD_ROUTES.filter((r) => r.spot === spot);
    assert.ok(ways.length >= 2, `${spot} has one way in`);
    const lob = ways.some((r) => {
      const [x, z] = r.via[0];
      const [ix, iz] = r.via[r.via.length - 1];
      return lineOfSight(yard, x, SLAB + 0.4, z, ix, SLAB + 0.4, iz) || lineOfSight(yard, r.via[1][0], SLAB + 0.4, r.via[1][1], ix, SLAB + 0.4, iz);
    });
    assert.ok(lob, `${spot} cannot be reached by a grenade`);
  }
});

test('the sump house roof is climbed from the crates, and the east ledge carries a body along the wall', () => {
  const b = newBody(-19.5, SLAB, -16.3);
  const steps: Array<[number, number]> = [[-21.2, -17.1], [-22.4, -17.1], [-22.4, -19]];
  let k = 0;
  let still = 0;
  for (let i = 0; i < 60 * 30 && k < steps.length; i++) {
    if (Math.hypot(b.x - steps[k][0], b.z - steps[k][1]) < 0.3 && b.onGround && (k < steps.length - 1 || b.y >= SLAB + 2.7)) k++;
    if (k >= steps.length) break;
    const [px, pz] = [b.x, b.z];
    stepBody(yard, b, { fwd: 1, side: 0, yaw: Math.atan2(b.x - steps[k][0], b.z - steps[k][1]), jump: b.onGround && still > 6, sprint: false, crouch: false }, SIM_DT);
    still = b.onGround && Math.hypot(b.x - px, b.z - pz) < 0.004 ? still + 1 : 0;
  }
  assert.ok(b.y >= SLAB + 2.7, `the sump house roof is out of reach, ended at ${b.y.toFixed(2)}`);
  const ledge = newBody(22.9, L1, -15.3);
  for (let i = 0; i < 60 * 10; i++) stepBody(yard, ledge, { fwd: 1, side: 0, yaw: Math.PI, jump: false, sprint: false, crouch: false }, SIM_DT);
  assert.ok(ledge.z > -4 && Math.abs(ledge.y - L1) < 0.05, `the east ledge ended at z ${ledge.z.toFixed(1)} y ${ledge.y.toFixed(2)}`);
});

test('bots path into the sump house and the culvert, and crouch nodes are linked', () => {
  const linked = nav.filter((n) => n.links.length > 0);
  assert.ok(linked.some((n) => n.x > -23 && n.x < -14.5 && n.z < -18.5 && n.y < SLAB + 0.3), 'no nav node inside the sump house');
  assert.ok(linked.some((n) => n.low && n.x > -16.5 && n.x < -9.5 && Math.abs(n.z) < 0.8), 'no crouch node in the culvert');
});

test('no hiding spot sees more than a tenth of the yard', () => {
  const nodes = nav.filter((n) => n.links.length > 0);
  const seen = (x: number, z: number, eye: number): number => nodes.filter((n) => lineOfSight(yard, x, SLAB + eye, z, n.x, n.y + 1.2, n.z)).length / nodes.length;
  for (const [name, x, z] of [['culvert', -13, 0], ['sump house', -19.5, -20.5]] as const) {
    for (const eye of [0.9, 1.62]) assert.ok(seen(x, z, eye) < 0.1, `${name} sees too much at eye ${eye}`);
  }
});
