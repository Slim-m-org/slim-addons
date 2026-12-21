import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MeshStandardMaterial, ShaderLib, type BufferGeometry, type Mesh } from 'three';
import { CAMOS } from '../src/camo.ts';
import { camoGeometry, shapeMaterials } from '../src/render/camo.ts';
import { camoUniforms, edgeDistances, patchCamo, setCamoLook } from '../src/render/camoshader.ts';
import { GeoBuilder } from '../src/render/geo.ts';
import { GUN_MAKERS } from '../src/render/guns2.ts';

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

test('every camo on every gun carries the wear and keep attributes, and dark parts keep their colour', () => {
  for (const make of GUN_MAKERS) {
    const gun = make(shapeMaterials());
    gun.group.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || m.name === 'glow') return;
      for (const c of CAMOS) {
        const geo = camoGeometry(m.geometry, c.id);
        const keep = geo.getAttribute('camoKeep');
        const edge = geo.getAttribute('camoEdge');
        assert.ok(keep && edge && keep.count === geo.getAttribute('position').count, `${c.name} ${m.name}`);
        for (let i = 0; i < keep.count; i++) assert.ok(keep.getX(i) === 0 || (keep.getX(i) >= 0.85 && keep.getX(i) <= 1.3));
      }
    });
  }
});

test('the per-pixel finish is on above low quality only, and every camo gets a palette and a roughness inside the physical range', () => {
  const u = camoUniforms();
  for (const c of CAMOS) {
    setCamoLook(u, c.id, true);
    assert.equal(u.uCamoOn.value, 1);
    assert.equal(u.uCamoCount.value, c.colors.length);
    assert.ok(u.uCamoKind.value >= 0, c.name);
    for (const r of u.uCamoRough.value) assert.ok(r >= 0.3 && r <= 0.9, `${c.name} roughness ${r}`);
    setCamoLook(u, c.id, false);
    assert.equal(u.uCamoOn.value, 0);
  }
  setCamoLook(u, 0, true);
  assert.equal(u.uCamoOn.value, 0);
});

test('the shader patch finds every hook it needs in the standard material', () => {
  const mat = new MeshStandardMaterial();
  patchCamo(mat, camoUniforms());
  const shader = { uniforms: {}, vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
  mat.onBeforeCompile(shader as never, null as never);
  for (const hook of ['vCamoPos = position', 'camoIndex(vCamoPos)', 'roughnessFactor = mix(camoRough', 'metalnessFactor = mix(0.04', 'normal = normalize(abs(det)']) {
    assert.ok(shader.vertexShader.includes(hook) || shader.fragmentShader.includes(hook), hook);
  }
});
