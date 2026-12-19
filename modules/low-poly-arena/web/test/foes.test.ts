import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3, type InstancedMesh, type MeshLambertMaterial } from 'three';
import { FoeRenderer } from '../src/render/foemesh.ts';
import { FOES, growth, KIND_NAMES, rayFoe, ST_CLIMB, ST_STAGGER, ST_STRIKE, ST_STUN, ST_TEAR, ST_WALK, ST_WINDUP } from '../src/survival/foes.ts';
import type { FoeView } from '../src/survival/mirror.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

const view = (kind: number, state: number, yaw: number): FoeView => ({ id: 1, kind, x: 3, y: 0, z: -2, yaw, state, hp: 1, phase: 0, speed: 0, dying: 0, cast: 0, age: 0 });

// What is drawn as the body, as plain meshes: the wire limbs are not part of a hit, the bodies and their glowing lenses are.
function drawn(v: FoeView): { solid: Mesh[]; glow: Mesh[] } {
  const r = new FoeRenderer(true);
  r.update([v], 0);
  const meshes = (r.group.children as InstancedMesh[]).filter((m) => m.count > 0 && m.userData.role !== 'limb' && m.geometry.getAttribute('position').count > 0);
  const make = (m: InstancedMesh): Mesh => {
    const at = new Matrix4();
    m.getMatrixAt(0, at);
    const out = new Mesh(m.geometry, new MeshBasicMaterial({ side: DoubleSide }) as unknown as MeshLambertMaterial);
    out.matrixAutoUpdate = false;
    out.matrix.copy(at);
    out.matrixWorld.copy(at);
    return out;
  };
  return { solid: meshes.filter((m) => m.userData.role === 'solid').map(make), glow: meshes.filter((m) => m.userData.role === 'glow').map(make) };
}

for (const kind of FOES.map((_, k) => k)) {
  for (const [state, label] of [[ST_WALK, 'walking'], [ST_WINDUP, 'winding up'], [ST_STRIKE, 'striking'], [ST_CLIMB, 'climbing'], [ST_TEAR, 'at the boards'], [ST_STAGGER, 'reeling'], [ST_STUN, 'stunned']] as const) {
    test(`the ${KIND_NAMES[kind]} hitbox is the drawn body while ${label}`, () => {
      const v = view(kind, state, 0.7 * (kind + 1));
      const { solid, glow } = drawn(v);
      const ray = new Raycaster();
      const rnd = mulberry32(11 + kind);
      let hits = 0;
      let weak = 0;
      for (let i = 0; i < 3000; i++) {
        const a = rnd() * Math.PI * 2;
        const from = new Vector3(v.x + Math.sin(a) * 7, 1.6, v.z + Math.cos(a) * 7);
        const to = new Vector3(v.x + (rnd() - 0.5) * 1.8, rnd() * 2.2, v.z + (rnd() - 0.5) * 1.8);
        const d = to.sub(from).normalize();
        ray.set(from, d);
        const seenSolid = ray.intersectObjects(solid, false)[0]?.distance ?? Infinity;
        const seenGlow = ray.intersectObjects(glow, false)[0]?.distance ?? Infinity;
        const seen = Math.min(seenSolid, seenGlow);
        const hit = rayFoe(from.x, from.y, from.z, d.x, d.y, d.z, kind, v);
        assert.equal(hit !== null, seen < Infinity, `ray ${i}: hit ${hit?.t} drawn ${seen}`);
        if (!hit) continue;
        hits++;
        assert.ok(Math.abs(hit.t - seen) < 0.02, `distance ${hit.t} against drawn ${seen}`);
        if (hit.mul >= 2.5) {
          weak++;
          assert.ok(seenGlow <= seenSolid + 0.02, 'a weak-spot hit lands on the drawn lens');
        }
      }
      assert.ok(hits > 200, `${hits} hits`);
      assert.ok(FOES[kind].parts.some((p) => p.weak), 'every kind has a weak spot');
      console.log(`${KIND_NAMES[kind]} ${label}: ${hits} hits, ${weak} on the weak spot`);
    });
  }
}

test('foes get tougher with the wave and the number of players, and the heavy one is the toughest', () => {
  for (const k of [0, 1, 2, 5, 6, 7]) {
    assert.ok(growth(k, 5, 1).hp > growth(k, 1, 1).hp);
    assert.ok(growth(k, 3, 4).hp > growth(k, 3, 1).hp);
    assert.ok(growth(k, 40, 4).speed <= 1.15);
  }
  assert.ok(growth(2, 1, 1).hp > 4 * growth(0, 1, 1).hp);
  assert.ok(FOES[1].speed > FOES[0].speed && FOES[0].speed > FOES[2].speed, 'fast, common, heavy');
  assert.ok(FOES[1].hp < FOES[0].hp, 'the fast one is weak');
});
