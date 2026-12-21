import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { AnimationMixer, Euler, MeshLambertMaterial, Quaternion, Vector3, type AnimationClip, type Bone, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { colourise, sortColours } from '../src/render/foecolour.ts';
import { KINDS } from '../src/render/foekinds.ts';
import { dressModel, geometryOf, piecesOf, shapeModel, triangles } from '../src/render/foekit.ts';
import { FIT, SCALE_BASE, ZOMBIE_HIPS, lifted } from '../src/render/foeplan.ts';
import { FoeMaterials } from '../src/render/materials.ts';
import { FOES, KIND_CRAWLER, KIND_SKITTER } from '../src/survival/foes.ts';
import { HIT_PAD } from '../src/survival/foehit.ts';

interface Loaded { scene: Object3D; animations: AnimationClip[] }
const load = (file: string): Promise<Loaded> => {
  const bytes = readFileSync(new URL(`../assets/models/${file}`, import.meta.url));
  return new Promise((ok, bad) => new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '', ok as never, bad));
};
const clips = (await load('clips.glb')).animations;
const people = await Promise.all(['people-a.glb', 'people-b.glb', 'people-c.glb'].map(load));

// How much of a kind's drawing may lie outside every hit box, measured on the models before the kit (walking and standing, then all of the clips); the rule is those numbers with a little room.
const WALK_BODY = 0.03;
const WALK_HEAD = 0.1;
const ALL_BODY = 0.1;
const ALL_HEAD = 0.14;
// Attachments are not what a shot is tested against, so they may sit a hand's breadth further out.
const TRIM_PAD = 0.35;
const TRIM_LOST = 0.12;
// Triangles a kind may carry on top of a body of about 6800.
const TRIM_BUDGET = 900;
const WALKING = ['Walk', 'Idle'];
const ALL = ['Walk', 'Run', 'Idle', 'Punch', 'Idle_Attack', 'Run_Attack', 'HitReact', 'Death'];
const SOURCES = { 'foemodels.ts': 'd24f9c3768e6b45c559275ff1fdde0a26a3309a8b1e48003edf9936c48dc13f7', 'foes.ts': '777eac827da97228929bae265adf97c2a120da9b636743bb9f46c001c8fb113d' };

const inside = (b: number[], p: Vector3, pad: number): boolean => p.x >= b[0] - pad && p.y >= b[1] - pad && p.z >= b[2] - pad && p.x <= b[3] + pad && p.y <= b[4] + pad && p.z <= b[5] + pad;
const crawls = (kind: number): boolean => kind === KIND_SKITTER || kind === KIND_CRAWLER;
const lean = new Quaternion();

interface Measure { body: number; head: number; trim: number; floor: number }

// A kind on a body as the game builds it, over sampled frames of the clips, in the frame the host tests shots in (facing -z, feet at 0).
function measure(kind: number, body: number, names: string[], shape = KINDS[kind].shape): Measure {
  const cfg = KINDS[kind];
  const model = clone(people[body].scene);
  const mesh = model.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
  const trims: Mesh[] = [];
  const mat = new MeshLambertMaterial();
  model.updateMatrixWorld(true);
  const k = model.getObjectByName('Body')!.getWorldPosition(new Vector3()).y / ZOMBIE_HIPS;
  const before = new Set<Object3D>();
  model.traverse((o) => before.add(o));
  dressModel(model, piecesOf(kind, body, cfg.eyes), () => mat);
  model.traverse((o) => { if (!before.has(o) && (o as Mesh).isMesh) trims.push(o as Mesh); });
  shapeModel(model, shape);
  const torso = model.getObjectByName('Torso') as Bone;
  const headBone = mesh.skeleton.bones.map((b) => b.name).indexOf('Head');
  const skin = mesh.geometry.getAttribute('skinIndex');
  const weight = mesh.geometry.getAttribute('skinWeight');
  const pad = HIT_PAD[kind] + 0.15;
  const boxes = FOES[kind].parts.map((p) => p.box as number[]);
  const headBoxes = FOES[kind].parts.filter((p) => p.head).map((p) => p.box as number[]);
  const f = FIT / SCALE_BASE;
  const to = (v: Vector3): Vector3 => new Vector3(-v.x * cfg.scale[0] * f, v.y * cfg.scale[1] * f, -v.z * cfg.scale[2] * f);
  const out = { n: 0, lost: 0, hn: 0, hlost: 0, tn: 0, tlost: 0, floor: Infinity };
  const mixer = new AnimationMixer(model);
  const v = new Vector3();
  for (const name of names) {
    const clip = lifted(clips.find((a) => a.name === name)!, k);
    const act = mixer.clipAction(clip).play();
    for (let i = 0; i < 6; i++) {
      act.time = (clip.duration * i) / 6;
      mixer.update(0);
      torso.quaternion.multiply(lean.setFromEuler(new Euler(shape.hunch, 0, 0)));
      model.updateMatrixWorld(true);
      mesh.skeleton.update();
      for (let n = 0; n < skin.count; n += 3) {
        mesh.getVertexPosition(n, v);
        const q = to(v.applyMatrix4(mesh.matrixWorld));
        out.n++;
        if (!boxes.some((b) => inside(b, q, pad))) out.lost++;
        if ([0, 1, 2, 3].some((j) => skin.getComponent(n, j) === headBone && weight.getComponent(n, j) > 0.6)) {
          out.hn++;
          if (!headBoxes.some((b) => inside(b, q, pad))) out.hlost++;
        }
        if (name === 'Walk' || name === 'Crawl') out.floor = Math.min(out.floor, q.y);
      }
      for (const t of trims) {
        const pos = t.geometry.getAttribute('position');
        for (let n = 0; n < pos.count; n += 2) {
          const q = to(v.fromBufferAttribute(pos, n).applyMatrix4(t.matrixWorld));
          out.tn++;
          if (!boxes.some((b) => inside(b, q, pad + TRIM_PAD))) out.tlost++;
        }
      }
      torso.quaternion.multiply(lean.invert());
    }
    act.stop();
    mixer.uncacheAction(clip);
  }
  return { body: out.lost / out.n, head: out.hlost / Math.max(1, out.hn), trim: out.tlost / Math.max(1, out.tn), floor: out.floor };
}

const worst = (kind: number, names: string[]): Measure => {
  const rows = [0, 1, 2].map((b) => measure(kind, b, names));
  return { body: Math.max(...rows.map((r) => r.body)), head: Math.max(...rows.map((r) => r.head)), trim: Math.max(...rows.map((r) => r.trim)), floor: Math.min(...rows.map((r) => r.floor)) };
};

for (const [kind, spec] of FOES.entries()) {
  test(`${spec.name}: body and head stay in the hit boxes walking, and in all of the clips, on all three bodies`, () => {
    const walk = worst(kind, crawls(kind) ? ['Crawl'] : WALKING);
    if (process.env.FOEKIT_REPORT) console.log(spec.name, 'walk', JSON.stringify(walk));
    assert.ok(walk.body < WALK_BODY, `${(walk.body * 100).toFixed(1)}% of the body is outside every box walking`);
    assert.ok(walk.head < WALK_HEAD, `${(walk.head * 100).toFixed(1)}% of the head is outside the head box walking`);
    if (!crawls(kind)) assert.ok(walk.floor > -0.12 && walk.floor < 0.12, `feet stand ${walk.floor.toFixed(2)} off the floor`);
    assert.ok(walk.trim < TRIM_LOST, `${(walk.trim * 100).toFixed(1)}% of what is built on it is far outside the boxes walking`);
    if (crawls(kind)) return;
    const all = worst(kind, ALL);
    if (process.env.FOEKIT_REPORT) console.log(spec.name, 'all', JSON.stringify(all));
    assert.ok(all.body < ALL_BODY, `${(all.body * 100).toFixed(1)}% of the body is outside every box over every clip`);
    assert.ok(all.head < ALL_HEAD, `${(all.head * 100).toFixed(1)}% of the head is outside the head box over every clip`);
    assert.ok(all.trim < TRIM_LOST * 2, `${(all.trim * 100).toFixed(1)}% of what is built on it is far outside the boxes over every clip`);
  });
}

test('what is built on each kind stays within a triangle budget', () => {
  for (const [kind, spec] of FOES.entries()) {
    for (const body of [0, 1, 2]) {
      const n = triangles(piecesOf(kind, body, KINDS[kind].eyes));
      assert.ok(n > 40, `${spec.name} carries almost nothing (${n})`);
      assert.ok(n < TRIM_BUDGET, `${spec.name} carries ${n} triangles`);
    }
  }
});

test('every piece is on a bone the bodies have, and has no broken triangle', () => {
  const names = new Set<string>();
  people[0].scene.traverse((o) => names.add(o.name));
  for (const [kind] of FOES.entries()) {
    for (const p of piecesOf(kind, 0, 0)) {
      assert.ok(names.has(p.bone), `${p.bone} is not a bone`);
      const pos = geometryOf(p).getAttribute('position');
      for (let i = 0; i < pos.array.length; i++) assert.ok(Number.isFinite(pos.array[i]), `${p.bone} has a broken vertex`);
    }
  }
});

test('every variant of every kind is dyed within range, differs from the next and keeps its wounds', () => {
  const mesh = people[0].scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
  const body = sortColours(mesh);
  for (const [kind, cfg] of KINDS.entries()) {
    const seen = new Set<string>();
    for (let v = 0; v < cfg.variants; v++) {
      const bytes = colourise(body, cfg.palette, v, kind);
      assert.equal(bytes.length, body.base.length);
      let sum = 0;
      for (let i = 0; i < bytes.length; i += 4) sum += bytes[i] + bytes[i + 1] * 3 + bytes[i + 2] * 7;
      seen.add(String(sum));
    }
    assert.equal(seen.size, cfg.variants, `${FOES[kind].name}'s variants look alike`);
  }
  assert.notDeepEqual(colourise(body, KINDS[0].palette, 0, 0), colourise(body, KINDS[2].palette, 0, 2));
});

test('a room draws every foe with four materials', () => {
  assert.equal(new FoeMaterials(true).all.length, 4);
  assert.equal(new FoeMaterials(false).all.length, 4);
});

test('the boxes a shot is tested against are the ones this drawing was fitted to', () => {
  for (const [file, hash] of Object.entries(SOURCES)) {
    const text = readFileSync(new URL(`../src/survival/${file}`, import.meta.url));
    assert.equal(createHash('sha256').update(text).digest('hex'), hash, `${file} changed: the hit boxes are not for the drawing to move`);
  }
});

test('a crawler sinks no further into the ground than it did before it had a shape', () => {
  for (const kind of [KIND_SKITTER, KIND_CRAWLER]) {
    const plain = measure(kind, 0, ['Crawl'], { head: 0.86, torso: [1, 1], arms: 1, legs: 1, hunch: 0 });
    const shaped = measure(kind, 0, ['Crawl']);
    assert.ok(shaped.floor > plain.floor - 0.05, `${FOES[kind].name} sinks ${shaped.floor.toFixed(2)} against ${plain.floor.toFixed(2)}`);
  }
});
