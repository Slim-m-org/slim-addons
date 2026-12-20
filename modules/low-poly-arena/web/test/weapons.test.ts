import test from 'node:test';
import { AIM_Z, HEAVY, HIP } from '../src/render/viewmodel.ts';
import { SHOT_GAIN } from '../src/sound/mix.ts';
import assert from 'node:assert/strict';
import { MeshBasicMaterial, MeshStandardMaterial, type Mesh } from 'three';
import { ANVIL, BLADE, cadence, HUSH, MELEE, SENTRY_GUN, shotGap, SPINDLE, STAB, TRIAD, WEAPONS } from '../src/combat.ts';
import { GUN_MAKERS } from '../src/render/guns2.ts';
import { SOUNDS } from '../src/sound/bank.ts';
import { parseShot } from '../src/wire.ts';

const NOT_HELD = [SENTRY_GUN, MELEE, STAB];
const HELD = WEAPONS.map((_, i) => i).filter((i) => !NOT_HELD.includes(i));

test('every held weapon has its own model, sound, recoil and spread', () => {
  assert.equal(GUN_MAKERS.length, WEAPONS.length);
  const mat = new MeshStandardMaterial();
  for (const i of HELD) {
    const name = WEAPONS[i].name;
    const gun = GUN_MAKERS[i]({ dull: mat, metal: mat, glow: new MeshBasicMaterial(), body: mat, accent: mat });
    let tris = 0;
    gun.group.traverse((o) => (tris += (o as Mesh).geometry?.getAttribute('position').count ?? 0));
    assert.ok(tris > 200, `${name} is modelled (${tris} vertices)`);
    assert.ok(gun.muzzle < 0 && gun.rightHand[2] > gun.leftHand[2] - 0.5, `${name} has a muzzle in front`);
    assert.ok(SOUNDS.includes(`shot${i}`) || i === STAB, `${name} has a shot sound`);
  }
  assert.ok(SOUNDS.includes(`shot${SENTRY_GUN}`));
  assert.equal(new Set(WEAPONS.map((w) => w.name)).size, WEAPONS.length);
  const guns = HELD.filter((i) => !WEAPONS[i].melee);
  const recoil = guns.map((i) => `${WEAPONS[i].kick}/${WEAPONS[i].climb}/${WEAPONS[i].sway}/${WEAPONS[i].spreadDeg}`);
  assert.equal(new Set(recoil).size, recoil.length, 'no two guns kick alike');
});

test('every gun has parts named body and accent, so a camo can recolour them apart from the steel', () => {
  const mats = { dull: new MeshStandardMaterial(), metal: new MeshStandardMaterial(), glow: new MeshBasicMaterial(), body: new MeshStandardMaterial(), accent: new MeshStandardMaterial() };
  for (const i of HELD) {
    const names = new Set<string>();
    GUN_MAKERS[i](mats).group.traverse((o) => names.add(o.name));
    assert.ok(names.has('body') && names.has('accent'), `${WEAPONS[i].name} has ${[...names].join(', ')}`);
  }
});

test('the four newer guns play differently from each other and from the older ones', () => {
  const [triad, anvil, hush, spindle] = [TRIAD, ANVIL, HUSH, SPINDLE].map((i) => WEAPONS[i]);
  assert.ok(triad.burst === 3 && triad.burstGap !== undefined && !triad.auto);
  assert.ok(anvil.kick > 4 && anvil.mag <= 6 && anvil.damage * 2 >= 100, 'two body hits from the anvil kill');
  assert.ok(hush.quiet === true && hush.mag === 1 && hush.damage * hush.headMul >= 100, 'one head shot from the crossbow kills');
  assert.ok(spindle.spool !== undefined && spindle.spool.slow > spindle.interval * 3 && spindle.auto);
  assert.ok(cadence(triad) < triad.interval, 'a burst fires faster on average than its pause');
});

test('a burst, a spool and a plain gun wait differently between shots', () => {
  const triad = WEAPONS[TRIAD];
  const spindle = WEAPONS[SPINDLE];
  assert.equal(shotGap(triad, 0, 2), triad.burstGap);
  assert.equal(shotGap(triad, 2, 0), triad.interval);
  assert.ok(Math.abs(shotGap(spindle, 0, 0) - spindle.spool!.slow) < 1e-9);
  assert.equal(shotGap(spindle, 99, 0), spindle.interval);
  assert.ok(shotGap(spindle, 8, 0) < shotGap(spindle, 2, 0));
  assert.equal(shotGap(WEAPONS[0], 5, 0), WEAPONS[0].interval);
});

test('only the blade is melee and it reaches a few metres at most', () => {
  assert.deepEqual(WEAPONS.map((w, i) => (w.melee ? i : -1)).filter((i) => i >= 0), [BLADE, MELEE, STAB]);
  assert.ok(WEAPONS[BLADE].range < 3);
  assert.ok(WEAPONS.slice(3, 7).every((w) => w.range > 40));
  assert.ok(WEAPONS.slice(11).every((w) => !w.melee && (w.range > 60 || w.fall !== undefined)));
});

test('a shot claim names any held weapon and nothing past the table', () => {
  for (let w = 0; w < WEAPONS.length; w++) assert.equal(parseShot([1, w, 0, 0, 0, 0, 0, 0, 0]).w, w);
  assert.throws(() => parseShot([1, WEAPONS.length, 0, 0, 0, 0, 0, 0, 0]));
});

test('every weapon has a place in the hands and a loudness', () => {
  for (const table of [HIP, AIM_Z, HEAVY, SHOT_GAIN]) assert.equal(table.length, WEAPONS.length);
});
