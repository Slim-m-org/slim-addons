import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { AnimationMixer, Euler, MeshLambertMaterial, Quaternion, Vector3, type AnimationClip, type Bone, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { BLOODS, colourise, MUD, sortColours, woundAt } from '../src/render/foecolour.ts';
import { KINDS } from '../src/render/foekinds.ts';
import { dressModel, geometryOf, piecesOf, shapeModel, triangles } from '../src/render/foekit.ts';
import { FIT, SCALE_BASE, ZOMBIE_HIPS, lifted } from '../src/render/foeplan.ts';
import { LegSolver } from '../src/render/foelegs.ts';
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
// Triangles a kind may carry on top of a body of about 6800.
const TRIM_BUDGET = 900;
const WALKING = ['Walk', 'Idle'];
// A body that is dying is on its way to the floor and is not aimed at.
const ALIVE = ['Walk', 'Run', 'Idle', 'Punch', 'Idle_Attack', 'Run_Attack', 'HitReact'];
const ALL = ['Walk', 'Run', 'Idle', 'Punch', 'Idle_Attack', 'Run_Attack', 'HitReact', 'Death'];
const SOURCES = { 'foemodels.ts': 'd24f9c3768e6b45c559275ff1fdde0a26a3309a8b1e48003edf9936c48dc13f7', 'foes.ts': '777eac827da97228929bae265adf97c2a120da9b636743bb9f46c001c8fb113d' };

const outside = (boxes: number[][], p: Vector3, pad: number): number => Math.min(...boxes.map((b) => Math.hypot(Math.max(0, b[0] - pad - p.x, p.x - b[3] - pad), Math.max(0, b[1] - pad - p.y, p.y - b[4] - pad), Math.max(0, b[2] - pad - p.z, p.z - b[5] - pad))));
const inside = (b: number[], p: Vector3, pad: number): boolean => p.x >= b[0] - pad && p.y >= b[1] - pad && p.z >= b[2] - pad && p.x <= b[3] + pad && p.y <= b[4] + pad && p.z <= b[5] + pad;
const crawls = (kind: number): boolean => kind === KIND_SKITTER || kind === KIND_CRAWLER;
const lean = new Quaternion();
// A foe's habits on top of its clip, at about their worst: a list to one side and a head that hangs.
const LIST = 0.09;
const TILT = 0.12;

interface Measure { body: number; head: number; trim: Map<string, number>; floor: number }

// A kind on a body as the game builds it, over sampled frames of the clips, in the frame the host tests shots in (facing -z, feet at 0).
function measure(kind: number, body: number, names: string[], shape = KINDS[kind].shape, live = false): Measure {
  const cfg = KINDS[kind];
  const model = clone(people[body].scene);
  const mesh = model.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
  const trims: Mesh[] = [];
  const mat = new MeshLambertMaterial();
  model.updateMatrixWorld(true);
  const k = model.getObjectByName('Body')!.getWorldPosition(new Vector3()).y / ZOMBIE_HIPS;
  const before = new Set<Object3D>();
  model.traverse((o) => before.add(o));
  dressModel(model, piecesOf(kind, body), () => mat);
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
  const out = { n: 0, lost: 0, hn: 0, hlost: 0, floor: Infinity, reach: new Map<string, number>() };
  const bones = (n: string): Bone => model.getObjectByName(n) as Bone;
  const mixer = new AnimationMixer(model);
  const v = new Vector3();
  for (const name of names) {
    const clip = lifted(clips.find((a) => a.name === name)!, k);
    const act = mixer.clipAction(clip).play();
    for (let i = 0; i < 6; i++) {
      act.time = (clip.duration * i) / 6;
      mixer.update(0);
      torso.quaternion.multiply(lean.setFromEuler(new Euler(shape.hunch + (live ? LIST * 0.7 : 0), 0, live ? LIST * 0.4 : 0)));
      if (live) bones('Head').quaternion.multiply(lean.setFromEuler(new Euler(0.28 + cfg.limp * 0.06, 0, TILT)));
      if (live && (name === 'Walk' || name === 'Idle')) bones('UpperArmL').quaternion.multiply(lean.setFromEuler(new Euler(-1.1, 0.8, -0.8)));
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
      for (const t of live ? trims : []) {
        const pos = t.geometry.getAttribute('position');
        let far = out.reach.get(t.name) ?? 0;
        for (let n = 0; n < pos.count; n++) far = Math.max(far, outside(boxes, to(v.fromBufferAttribute(pos, n).applyMatrix4(t.matrixWorld)), pad));
        out.reach.set(t.name, far);
      }
    }
    act.stop();
    mixer.uncacheAction(clip);
  }
  return { body: out.lost / out.n, head: out.hlost / Math.max(1, out.hn), trim: out.reach, floor: out.floor };
}

const worst = (kind: number, names: string[], live = false): Measure => {
  const rows = [0, 1, 2].map((b) => measure(kind, b, names, KINDS[kind].shape, live));
  const trim = new Map<string, number>();
  for (const r of rows) for (const [k, d] of r.trim) trim.set(k, Math.max(d, trim.get(k) ?? 0));
  return { body: Math.max(...rows.map((r) => r.body)), head: Math.max(...rows.map((r) => r.head)), trim, floor: Math.min(...rows.map((r) => r.floor)) };
};

// How far a drawn piece is from the hit boxes a shot is tested against, the worst case being what a player aims at.
const MOST_OUTSIDE = 0.2;
// The staff is held out in front of the caster, and the boss's head itself leaves its box in the strike, taking the horns with it.
const ALLOWED: Record<string, number> = { '3|LowerArmR|trim': 0.4, '3|LowerArmR|glow': 0.4, '4|Head|trim': 0.3 };
const reachOk = (kind: number, trim: Map<string, number>): string | null => {
  for (const [name, d] of trim) if (d > (ALLOWED[`${kind}|${name}`] ?? MOST_OUTSIDE)) return `${name} reaches ${d.toFixed(2)} m outside the boxes`;
  return null;
};

for (const [kind, spec] of FOES.entries()) {
  test(`${spec.name}: body and head stay in the hit boxes walking, and in all of the clips, on all three bodies`, () => {
    const walk = worst(kind, crawls(kind) ? ['Crawl'] : WALKING);
    if (process.env.FOEKIT_REPORT) console.log(spec.name, 'walk', JSON.stringify({ ...walk, trim: [...walk.trim] }));
    assert.ok(walk.body < WALK_BODY, `${(walk.body * 100).toFixed(1)}% of the body is outside every box walking`);
    assert.ok(walk.head < WALK_HEAD, `${(walk.head * 100).toFixed(1)}% of the head is outside the head box walking`);
    if (!crawls(kind)) assert.ok(walk.floor > -0.12 && walk.floor < 0.12, `feet stand ${walk.floor.toFixed(2)} off the floor`);
    assert.equal(reachOk(kind, worst(kind, crawls(kind) ? ['Crawl'] : WALKING, true).trim), null);
    if (crawls(kind)) return;
    const all = worst(kind, ALL);
    if (process.env.FOEKIT_REPORT) console.log(spec.name, 'all', JSON.stringify({ ...all, trim: [...all.trim] }));
    assert.ok(all.body < ALL_BODY, `${(all.body * 100).toFixed(1)}% of the body is outside every box over every clip`);
    assert.ok(all.head < ALL_HEAD, `${(all.head * 100).toFixed(1)}% of the head is outside the head box over every clip`);
    assert.equal(reachOk(kind, worst(kind, ALIVE, true).trim), null);
  });
}

test('what is built on each kind stays within a triangle budget', () => {
  for (const [kind, spec] of FOES.entries()) {
    for (const body of [0, 1, 2]) {
      const n = triangles(piecesOf(kind, body));
      assert.ok(n > 40, `${spec.name} carries almost nothing (${n})`);
      assert.ok(n < TRIM_BUDGET, `${spec.name} carries ${n} triangles`);
    }
  }
});

test('every piece is on a bone the bodies have, and has no broken triangle', () => {
  const names = new Set<string>();
  people[0].scene.traverse((o) => names.add(o.name));
  for (const [kind] of FOES.entries()) {
    for (const p of piecesOf(kind, 0)) {
      assert.ok(names.has(p.bone), `${p.bone} is not a bone`);
      const pos = geometryOf(p).getAttribute('position');
      for (let i = 0; i < pos.array.length; i++) assert.ok(Number.isFinite(pos.array[i]), `${p.bone} has a broken vertex`);
    }
  }
});

test('every variant of every kind is dyed within range, differs from the next, and is wounded in places and dirty only below the knee', () => {
  const blood = BLOODS.map((c) => [c.r, c.g, c.b].map((v) => Math.round(v * 255)));
  for (const [b, p] of people.entries()) {
    const mesh = p.scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
    p.scene.updateMatrixWorld(true);
    const body = sortColours(mesh);
    let ymax = 0;
    for (let i = 1; i < body.rest.length; i += 3) ymax = Math.max(ymax, body.rest[i]);
    assert.ok(ymax > 1.5 && ymax < 2.1, `body ${b} is ${ymax} tall, not in metres`);
    for (const [kind, cfg] of KINDS.entries()) {
      const seen = new Set<string>();
      for (let v = 0; v < cfg.variants; v++) {
        const bytes = colourise(body, cfg.palette, v, kind * 17 + b);
        assert.equal(bytes.length, body.base.length);
        let sum = 0;
        let hit = 0;
        let live = 0;
        for (let i = 0; i < body.stuff.length; i++) {
          sum += bytes[i * 4] + bytes[i * 4 + 1] * 3 + bytes[i * 4 + 2] * 7;
          const [x, y, z] = [body.rest[i * 3], body.rest[i * 3 + 1], body.rest[i * 3 + 2]];
          if (body.stuff[i] === 3 && y > MUD) assert.deepEqual([...bytes.subarray(i * 4, i * 4 + 3)], [...body.base.subarray(i * 4, i * 4 + 3)], 'grime above the knee');
          if (body.stuff[i] === 3 || body.stuff[i] === 1) continue;
          live++;
          if (!woundAt(x, y, z, kind * 17 + b, v)) continue;
          hit++;
          if (y > MUD) assert.ok(blood.some((c) => c.every((n, k) => n === bytes[i * 4 + k])), 'a wound is not blood coloured');
        }
        const share = hit / live;
        assert.ok(share > 0.02 && share < 0.15, `${FOES[kind].name} body ${b} variant ${v} is ${(share * 100).toFixed(1)}% wounds`);
        seen.add(String(sum));
      }
      assert.equal(seen.size, cfg.variants, `${FOES[kind].name}'s variants look alike`);
    }
  }
});

test('the arms are as long as the shape says, and the shoulders do not shear them', () => {
  const dist = (m: Object3D, a: string, b: string): number => m.getObjectByName(a)!.getWorldPosition(new Vector3()).distanceTo(m.getObjectByName(b)!.getWorldPosition(new Vector3()));
  for (const [kind, cfg] of KINDS.entries()) {
    for (const [bi, p] of people.entries()) {
      const rest = clone(p.scene);
      rest.updateMatrixWorld(true);
      const m = clone(p.scene);
      shapeModel(m, cfg.shape);
      m.updateMatrixWorld(true);
      for (const s of ['L', 'R']) {
        for (const [a, b] of [[`UpperArm${s}`, `LowerArm${s}`], [`LowerArm${s}`, `Wrist${s}`]]) {
          const ratio = dist(m, a, b) / dist(rest, a, b);
          assert.ok(Math.abs(ratio / cfg.shape.arms - 1) < 0.03, `${FOES[kind].name} body ${bi} ${a} is ${ratio.toFixed(2)} long, not ${cfg.shape.arms}`);
        }
        const bone = m.getObjectByName(`UpperArm${s}`) as Bone;
        const e = bone.matrixWorld.elements;
        const [cx, cy, cz] = [new Vector3(e[0], e[1], e[2]), new Vector3(e[4], e[5], e[6]), new Vector3(e[8], e[9], e[10])];
        assert.ok(Math.abs(cx.dot(cy)) / (cx.length() * cy.length()) < 0.05 && Math.abs(cy.dot(cz)) / (cy.length() * cz.length()) < 0.05, `${FOES[kind].name} body ${bi} arm is sheared`);
        assert.ok(Math.abs(cx.length() / cz.length() - 1) < 0.02, `${FOES[kind].name} body ${bi} arm is thicker one way`);
      }
    }
  }
});

test('the leg solver still reaches the feet of a shaped body, so that the shin it drives is the shin that is drawn', () => {
  for (const [kind, cfg] of KINDS.entries()) {
    const m = clone(people[kind % 3].scene);
    shapeModel(m, cfg.shape);
    m.updateMatrixWorld(true);
    const solver = new LegSolver(m);
    const gap = (): number[] => ['L', 'R'].map((s) => {
      const shin = m.getObjectByName(`LowerLeg${s}`)!;
      const foot = m.getObjectByName(`Foot${s}`)!;
      return shin.getWorldPosition(new Vector3()).distanceTo(foot.getWorldPosition(new Vector3()));
    });
    const rest = gap();
    solver.solve(undefined, { phase: 0.3, run: 0, weight: 1, drag: 0 });
    m.updateMatrixWorld(true);
    const after = gap();
    for (const i of [0, 1]) assert.ok(Math.abs(after[i] - rest[i]) < 0.02, `${FOES[kind].name}: the shin is ${after[i].toFixed(3)} from its foot, was ${rest[i].toFixed(3)}`);
  }
});

test('a room draws every foe with four materials', () => {
  assert.equal(new FoeMaterials(1).all.length, 4);
  assert.equal(new FoeMaterials(0.35).all.length, 4);
});

test('the boxes a shot is tested against are the ones this drawing was fitted to', () => {
  for (const [file, hash] of Object.entries(SOURCES)) {
    const text = readFileSync(new URL(`../src/survival/${file}`, import.meta.url));
    assert.equal(createHash('sha256').update(text).digest('hex'), hash, `${file} changed: the hit boxes are not for the drawing to move`);
  }
});

test('a crawler sinks no further into the ground than it did before it had a shape', () => {
  for (const kind of [KIND_SKITTER, KIND_CRAWLER]) {
    const plain = measure(kind, 0, ['Crawl'], { head: 0.86, torso: 1, arms: 1, hunch: 0 });
    const shaped = measure(kind, 0, ['Crawl']);
    assert.ok(shaped.floor > plain.floor - 0.05, `${FOES[kind].name} sinks ${shaped.floor.toFixed(2)} against ${plain.floor.toFixed(2)}`);
  }
});
