import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBasicMaterial, MeshStandardMaterial, type Mesh } from 'three';
import { BLADE, MELEE, SENTRY_GUN, STAB, WEAPONS } from '../src/combat.ts';
import { GUN_MAKERS } from '../src/render/guns2.ts';
import { SOUNDS } from '../src/sound/bank.ts';
import { parseShot } from '../src/wire.ts';

test('every held weapon has its own model, sound, recoil and spread', () => {
  const held = WEAPONS.slice(0, SENTRY_GUN);
  assert.equal(GUN_MAKERS.length, held.length);
  const mat = new MeshStandardMaterial();
  for (const [i, make] of GUN_MAKERS.entries()) {
    const gun = make({ dull: mat, metal: mat, glow: new MeshBasicMaterial() });
    let tris = 0;
    gun.group.traverse((o) => (tris += (o as Mesh).geometry?.getAttribute('position').count ?? 0));
    assert.ok(tris > 200, `${held[i].name} is modelled (${tris} vertices)`);
    assert.ok(gun.muzzle < 0 && gun.rightHand[2] > gun.leftHand[2] - 0.5, `${held[i].name} has a muzzle in front`);
    assert.ok(SOUNDS.includes(`shot${i}`), `${held[i].name} has a shot sound`);
  }
  assert.ok(SOUNDS.includes(`shot${SENTRY_GUN}`));
  assert.equal(new Set(held.map((w) => w.name)).size, held.length);
  const recoil = held.slice(3, 7).map((w) => `${w.kick}/${w.climb}/${w.sway}/${w.spreadDeg}`);
  assert.equal(new Set(recoil).size, recoil.length, 'no two new guns kick alike');
});

test('only the blade is melee and it reaches a few metres at most', () => {
  assert.deepEqual(WEAPONS.map((w, i) => (w.melee ? i : -1)).filter((i) => i >= 0), [BLADE, MELEE, STAB]);
  assert.ok(WEAPONS[BLADE].range < 3);
  assert.ok(WEAPONS.slice(3, 7).every((w) => w.range > 40));
});

test('a shot claim names any held weapon and nothing past the table', () => {
  for (let w = 0; w < WEAPONS.length; w++) assert.equal(parseShot([1, w, 0, 0, 0, 0, 0, 0, 0]).w, w);
  assert.throws(() => parseShot([1, WEAPONS.length, 0, 0, 0, 0, 0, 0, 0]));
});
