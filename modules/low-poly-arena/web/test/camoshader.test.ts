import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, MeshStandardMaterial, Quaternion, ShaderLib, type BufferGeometry, type Mesh, type Object3D } from 'three';
import { CAMOS } from '../src/camo.ts';
import { applyCamo, detailCamo, shapeMaterials } from '../src/render/camo.ts';
import { CAMO_FACES, CAMO_GRAIN, CAMO_PIXELS, camoUniforms, edgeDistances, patchCamo, setCamoLook } from '../src/render/camoshader.ts';
import { GeoBuilder } from '../src/render/geo.ts';
import { GUN_MAKERS } from '../src/render/guns2.ts';
import { ViewModel } from '../src/render/viewmodel.ts';

// The interpolated distance at a point given by its weights on the face's three corners.
const at = (geo: BufferGeometry, tri: number, w: [number, number, number]): number => {
  const e = edgeDistances(geo);
  const d = [0, 1, 2].map((i) => w.reduce((s, wk, k) => s + wk * e.getComponent(tri * 3 + k, i), 0));
  return Math.min(...d);
};

test('a face knows how far each point is from the hard edges, and ignores the diagonal across it', () => {
  const g = new GeoBuilder();
  g.box(0, 0, 0, 0.1, 0.04, 0.2, 0x808080);
  const geo = g.build();
  const tris = geo.getAttribute('position').count / 3;
  assert.equal(tris, 12);
  for (let t = 0; t < tris; t++) {
    for (const w of [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]] as Array<[number, number, number]>) {
      assert.ok(at(geo, t, w) >= -1e-9, 'never negative');
    }
    for (let k = 0; k < 3; k++) assert.ok(at(geo, t, [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0]) < 1e-6, `face ${t} corner ${k} is on an edge`);
    const mids = [[0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]].map((w) => at(geo, t, w as [number, number, number]));
    assert.equal(mids.filter((d) => d < 1e-6).length, 2, `face ${t}: two sides are box edges, the diagonal is not`);
    assert.ok(Math.max(...mids) > 0.015, `face ${t}: the middle of the diagonal is away from every edge`);
  }
});

const painted = (root: Object3D): Mesh[] => {
  const out: Mesh[] = [];
  root.traverse((o) => { if ((o as Mesh).isMesh && (o as Mesh).name !== 'glow') out.push(o as Mesh); });
  return out;
};

test('every camo on every gun can carry the wear and keep attributes, and dark parts keep their colour', () => {
  for (const make of GUN_MAKERS) {
    const gun = make(shapeMaterials());
    for (const c of CAMOS) {
      applyCamo(gun.group, c.id);
      assert.ok(painted(gun.group).every((m) => !m.geometry.hasAttribute('camoEdge') && !m.geometry.hasAttribute('camoKeep')), 'paint alone, as other players and the menu show it, carries neither');
      detailCamo(gun.group);
      for (const { geometry: geo, name } of painted(gun.group)) {
        const keep = geo.getAttribute('camoKeep');
        assert.ok(keep && geo.getAttribute('camoEdge') && keep.count === geo.getAttribute('position').count, `${c.name} ${name}`);
        for (let i = 0; i < keep.count; i++) assert.ok(keep.getX(i) === 0 || (keep.getX(i) >= 0.85 && keep.getX(i) <= 1.3));
      }
    }
  }
});

test('only the gun in hand is painted, and only with the finish its quality level draws', () => {
  const vm = new ViewModel();
  const guns = (vm as unknown as { guns: Array<{ group: Object3D }> }).guns;
  const { camoLook } = vm as unknown as { camoLook: ReturnType<typeof camoUniforms> };
  const drawn = (): number => camoLook.uCamoOn.value;
  const has = (w: number, name: string): boolean => painted(guns[w].group).some((m) => m.geometry.hasAttribute(name));
  const dressed = (w: number): boolean => painted(guns[w].group).some((m) => m.userData.plainGeometry && m.userData.plainGeometry !== m.geometry);
  vm.setCamo(3);
  assert.ok(dressed(0) && !dressed(4), 'the other guns wait');
  assert.ok(!has(0, 'camoEdge') && drawn() === CAMO_FACES);
  vm.setDetail(CAMO_PIXELS);
  assert.ok(has(0, 'camoEdge') && drawn() === CAMO_PIXELS && !has(4, 'camoEdge'));
  const state = { speed: 0, onGround: true, weapon: 4, reloadFrac: 0, dyaw: 0, dpitch: 0, alive: true, sprinting: false, aim: 0, sliding: false, climbing: false, walked: 0, sunlit: 1, motion: 1 };
  vm.update(0.016, state, new Quaternion());
  assert.ok(dressed(4) && has(4, 'camoEdge'), 'a gun is painted as it comes to hand');
  vm.setCamo(0);
  assert.ok(!dressed(4) && drawn() === CAMO_FACES);
  vm.update(0.016, { ...state, weapon: 0 }, new Quaternion());
  assert.ok(!dressed(0), 'and the old paint comes off with it');
});

test('the per-pixel finish is on above low quality only, and every camo gets a palette and a roughness inside the physical range', () => {
  const u = camoUniforms();
  for (const c of CAMOS) {
    setCamoLook(u, c.id, CAMO_GRAIN);
    assert.equal(u.uCamoOn.value, CAMO_GRAIN);
    assert.equal(u.uCamoCount.value, c.colors.length);
    assert.ok(u.uCamoKind.value >= 0, c.name);
    for (const r of u.uCamoRough.value) assert.ok(r >= 0.3 && r <= 0.9, `${c.name} roughness ${r}`);
    setCamoLook(u, c.id, CAMO_FACES);
    assert.equal(u.uCamoOn.value, CAMO_FACES);
  }
  setCamoLook(u, 0, CAMO_GRAIN);
  assert.equal(u.uCamoOn.value, 0);
});

test('the shader patch finds every hook it needs in the standard material', () => {
  const mat = new MeshStandardMaterial();
  patchCamo(mat, camoUniforms());
  const shader = { uniforms: {}, vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
  mat.onBeforeCompile(shader as never, null as never);
  for (const hook of ['vCamoPos = position', 'camoIndex(vCamoPos)', 'roughnessFactor = mix(camoRough', 'metalnessFactor = mix(0.04', 'normal = normalize(normal - normalMatrix']) {
    assert.ok(shader.vertexShader.includes(hook) || shader.fragmentShader.includes(hook), hook);
  }
});

test('a camo hands its own colours to the shader, and the gun materials all carry the finish', () => {
  const u = camoUniforms();
  for (const c of CAMOS) {
    setCamoLook(u, c.id, CAMO_GRAIN);
    for (let i = 0; i < 4; i++) assert.equal(u.uCamoPalette.value[i].getHex(), new Color(c.colors[Math.min(i, c.colors.length - 1)]).getHex(), `${c.name} colour ${i}`);
  }
  const { materials } = new ViewModel() as unknown as { materials: MeshStandardMaterial[] };
  const keys = materials.map((m) => m.customProgramCacheKey());
  assert.equal(keys.filter((k) => k === 'gun-camo').length, 4);
});
