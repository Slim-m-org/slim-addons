import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { AnimationMixer, Vector3, type AnimationClip, type Bone, type Object3D, type SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FIT, SCALE_BASE, ZOMBIE_HIPS, lifted } from '../src/render/foeplan.ts';
import { KINDS, type Shape } from '../src/render/foekinds.ts';
import { shapeModel } from '../src/render/foekit.ts';
import { FOES, KIND_CRAWLER, KIND_SKITTER } from '../src/survival/foes.ts';
import { HIT_PAD } from '../src/survival/foehit.ts';

const NEUTRAL: Shape = { head: 1, torso: [1, 1], arms: 1, legs: 1, hunch: 0 };
interface Loaded { scene: Object3D; animations: AnimationClip[] }
const load = (file: string): Promise<Loaded> => {
  const bytes = readFileSync(new URL(`../assets/models/${file}`, import.meta.url));
  return new Promise((ok, bad) => new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '', ok as never, bad));
};
const clips = (await load('clips.glb')).animations;
const people = await Promise.all(['people-a.glb', 'people-b.glb', 'people-c.glb'].map(load));

// Every drawn vertex of a kind over a few frames of the clips it walks and stands in, in the frame the host tests shots in (facing -z, feet at 0).
function drawn(kind: number, names: string[]): { head: Vector3[]; all: Vector3[] } {
  const cfg = KINDS[kind];
  const out = { head: [] as Vector3[], all: [] as Vector3[] };
  for (const { scene } of people) {
    scene.updateMatrixWorld(true);
    const mesh = scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
    const k = scene.getObjectByName('Body')!.getWorldPosition(new Vector3()).y / ZOMBIE_HIPS;
    shapeModel(scene, cfg.shape);
    const bones = mesh.skeleton.bones.map((b) => b.name);
    const headBone = bones.indexOf('Head');
    const skin = mesh.geometry.getAttribute('skinIndex');
    const weight = mesh.geometry.getAttribute('skinWeight');
    const mixer = new AnimationMixer(scene);
    for (const name of names) {
      const clip = lifted(clips.find((a) => a.name === name)!, k);
      const act = mixer.clipAction(clip).play();
      for (let i = 0; i < 6; i++) {
        act.time = (clip.duration * i) / 6;
        mixer.update(0);
        scene.updateMatrixWorld(true);
        mesh.skeleton.update();
        for (let n = 0; n < skin.count; n += 3) {
          const v = new Vector3();
          mesh.getVertexPosition(n, v);
          v.applyMatrix4(mesh.matrixWorld);
          const f = FIT / SCALE_BASE;
          const q = new Vector3(-v.x * cfg.scale[0] * f, v.y * cfg.scale[1] * f, -v.z * cfg.scale[2] * f);
          out.all.push(q);
          if ([0, 1, 2, 3].some((j) => skin.getComponent(n, j) === headBone && weight.getComponent(n, j) > 0.6)) out.head.push(q);
        }
      }
      act.stop();
      mixer.uncacheAction(clip);
    }
    shapeModel(scene, NEUTRAL);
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
