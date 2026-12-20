import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { AnimationMixer, Vector3, type Bone, type SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KINDS } from '../src/render/foekinds.ts';
import { FOES, KIND_CRAWLER, KIND_SKITTER } from '../src/survival/foes.ts';
import { HIT_PAD } from '../src/survival/foehit.ts';

const bytes = readFileSync(new URL('../assets/models/zombie.glb', import.meta.url));
const gltf = await new Promise<{ scene: import('three').Object3D; animations: import('three').AnimationClip[] }>((ok, bad) => new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '', ok, bad));
const mesh = gltf.scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
const names = mesh.skeleton.bones.map((b) => b.name);
const skin = mesh.geometry.getAttribute('skinIndex');
const weight = mesh.geometry.getAttribute('skinWeight');
const headBone = names.indexOf('Head');
const isHead = (k: number): boolean => [0, 1, 2, 3].some((j) => skin.getComponent(k, j) === headBone && weight.getComponent(k, j) > 0.6);

// Every drawn vertex of a kind over a few frames of the clips it walks and stands in, in the frame the host tests shots in (facing -z, feet at 0).
function drawn(kind: number, clips: string[]): { head: Vector3[]; all: Vector3[] } {
  const cfg = KINDS[kind];
  const model = gltf.scene;
  (model.getObjectByName('Head') as Bone).scale.setScalar(cfg.head);
  const mixer = new AnimationMixer(model);
  const out = { head: [] as Vector3[], all: [] as Vector3[] };
  for (const name of clips) {
    const clip = gltf.animations.find((a) => a.name === name)!;
    const act = mixer.clipAction(clip).play();
    for (let i = 0; i < 6; i++) {
      act.time = (clip.duration * i) / 6;
      mixer.update(0);
      model.updateMatrixWorld(true);
      mesh.skeleton.update();
      for (let k = 0; k < skin.count; k += 3) {
        const v = new Vector3();
        mesh.getVertexPosition(k, v);
        v.applyMatrix4(mesh.matrixWorld);
        const q = new Vector3(-v.x * cfg.scale[0], v.y * cfg.scale[1], -v.z * cfg.scale[2]);
        out.all.push(q);
        if (isHead(k)) out.head.push(q);
      }
    }
    act.stop();
    mixer.uncacheAction(clip);
  }
  return out;
}

const inside = (b: number[], p: Vector3, pad: number): boolean => p.x >= b[0] - pad && p.y >= b[1] - pad && p.z >= b[2] - pad && p.x <= b[3] + pad && p.y <= b[4] + pad && p.z <= b[5] + pad;

for (const kind of [0, 1, 2, 3, 5, 7]) {
  test(`${FOES[kind].name}: what is drawn lies in the boxes a shot is tested against, and the head is where the head is`, () => {
    const crawl = kind === KIND_SKITTER || kind === KIND_CRAWLER;
    const { head, all } = drawn(kind, crawl ? ['Crawl'] : ['Walk', 'Idle']);
    const pad = HIT_PAD[kind] + 0.15;
    const boxes = FOES[kind].parts.map((p) => p.box as number[]);
    const lost = all.filter((p) => !boxes.some((b) => inside(b, p, pad))).length / all.length;
    assert.ok(lost < 0.03, `${(lost * 100).toFixed(1)}% of the body is outside every box`);
    const headBoxes = FOES[kind].parts.filter((p) => p.head).map((p) => p.box as number[]);
    const missed = head.filter((p) => !headBoxes.some((b) => inside(b, p, pad))).length / head.length;
    assert.ok(missed < 0.1, `${(missed * 100).toFixed(1)}% of the head is outside the head box`);
  });
}
