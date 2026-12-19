import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Scene, Vector3, type InstancedMesh, type MeshLambertMaterial } from 'three';
import { SHOT_ANGLE } from '../src/combat.ts';
import { BOTS_OFF, SIM_DT } from '../src/consts.ts';
import { rayEntity } from '../src/hitbox.ts';
import { Host } from '../src/host.ts';
import type { ViewEnt } from '../src/interp.ts';
import { worldOf } from '../src/maps.ts';
import { IDLE_INPUT, LocalPlayer } from '../src/player.ts';
import { CharRenderer } from '../src/render/chars.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

const view = (over: Partial<ViewEnt>): ViewEnt => ({
  slot: 0, name: 'A', bot: false, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speed: 0, phase: 0, alive: true, watching: false, scoped: false, crouch: false, ground: true,
  protect: false, reloading: false, hp: 100, weapon: 0, kills: 0, deaths: 0, lastShotAt: -1e9, meleeAt: -1e9, swings: 0, ...over,
});

const POSES: Array<[string, Partial<ViewEnt>]> = [
  ['standing', {}],
  ['turned and looking up', { yaw: 2.1, pitch: 0.7 }],
  ['sprinting', { speed: 8.2, yaw: 0.8, phase: 0.9 }],
  ['sprinting, other foot', { speed: 8.2, yaw: 0.8, phase: 4.3 }],
  ['crouching', { crouch: true, yaw: -1.2 }],
  ['sliding', { crouch: true, speed: 10 }],
  ['jumping', { ground: false, speed: 5.6, yaw: 3 }],
];

// What is drawn, as plain meshes, without the gun and arms: those do not count as a hit.
function drawn(pose: Partial<ViewEnt>): { meshes: Mesh[]; chars: CharRenderer } {
  const scene = new Scene();
  const chars = new CharRenderer(scene);
  const v = view(pose);
  for (let i = 0; i < 90; i++) chars.update([v], i * 16, 1 / 60, { x: 0, y: 0, z: 9 }, () => ({ r: 1, g: 1, b: 1, toArray: (a: number[], at: number) => a.fill(1, at, at + 3) }) as never);
  const parts = (chars as unknown as { parts: Array<{ mesh: InstancedMesh; where: string }> }).parts.filter((p) => p.where !== 'aim' && p.where !== 'antenna');
  const meshes = parts.map((p) => {
    const m = new Mesh(p.mesh.geometry, new MeshBasicMaterial({ side: DoubleSide }) as unknown as MeshLambertMaterial);
    const at = new Matrix4();
    p.mesh.getMatrixAt(0, at);
    m.matrixAutoUpdate = false;
    m.matrix.copy(at);
    m.matrixWorld.copy(at);
    return m;
  });
  return { meshes, chars };
}

for (const [name, pose] of POSES) {
  test(`the hitbox is the drawn body: ${name}`, () => {
    const { meshes, chars } = drawn(pose);
    const v = { ...view(pose), ...chars.stance(0) };
    const ray = new Raycaster();
    const rnd = mulberry32(7);
    let both = 0;
    let model = 0;
    let box = 0;
    let far = 0;
    for (let i = 0; i < 6000; i++) {
      const a = rnd() * Math.PI * 2;
      const from = new Vector3(Math.sin(a) * 8, 1.6, Math.cos(a) * 8);
      const to = new Vector3((rnd() - 0.5) * 2.4, rnd() * 2.2, (rnd() - 0.5) * 2.4);
      const d = to.sub(from).normalize();
      ray.set(from, d);
      const seen = ray.intersectObjects(meshes, false).length > 0;
      const hit = rayEntity(from.x, from.y, from.z, d.x, d.y, d.z, v) !== null;
      if (seen) model++;
      if (hit) box++;
      if (seen && hit) both++;
      if (hit && !seen) {
        // A hit off the model may only graze it: the same ray moved 12 cm some way must touch it.
        const right = new Vector3().crossVectors(d, new Vector3(0, 1, 0)).normalize();
        const up = new Vector3().crossVectors(right, d);
        const near = Array.from({ length: 12 }, (_, k) => k * (Math.PI / 6)).some((t) => {
          ray.set(from.clone().addScaledVector(right, Math.cos(t) * 0.12).addScaledVector(up, Math.sin(t) * 0.12), d);
          return ray.intersectObjects(meshes, false).length > 0;
        });
        if (!near) far++;
      }
    }
    const info = `${name}: drawn ${model}, hitbox ${box}, both ${both}, off by more than 12 cm ${far}`;
    console.log(info);
    assert.ok(model > 300, info);
    assert.ok(both / model > 0.88, info);
    assert.ok(both / box > 0.78, info);
    assert.ok(far / box < 0.04, info);
  });
}

function duel(): { h: Host; shoot: (aimX: number, at: number, n: number) => boolean; b: { x: number } } {
  const h = new Host(worldOf(0), { rnd: mulberry32(3), bots: BOTS_OFF });
  for (const id of ['a', 'b']) {
    h.addHuman(id, id);
    h.handleState(id, { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: 0, sh: [] });
  }
  const a = h.byPeer('a')!;
  const b = h.byPeer('b')!;
  Object.assign(a.body, { x: 28, y: 0, z: 9 });
  Object.assign(b.body, { x: 28, y: 0, z: 19 });
  a.hist = [];
  b.hist = [];
  a.protectUntil = b.protectUntil = 0;
  const shoot = (aimX: number, at: number, n: number): boolean => {
    const before = b.hp;
    h.handleState('a', {
      n, p: [2800, 0, 900, 0, 0], f: 4, w: 0, rc: a.rc,
      sh: [{ n, w: 0, o: [2800, 162, 900], yaw: Math.round(Math.atan2(-(aimX - 28), -10) * SHOT_ANGLE), pitch: Math.round(Math.atan2(-0.5, 10) * SHOT_ANGLE), seed: 1, at: Math.round(at) }],
    });
    return b.hp < before;
  };
  return { h, shoot, b: b.body };
}

test('a shot beside somebody misses', () => {
  const { h, shoot } = duel();
  h.buildSnapshot();
  assert.ok(shoot(28, h.t, 1));
  for (const off of [0.45, 0.6, 1, 1.8]) {
    h.t += 200;
    assert.ok(!shoot(28 + off, h.t, Math.round(off * 100)), `${off} m to the side`);
    h.t += 200;
    assert.ok(!shoot(28 - off, h.t, 1000 + Math.round(off * 100)), `${off} m to the other side`);
  }
});

test('with a slow connection a shot hits where the target was drawn, and nowhere else on their path', () => {
  const run = (aimAt: 'seen' | 'now' | 'before'): boolean => {
    const { h, shoot, b } = duel();
    b.x = 25;
    const path: Array<{ t: number; x: number }> = [];
    for (let i = 0; i < 60; i++) {
      b.x += 6 * SIM_DT;
      h.step(SIM_DT);
      if (i % 3 === 0) {
        h.buildSnapshot();
        path.push({ t: h.t, x: b.x });
      }
    }
    // 200 ms of ping and the 100 ms the picture runs behind.
    const seen = h.t - 300;
    const at = path.find((p) => p.t >= seen)!;
    const x = aimAt === 'seen' ? at.x : aimAt === 'now' ? b.x : at.x - 1;
    return shoot(x, at.t, 1);
  };
  assert.ok(run('seen'));
  assert.ok(!run('now'));
  assert.ok(!run('before'));
});

test('a claimed moment far in the past is not believed', () => {
  const { h, shoot, b } = duel();
  for (let i = 0; i < 60; i++) {
    b.x += 6 * SIM_DT;
    h.step(SIM_DT);
    if (i % 3 === 0) h.buildSnapshot();
  }
  assert.ok(!shoot(28, 0, 1));
});

test('recoil climbs through a burst, can be pulled down, and settles where the aim was', () => {
  const w = worldOf(0);
  const run = (pull: number): { climb: number; left: number } => {
    const p = new LocalPlayer();
    const s = w.spawns[0];
    p.place(s.x, s.y, s.z, 0, 1);
    p.alive = true;
    const rnd = mulberry32(5);
    let t = 1000;
    for (let i = 0; i < 60; i++, t += 1000 / 60) {
      p.look(0, -pull);
      p.step(w, { ...IDLE_INPUT, fire: true }, t, 1 / 60, rnd);
    }
    const climb = (p.viewPitch() * 180) / Math.PI;
    for (let i = 0; i < 90; i++, t += 1000 / 60) p.step(w, IDLE_INPUT, t, 1 / 60, rnd);
    return { climb, left: (p.viewPitch() * 180) / Math.PI };
  };
  const loose = run(0);
  assert.ok(loose.climb > 3 && loose.climb < 9, `${loose.climb}`);
  assert.ok(Math.abs(loose.left) < 0.2, `${loose.left}`);
  const held = run(0.0016);
  assert.ok(held.climb < loose.climb - 3, `${held.climb}`);
  assert.ok(held.left > -2, `${held.left}`);
});
