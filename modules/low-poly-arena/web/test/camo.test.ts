import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBasicMaterial, type Mesh } from 'three';
import {
  CAMOS, CAREER_CAMOS, CRATE_CAMOS, camoIndex, careerPoints, cleanCamoSave, crateComplete, crateOdds, crateReady, DAY_MS, EMPTY_SAVE, msToCrate, openCrate, owns, rollCrate, unlocked,
} from '../src/camo.ts';
import { applyCamo, camoGeometry, shapeMaterials } from '../src/render/camo.ts';
import { GUN_MAKERS } from '../src/render/guns2.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

test('the camo table has contiguous ids, ten or more career steps rising, and a full crate set', () => {
  CAMOS.forEach((c, i) => assert.equal(c.id, i + 1));
  assert.ok(CAREER_CAMOS.length >= 10);
  CAREER_CAMOS.forEach((c, i) => i > 0 && assert.ok(c.need > CAREER_CAMOS[i - 1].need));
  assert.ok(CAREER_CAMOS[0].need <= 10 && CAREER_CAMOS[CAREER_CAMOS.length - 1].need >= 5000);
  assert.equal(CRATE_CAMOS.length, 8);
  assert.ok(CAMOS.every((c) => c.colors.length > 0));
});

test('career camos open on kills, with four bot kills counting as one', () => {
  assert.equal(careerPoints({ kills: 7, bots: 7 }), 8);
  assert.ok(!unlocked(1, 9, 0));
  assert.ok(unlocked(1, 10, 0));
  assert.ok(unlocked(0, 0, 0));
  assert.ok(!unlocked(99, 1e9, 0xff));
});

test('a crate camo is only usable once the crate gave it', () => {
  assert.ok(!unlocked(13, 1e9, 0));
  assert.ok(unlocked(13, 0, 1));
  assert.ok(!owns(1, 1), 'a career id is never a crate bit');
});

test('crates give no repeat until the set is whole, then anything', () => {
  const rnd = mulberry32(7);
  let save = { ...EMPTY_SAVE };
  const seen = new Set<number>();
  for (let day = 0; day < CRATE_CAMOS.length; day++) {
    const got = openCrate(save, (day + 1) * DAY_MS, rnd);
    assert.ok(got && !got.repeat && !seen.has(got.won));
    seen.add(got.won);
    save = got.save;
  }
  assert.ok(crateComplete(save.own));
  const again = openCrate(save, 100 * DAY_MS, rnd);
  assert.ok(again?.repeat);
});

test('the odds shown add to 100 and drop what is already owned', () => {
  const sum = (m: number): number => crateOdds(m).reduce((n, o) => n + o.percent, 0);
  assert.ok(Math.abs(sum(0) - 100) < 1e-9);
  assert.equal(crateOdds(0).length, 8);
  assert.equal(crateOdds(0b1).length, 7);
  assert.ok(Math.abs(sum(0b01111111) - 100) < 1e-9);
  assert.equal(crateOdds(0b01111111).length, 1);
  assert.equal(crateOdds(0xff).length, 8);
  const rare = crateOdds(0).find((o) => o.id === 20)!.percent;
  const common = crateOdds(0).find((o) => o.id === 13)!.percent;
  assert.ok(rare < common / 3);
});

test('a roll follows the odds', () => {
  const rnd = mulberry32(11);
  let rare = 0;
  for (let i = 0; i < 20000; i++) if (rollCrate(0, rnd) === 20) rare++;
  assert.ok(Math.abs(rare / 20000 - 2 / 57) < 0.01, `${rare}`);
  assert.equal(rollCrate(0, () => 0), 13);
  assert.equal(rollCrate(0, () => 0.999999), 20);
});

test('one crate per UTC day, and the next is told in milliseconds', () => {
  const save = { ...EMPTY_SAVE };
  const noon = 5 * DAY_MS + DAY_MS / 2;
  assert.ok(crateReady(save, noon));
  const got = openCrate(save, noon, () => 0)!;
  assert.ok(!crateReady(got.save, noon + 1000));
  assert.equal(openCrate(got.save, noon + 1000, () => 0), null);
  assert.ok(!crateReady(got.save, 5 * DAY_MS + DAY_MS - 1));
  assert.ok(crateReady(got.save, 6 * DAY_MS));
  assert.equal(msToCrate(noon), DAY_MS / 2);
});

test('a saved value from anywhere is cleaned', () => {
  assert.deepEqual(cleanCamoSave(null), EMPTY_SAVE);
  assert.deepEqual(cleanCamoSave({ own: 'x', day: 1.5, sel: -3 }), EMPTY_SAVE);
  assert.deepEqual(cleanCamoSave({ own: 3, day: 9, sel: 14 }), { own: 3, day: 9, sel: 14 });
  assert.deepEqual(cleanCamoSave({ own: 1e9, day: 1e12, sel: 99 }), EMPTY_SAVE);
});

test('every pattern but the flat ones uses more than one colour over a gun', () => {
  for (const def of CAMOS) {
    const used = new Set<number>();
    for (let i = 0; i < 400; i++) used.add(camoIndex(def, (i % 7) * 0.013, ((i * 3) % 11) * 0.011, -0.7 + (i % 53) * 0.02, i));
    if (def.kind === 'flat') assert.equal(used.size, 1, def.name);
    else assert.ok(used.size >= 2, def.name);
    assert.ok([...used].every((k) => k >= 0 && k < def.colors.length), def.name);
  }
});

test('a camo recolours every gun, keeps the glow and the dark parts, and comes off again', () => {
  for (const make of GUN_MAKERS) {
    const gun = make(shapeMaterials());
    const meshes: Mesh[] = [];
    gun.group.traverse((o) => (o as Mesh).isMesh && meshes.push(o as Mesh));
    const before = meshes.map((m) => Array.from(m.geometry.getAttribute('color').array));
    applyCamo(gun.group, 6);
    const changed = meshes.filter((m, i) => !(m.material instanceof MeshBasicMaterial) && Array.from(m.geometry.getAttribute('color').array).some((v, k) => v !== before[i][k]));
    assert.ok(changed.length > 0);
    meshes.forEach((m, i) => {
      if (m.material instanceof MeshBasicMaterial) assert.deepEqual(Array.from(m.geometry.getAttribute('color').array), before[i]);
    });
    applyCamo(gun.group, 0);
    meshes.forEach((m, i) => assert.deepEqual(Array.from(m.geometry.getAttribute('color').array), before[i]));
  }
});

test('a camo geometry is built once per gun part and keeps its shape', () => {
  const gun = GUN_MAKERS[0](shapeMaterials());
  const mesh = gun.group.children.find((o) => (o as Mesh).isMesh) as Mesh;
  const a = camoGeometry(mesh.geometry, 3);
  assert.equal(camoGeometry(mesh.geometry, 3), a);
  assert.equal(a.getAttribute('position'), mesh.geometry.getAttribute('position'));
  assert.equal(camoGeometry(mesh.geometry, 0), mesh.geometry);
});

test('the menu words say what is needed and when the next crate comes', async () => {
  const { countdown, crateWords, howLine, statusOf } = await import('../src/ui/camomenu.ts');
  assert.equal(countdown(61 * 60000), '1 h 1 min');
  assert.equal(countdown(5000), '1 min');
  assert.equal(crateWords(false, true, 0), "Crates need the Space's saving, which has not answered yet.");
  assert.match(crateWords(true, false, 90 * 60000), /1 h 30 min/);
  assert.match(crateWords(true, true, 0), /One free crate a day/);
  assert.equal(howLine(CAMOS[1], 5, 0), '30 kills');
  assert.equal(howLine(CAMOS[1], 30, 0), 'Yours');
  assert.equal(howLine(CAMOS[12], 1e9, 0), 'Daily crate');
  assert.match(statusOf(CAMOS[3], false, false), /Needs 120 kills/);
  assert.match(statusOf(CAMOS[3], true, true), /Equipped/);
  assert.equal(statusOf(null, true, false), 'The gun as it comes.');
});

test('the four newest guns take the camo on their body and accent parts too', () => {
  for (const make of GUN_MAKERS.slice(-4)) {
    const gun = make(shapeMaterials());
    const named: Mesh[] = [];
    gun.group.traverse((o) => (o as Mesh).isMesh && named.push(o as Mesh));
    const before = named.map((m) => Array.from(m.geometry.getAttribute('color').array));
    applyCamo(gun.group, 12);
    const moved = named.filter((m, i) => Array.from(m.geometry.getAttribute('color').array).some((v, k) => v !== before[i][k]));
    assert.ok(moved.length >= 2, 'more than one part changed');
  }
});

test('every weapon in an arms race ladder can be painted, so the camo stays through the levels', async () => {
  const { ARMS_ORDER } = await import('../src/armsrace.ts');
  assert.ok(ARMS_ORDER.length >= 12);
  for (const w of ARMS_ORDER) {
    const gun = GUN_MAKERS[w](shapeMaterials());
    applyCamo(gun.group, 3);
    let painted = 0;
    gun.group.traverse((o) => (o as Mesh).isMesh && !(((o as Mesh).material) instanceof MeshBasicMaterial) && painted++);
    assert.ok(painted > 0);
  }
});
