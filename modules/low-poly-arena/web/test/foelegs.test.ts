import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { AnimationMixer, Matrix4, Quaternion, Vector3, type AnimationClip, type Bone, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lifted, ZOMBIE_HIPS, type Clip } from '../src/render/foeplan.ts';
import { cycleOf, LegSolver } from '../src/render/foelegs.ts';

interface Loaded { scene: Object3D; animations: AnimationClip[] }
const load = (file: string): Promise<Loaded> => {
  const bytes = readFileSync(new URL(`../assets/models/${file}`, import.meta.url));
  return new Promise((ok, bad) => new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '', ok as never, bad));
};
const clips = (await load('clips.glb')).animations;
const bodies = await Promise.all(['people-a.glb', 'people-b.glb', 'people-c.glb'].map(load));

// The clips the foes play on two legs; the crawl and the fall lay the legs out on purpose.
const UPRIGHT: Clip[] = ['Idle', 'Walk', 'Run', 'Idle_Attack', 'Run_Attack', 'Punch', 'HitReact'];
const LAID: Clip[] = ['Crawl', 'Death'];
const FRAMES = 16;
const RAW = process.env.RAW === '1';
const DEG = 180 / Math.PI;

interface Sample { clip: string; frame: number; thigh: number; bend: number; kneeAhead: number; footDrop: number; stride: number; gap: number; floor: number; hips: number }

// Every upright clip on every body over a full cycle, the legs measured in the model's own frame: +z ahead, +y up.
function sample(names: Clip[], tidy: (solver: LegSolver) => void): Sample[] {
  const out: Sample[] = [];
  for (const { scene } of bodies) {
    scene.updateMatrixWorld(true);
    const k = scene.getObjectByName('Body')!.getWorldPosition(new Vector3()).y / ZOMBIE_HIPS;
    const solver = new LegSolver(scene);
    const mixer = new AnimationMixer(scene);
    const at = (n: string): Vector3 => scene.getObjectByName(n)!.getWorldPosition(new Vector3());
    for (const name of names) {
      const clip = lifted(clips.find((a) => a.name === name)!, k);
      const act = mixer.clipAction(clip).play();
      for (let i = 0; i < FRAMES; i++) {
        solver.release();
        act.time = (clip.duration * i) / FRAMES;
        mixer.update(0);
        scene.updateMatrixWorld(true);
        if (!RAW) tidy(solver);
        scene.updateMatrixWorld(true);
        for (const s of ['L', 'R']) {
          const h = at(`UpperLeg${s}`);
          const kn = at(`LowerLeg${s}`);
          const shin = scene.getObjectByName(`LowerLeg${s}`) as Bone;
          const len = kn.distanceTo(at(`Foot${s}`));
          const ankle = kn.clone().addScaledVector(new Vector3(0, 1, 0).applyQuaternion(shin.getWorldQuaternion(new Quaternion())), len);
          const foot = at(`Foot${s}`);
          const thigh = kn.clone().sub(h).normalize();
          const calf = ankle.clone().sub(kn).normalize();
          const line = ankle.clone().sub(h);
          const t = Math.min(1, Math.max(0, kn.clone().sub(h).dot(line) / line.lengthSq()));
          const off = kn.clone().sub(h.clone().addScaledVector(line, t));
          out.push({
            clip: name, frame: i, thigh: Math.atan2(thigh.z, -thigh.y) * DEG, bend: Math.acos(Math.min(1, Math.max(-1, thigh.dot(calf)))) * DEG,
            kneeAhead: off.z, footDrop: h.y - ankle.y, stride: ankle.z - h.z, gap: ankle.distanceTo(foot), floor: Math.min(foot.y, ankle.y), hips: at('Body').y,
          });
        }
      }
      act.stop();
      mixer.uncacheAction(clip);
    }
  }
  return out;
}
let rows = sample(UPRIGHT, (s) => s.solve());
const worst = (pick: (s: Sample) => number, bad: (v: number) => boolean): string => {
  const hit = rows.filter((r) => bad(pick(r))).sort((a, b) => Math.abs(pick(b)) - Math.abs(pick(a)))[0];
  return hit ? `${hit.clip} frame ${hit.frame} = ${pick(hit).toFixed(2)}` : '';
};

test('a thigh never swings further than a person walking fast would swing it', () => {
  assert.equal(worst((r) => r.thigh, (v) => v > 80 || v < -40), '');
});
test('a knee only bends forward, and never folds the leg right up', () => {
  assert.equal(worst((r) => r.bend, (v) => v > 110), '');
  assert.equal(worst((r) => r.kneeAhead, (v) => v < -0.01), '');
});
test('a foot stays well below the hip and under the body', () => {
  assert.equal(worst((r) => r.footDrop, (v) => v < 0.55), '');
  assert.equal(worst((r) => r.stride, (v) => Math.abs(v) > 0.7), '');
});
test('the shin reaches the foot, so the foot is not dragged off the leg', () => {
  assert.equal(worst((r) => r.gap, (v) => v > 0.03), '');
});
test('no foot sinks through the ground, and the hips keep to a height a leg can hold', () => {
  assert.equal(worst((r) => r.floor, (v) => v < -0.03), '');
  assert.equal(worst((r) => r.hips, (v) => v > 1.1), '');
});

test('a crawler or a body on the ground keeps its feet on the ends of its shins', () => {
  rows = sample(LAID, (s) => s.attach());
  assert.equal(worst((r) => r.gap, (v) => v > 0.03), '');
});

const GAITS: Array<[string, number, number]> = [['walk', 0, 0], ['dragged walk', 0, 1], ['run', 1, 0]];
test('walking and running, the legs really stride: each foot plants, leaves the ground and passes the other', () => {
  for (const [name, run, drag] of GAITS) {
    const { scene } = bodies[0];
    const solver = new LegSolver(scene);
    const mixer = new AnimationMixer(scene);
    const clip = clips.find((a) => a.name === (run ? 'Run' : 'Walk'))!;
    const act = mixer.clipAction(clip).play();
    const ankle = (s: string): Vector3 => scene.getObjectByName(`Foot${s}`)!.getWorldPosition(new Vector3());
    const N = 120;
    const path: Vector3[][] = [];
    const hips: number[] = [];
    for (let i = 0; i < N; i++) {
      solver.release();
      act.time = (clip.duration * i) / N;
      mixer.update(0);
      solver.solve(undefined, { phase: i / N, run, weight: 1, drag });
      scene.updateMatrixWorld(true);
      path.push([ankle('L'), ankle('R')]);
      hips.push(scene.getObjectByName('Body')!.getWorldPosition(new Vector3()).y);
    }
    for (const leg of [0, 1]) {
      const z = path.map((p) => p[leg].z);
      const y = path.map((p) => p[leg].y);
      const low = Math.min(...y);
      assert.ok(Math.max(...hips) - Math.min(...hips) < 0.16 * solver.length, `${name}: the hips bob ${(Math.max(...hips) - Math.min(...hips)).toFixed(2)}`);
      assert.ok(Math.max(...z) - Math.min(...z) > 0.35 * solver.length, `${name} leg ${leg} goes ${(Math.max(...z) - Math.min(...z)).toFixed(2)}`);
      assert.ok(Math.max(...y) - low > 0.02, `${name} leg ${leg} leaves the ground`);
      // While it is down, the foot goes back exactly as fast as the body goes on.
      const speed = cycleOf(run) * solver.length;
      for (let i = 1; i < N; i++) if (y[i] - low < 1e-6 && y[i - 1] - low < 1e-6) assert.ok(Math.abs((z[i - 1] - z[i]) * N - speed) < speed * 0.03, `${name} leg ${leg} slides at ${i}: ${((z[i - 1] - z[i]) * N).toFixed(2)} for ${speed.toFixed(2)}`);
    }
    assert.ok(path.some((p) => p[0].z > p[1].z + 0.1) && path.some((p) => p[1].z > p[0].z + 0.1), `${name}: the feet pass each other`);
    act.stop();
    mixer.uncacheAction(clip);
  }
});

test('a crawler drags its legs along the ground instead of holding them out in the air', () => {
  rows = sample(['Crawl'], (s) => s.drag());
  assert.equal(worst((r) => r.gap, (v) => v > 0.03), '');
  assert.equal(worst((r) => r.floor, (v) => v > 0.2 || v < -0.03), '');
  assert.equal(worst((r) => r.stride, (v) => v > 0), '');
});
