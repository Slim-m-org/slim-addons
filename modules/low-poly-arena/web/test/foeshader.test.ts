// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstancedMesh, type Material } from 'three';
import { FoeRenderer } from '../src/render/foemesh.ts';
import { FoeMaterials } from '../src/render/materials.ts';
import { rtState } from '../src/render/rtshared.ts';
import { bundled } from './riggedfoes.ts';

const keys = (materials: Material[]): string[] => materials.map((m) => m.customProgramCacheKey());

// three reuses the program it has under a key, so a key that ignores ray traced light keeps the wrong shader after a change of quality.
test('the foes ask for another shader when ray traced light is switched', () => {
  const skin = new FoeMaterials(0.35).skin;
  const boxes = new FoeRenderer().group.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh && m.userData.role === 'solid');
  const lit = [skin, boxes[0].material as Material];
  const plain = keys(lit);
  rtState.on = true;
  const traced = keys(lit);
  rtState.on = false;
  traced.forEach((key, i) => assert.notEqual(key, plain[i]));
});

test('the zombies materials are rebuilt even when no zombie is about as the quality changes', async () => {
  const game = await bundled();
  const rigs = new game.RiggedFoes(false);
  while (!rigs.ready) await new Promise((r) => setTimeout(r, 10));
  const { skin } = (rigs as unknown as { mats: FoeMaterials }).mats;
  rigs.update([], 1 / 30);
  for (const on of [true, false]) {
    const before = skin.version;
    game.rtState.on = on;
    rigs.update([], 1 / 30);
    assert.ok(skin.version > before, `ray traced ${on}`);
    rigs.update([], 1 / 30);
    assert.equal(skin.version, before + 1, 'and only once');
  }
});
