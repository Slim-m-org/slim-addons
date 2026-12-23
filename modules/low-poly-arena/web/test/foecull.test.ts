// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { after, test } from 'node:test';
import { rmSync } from 'node:fs';
import { build } from 'esbuild';
import { Scene, Vector3, type Object3D, type SkinnedMesh } from 'three';
import type { RiggedFoes } from '../src/render/foerig.ts';
import { FOES, ST_CHARGE, ST_CHASE, ST_DROP, ST_DYING, ST_RISE, ST_STAGGER, ST_STRIKE, ST_WALK } from '../src/survival/foes.ts';
import type { FoeView } from '../src/survival/mirror.ts';

// The page's loader turns the models into bytes, which node cannot import, so the real class is bundled the same way.
const out = fileURLToPath(new URL(`../node_modules/.cache/foecull-${process.pid}.mjs`, import.meta.url));
await build({ entryPoints: [fileURLToPath(new URL('../src/render/foerig.ts', import.meta.url))], bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile: out, loader: { '.glb': 'binary' }, external: ['three', 'three/*'], logLevel: 'silent' });
after(() => rmSync(out, { force: true }));
const { RiggedFoes: Rigs } = (await import(pathToFileURL(out).href)) as { RiggedFoes: typeof RiggedFoes };
const rigs = new Rigs(false);
while (!rigs.ready) await new Promise((r) => setTimeout(r, 10));
const scene = new Scene().add(rigs.group);

const POSES: Array<[string, number, Partial<FoeView>]> = [
  ['rising', ST_RISE, { rise: 0 }],
  ['climbing out', ST_RISE, { rise: 0.7 }],
  ['walking', ST_WALK, {}],
  ['running', ST_CHASE, { speed: 4 }],
  ['charging', ST_CHARGE, { speed: 5 }],
  ['striking', ST_STRIKE, { age: 0.2 }],
  ['staggered', ST_STAGGER, { age: 0.3 }],
  ['dropping', ST_DROP, {}],
  ['dying', ST_DYING, { dying: 0.4 }],
  ['dead', ST_DYING, { dying: 1 }],
];

const view = (id: number, kind: number, state: number, extra: Partial<FoeView>): FoeView => ({ id, kind, x: 3, y: 0, z: -7, yaw: 0.6, state, hp: 1, phase: 0, speed: 1.2, dying: 0, cast: 0, age: 0, rise: 1, ...extra });

// three keeps a skinned mesh's sphere from the first frame it is tested on, so whichever pose came first has to cover all the others.
test('a zombie stays inside the sphere it is culled by, whatever pose it was first seen in', () => {
  const point = new Vector3();
  const bad: string[] = [];
  let id = 0;
  let widest = 0;
  for (let kind = 0; kind < FOES.length; kind++) {
    for (let body = 0; body < 3; body++) {
      for (const [first, firstState, firstExtra] of [POSES[0], POSES[9]]) {
        // A new id that lands on this body, and an empty pool so that the rig is a new one.
        id += 3;
        const foe = id + body;
        rigs.hide();
        (rigs as unknown as { free: unknown[][] }).free.forEach((f) => (f.length = 0));
        rigs.update([view(foe, kind, firstState, firstExtra)], 1 / 30);
        scene.updateMatrixWorld();
        const mesh = (rigs as unknown as { live: Map<number, { mesh: SkinnedMesh }> }).live.get(foe)!.mesh;
        if (mesh.boundingSphere === null) mesh.computeBoundingSphere();
        const sphere = mesh.boundingSphere!;
        for (const [name, state, extra] of POSES) {
          for (let i = 0; i < 12; i++) rigs.update([view(foe, kind, state, extra)], 1 / 12);
          scene.updateMatrixWorld();
          const scale = mesh.matrixWorld.getMaxScaleOnAxis();
          widest = Math.max(widest, sphere.radius * scale);
          let worst = 0;
          const count = mesh.geometry.getAttribute('position').count;
          for (let i = 0; i < count; i++) worst = Math.max(worst, mesh.getVertexPosition(i, point).distanceTo(sphere.center) - sphere.radius);
          if (worst > 0) bad.push(`kind ${kind} body ${body}, first ${first}, then ${name}: ${(worst * scale).toFixed(2)} m outside`);
        }
      }
    }
  }
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} poses leave the sphere`);
  // Loose enough to hold every pose, and still small enough that a zombie behind the player is left out.
  assert.ok(widest < 4, `sphere of ${widest.toFixed(2)} m`);
});

// The legs once set the hips against matrices that were not yet updated, which drew a new zombie's body metres from its own eyes and jaw.
test('a zombie is posed where it stands on its first frame, new or taken from the pool', () => {
  const at = new Vector3();
  const off = (id: number, kind: number, state: number, x: number, z: number): number => {
    rigs.update([{ ...view(id, kind, state, { rise: 0.7 }), x, z }], 1 / 30);
    scene.updateMatrixWorld();
    const { model } = (rigs as unknown as { live: Map<number, { model: Object3D }> }).live.get(id)!;
    model.getObjectByName('Body')!.getWorldPosition(at);
    return Math.hypot(at.x - x, at.z - z);
  };
  rigs.hide();
  (rigs as unknown as { free: unknown[][] }).free.forEach((f) => (f.length = 0));
  for (let kind = 0; kind < FOES.length; kind++) {
    for (const state of [ST_WALK, ST_RISE]) {
      const id = 3000 + kind * 3;
      const fresh = off(id, kind, state, 30, -40);
      rigs.hide();
      const reused = off(id, kind, state, -25, 35);
      rigs.hide();
      (rigs as unknown as { free: unknown[][] }).free.forEach((f) => (f.length = 0));
      assert.ok(fresh < 1 && reused < 1, `kind ${kind} state ${state}: body ${fresh.toFixed(1)} m away when new, ${reused.toFixed(1)} m when reused`);
    }
  }
});
