import test from 'node:test';
import assert from 'node:assert/strict';
import { newBody, overlapping, stepBody, type Body, type MoveInput } from '../src/physics.ts';
import { raycastWorld, lineOfSight } from '../src/combat.ts';
import { rayBox } from '../src/rays.ts';
import { MAX_SPEED, MOVE_STEPS, SIM_DT, SPRINT, STAND_H } from '../src/consts.ts';
import { worldOf } from '../src/maps.ts';
import { buildWorld, type World } from '../src/world.ts';

const idle: MoveInput = { fwd: 0, side: 0, yaw: 0, jump: false, sprint: false, crouch: false };
const run = (w: World, b: Body, inp: Partial<MoveInput>, secs: number): void => {
  for (let i = 0; i < secs / SIM_DT; i++) stepBody(w, b, { ...idle, ...inp }, SIM_DT);
};

// yaw 0 faces -z; yaw -PI/2 faces +x.
const FACE_X = -Math.PI / 2;
const FACE_Z_POS = Math.PI;

function flat(): World {
  return {
    ...buildWorld(), boxes: [], ramps: [], spawns: [], pickups: [],
    query: () => [], queryRay: () => [],
  };
}

function withBoxes(boxes: World['boxes']): World {
  return { ...flat(), boxes, query: () => boxes, queryRay: () => boxes };
}

test('a falling body lands on the floor and stays there', () => {
  const w = flat();
  const b = newBody(0, 5, 0);
  b.onGround = false;
  run(w, b, {}, 2);
  assert.equal(b.y, 0);
  assert.ok(b.onGround);
});

test('walking speed matches the constants and sprint is faster', () => {
  const w = flat();
  const a = newBody(0, 0, 0);
  run(w, a, { fwd: 1 }, 2);
  const s = newBody(0, 0, 0);
  run(w, s, { fwd: 1, sprint: true }, 2);
  assert.ok(Math.abs(a.z) > 9 && Math.abs(a.z) < 11.5, `walk ${a.z}`);
  assert.ok(Math.abs(s.z) > Math.abs(a.z) * 1.3);
  assert.ok(Math.hypot(s.vx, s.vz) <= SPRINT + 1e-6);
});

test('diagonal movement is not faster than straight', () => {
  const w = flat();
  const b = newBody(0, 0, 0);
  run(w, b, { fwd: 1, side: 1 }, 1);
  assert.ok(Math.hypot(b.vx, b.vz) <= 5.61);
});

test('a wall stops the body and never lets it tunnel at full speed', () => {
  const w = withBoxes([{ x0: 5, x1: 5.2, z0: -10, z1: 10, y0: 0, y1: 3, color: 0 }]);
  const b = newBody(0, 0, 0);
  run(w, b, { fwd: 1, sprint: true, yaw: FACE_X }, 3);
  assert.ok(b.x < 5, `x ${b.x}`);
  assert.ok(b.x > 4.2);
  assert.ok(!overlapping(w, b.x, b.y, b.z, STAND_H));
});

test('a low ledge is stepped onto, a high one is not', () => {
  const low = withBoxes([{ x0: 2, x1: 30, z0: -3, z1: 3, y0: 0, y1: 0.45, color: 0 }]);
  const b = newBody(0, 0, 0);
  run(low, b, { fwd: 1, yaw: FACE_X }, 1.5);
  assert.ok(b.x > 3, `x ${b.x}`);
  assert.ok(Math.abs(b.y - 0.45) < 1e-6);
  const high = withBoxes([{ x0: 2, x1: 30, z0: -3, z1: 3, y0: 0, y1: 0.9, color: 0 }]);
  const c = newBody(0, 0, 0);
  run(high, c, { fwd: 1, yaw: FACE_X }, 1.5);
  assert.ok(c.x < 2);
  assert.equal(c.y, 0);
});

test('a jump clears a 1 m crate, and a ledge within reach is climbed, but a 2.6 m container is not', () => {
  const over = (top: number): Body => {
    const w = withBoxes([{ x0: 2, x1: 30, z0: -3, z1: 3, y0: 0, y1: top, color: 0 }]);
    const b = newBody(0, 0, 0);
    for (let i = 0; i < 200; i++) stepBody(w, b, { ...idle, fwd: 1, yaw: FACE_X, jump: b.x > 0.9 }, SIM_DT);
    assert.ok(!overlapping(w, b.x, b.y, b.z, STAND_H), `inside the wall at ${b.x} ${b.y}`);
    return b;
  };
  for (const top of [1, 1.4, 2.2]) {
    const b = over(top);
    assert.ok(b.x > 2.2 && b.y >= top - 0.01, `${top}: ${b.x} ${b.y}`);
  }
  assert.ok(over(2.6).x < 2, 'too high');
});

test('a ledge with no room on top is not climbed', () => {
  const w = withBoxes([{ x0: 2, x1: 30, z0: -3, z1: 3, y0: 0, y1: 1.4, color: 0 }, { x0: 2, x1: 30, z0: -3, z1: 3, y0: 2.2, y1: 3, color: 0 }]);
  const b = newBody(0, 0, 0);
  run(w, b, { fwd: 1, yaw: FACE_X, jump: true }, 2);
  assert.ok(b.x < 2);
});

test('crouching at a sprint slides faster than a sprint, then runs out, and cannot be chained at once', () => {
  const w = flat();
  const b = newBody(0, 0, 0);
  run(w, b, { fwd: 1, sprint: true }, 1);
  assert.ok(stepBody(w, b, { ...idle, fwd: 1, sprint: true, crouch: true }, SIM_DT).slid);
  assert.ok(b.sliding && b.crouch && Math.hypot(b.vx, b.vz) > SPRINT);
  run(w, b, { fwd: 1, sprint: true, crouch: true }, 1.5);
  assert.ok(!b.sliding && Math.hypot(b.vx, b.vz) < SPRINT / 2);
  const c = newBody(0, 0, 0);
  run(w, c, { fwd: 1, sprint: true }, 1);
  run(w, c, { fwd: 1, sprint: true, crouch: true }, 0.1);
  run(w, c, { fwd: 1, sprint: true }, 0.1);
  assert.ok(!stepBody(w, c, { ...idle, fwd: 1, sprint: true, crouch: true }, SIM_DT).slid);
});

test('crouching at a walk does not slide', () => {
  const w = flat();
  const b = newBody(0, 0, 0);
  run(w, b, { fwd: 1 }, 1);
  assert.ok(!stepBody(w, b, { ...idle, fwd: 1, crouch: true }, SIM_DT).slid);
});

test('a jump just after an edge and just before landing both count', () => {
  const w = withBoxes([{ x0: -5, x1: 1, z0: -3, z1: 3, y0: 0, y1: 3, color: 0 }]);
  const late = (wait: number): boolean => {
    const b = newBody(0, 3, 0);
    while (b.onGround) stepBody(w, b, { ...idle, fwd: 1, yaw: FACE_X }, SIM_DT);
    run(w, b, { fwd: 1, yaw: FACE_X }, wait);
    return stepBody(w, b, { ...idle, jump: true }, SIM_DT).jumped;
  };
  assert.ok(late(0.05));
  assert.ok(!late(0.2));
  const b = newBody(10, 0.3, 0);
  b.onGround = false;
  b.vy = -5;
  stepBody(w, b, { ...idle, jump: true }, SIM_DT);
  let jumped = false;
  for (let i = 0; i < 10; i++) jumped ||= stepBody(w, b, idle, SIM_DT).jumped;
  assert.ok(jumped, 'the early press is kept');
});

test('speed is kept through a jump with the keys released', () => {
  const w = flat();
  const b = newBody(0, 0, 0);
  run(w, b, { fwd: 1, sprint: true }, 1);
  stepBody(w, b, { ...idle, jump: true }, SIM_DT);
  const before = Math.hypot(b.vx, b.vz);
  run(w, b, {}, 0.3);
  assert.ok(!b.onGround && Math.hypot(b.vx, b.vz) > before - 1e-6 && before > 6);
});

test('mashing jump, slide and sprint never builds speed past the cap', () => {
  const w = flat();
  const b = newBody(0, 0, 0);
  let top = 0;
  for (let i = 0; i < 1200; i++) {
    stepBody(w, b, { ...idle, fwd: 1, side: i % 80 < 40 ? 1 : -1, sprint: true, jump: i % 3 === 0, crouch: i % 100 > 60, yaw: i * 0.01 }, SIM_DT);
    top = Math.max(top, Math.hypot(b.vx, b.vz));
  }
  assert.ok(top <= MAX_SPEED + 1e-6, `top speed ${top}`);
});

test('a crouched body fits under a low ceiling and stands up only when there is room', () => {
  const w = withBoxes([{ x0: 2, x1: 8, z0: -3, z1: 3, y0: 1.4, y1: 2, color: 0 }]);
  const b = newBody(0, 0, 0);
  run(w, b, { fwd: 1, yaw: FACE_X }, 1);
  assert.ok(b.x < 2, 'standing is blocked');
  const c = newBody(0, 0, 0);
  run(w, c, { fwd: 1, yaw: FACE_X, crouch: true }, 2);
  assert.ok(c.x > 3 && c.crouch);
  run(w, c, { crouch: false }, 0.5);
  assert.ok(c.crouch, 'stays crouched under the ceiling');
  run(w, c, { fwd: 1, yaw: FACE_X + Math.PI, crouch: false }, 4);
  assert.ok(!c.crouch);
});

test('the arena ramps lead from the floor to the upper level', () => {
  const w = buildWorld();
  for (const [yaw, sx, sz] of [[0, 0, 20], [Math.PI, 0, -20], [FACE_X + Math.PI, 20, 0], [FACE_X, -20, 0]] as const) {
    const b = newBody(sx, 0, sz);
    run(w, b, { fwd: 1, yaw }, 8);
    assert.ok(b.y > 3.0, `ramp from ${sx},${sz} ended at y=${b.y}`);
    assert.ok(b.onGround);
  }
});

test('walking down a ramp keeps the body on the ground', () => {
  const w = buildWorld();
  const b = newBody(0, 3.2, 6);
  run(w, b, { fwd: 1, yaw: FACE_Z_POS + Math.PI }, 0.01);
  let airborne = 0;
  for (let i = 0; i < 300; i++) {
    stepBody(w, b, { ...idle, fwd: 1, yaw: FACE_Z_POS }, SIM_DT);
    if (!b.onGround && b.y > 0.1) airborne++;
  }
  assert.ok(b.y < 0.5, `y ${b.y}`);
  assert.ok(airborne < 8, `airborne frames ${airborne}`);
});

test('every spawn and pickup is clear of geometry and supported', () => {
  const w = buildWorld();
  for (const s of w.spawns) {
    assert.ok(!overlapping(w, s.x, s.y, s.z, STAND_H), `spawn ${s.x},${s.z}`);
    const b = newBody(s.x, s.y, s.z);
    run(w, b, {}, 0.5);
    assert.ok(Math.abs(b.y - s.y) < 1e-6, `spawn ${s.x},${s.z} drops to ${b.y}`);
  }
  for (const p of w.pickups) {
    assert.ok(!overlapping(w, p.x, p.y + 0.05, p.z, 1), `pickup ${p.x},${p.z}`);
  }
});

test('rays hit boxes, the floor and respect distance', () => {
  const w = buildWorld();
  const hit = raycastWorld(w, 0, 1.5, 30, 0, 0, -1, 100);
  assert.ok(hit && hit.t > 0);
  const down = raycastWorld(w, 20, 5, 20, 0, -1, 0, 20);
  assert.ok(down && Math.abs(down.t - 5) < 1e-6 && down.ny === 1);
  assert.equal(raycastWorld(w, 0, 1.5, 30, 0, 0, 1, 100)?.t !== undefined, true);
  assert.equal(rayBox(0, 0, 0, 1, 0, 0, 2, -1, -1, 3, 1, 1), 2);
  assert.equal(rayBox(0, 0, 0, -1, 0, 0, 2, -1, -1, 3, 1, 1), Infinity);
});

test('cover blocks line of sight and open ground does not', () => {
  const w = buildWorld();
  assert.ok(lineOfSight(w, -28, 1.6, 9, -28, 1.6, 20));
  assert.ok(!lineOfSight(w, 15, 1.0, 0, 29, 1.0, 0));
  assert.ok(lineOfSight(w, 15, 1.7, 0, 29, 1.7, 0));
});

test('a key press moves the body at once and a release stops it', () => {
  const w = worldOf(0);
  const s = w.spawns[0];
  const b = newBody(s.x, s.y, s.z);
  const dt = SIM_DT / MOVE_STEPS;
  const still = { fwd: 0, side: 0, yaw: s.yaw, jump: false, sprint: false, crouch: false };
  let ms = 0;
  while (Math.hypot(b.vx, b.vz) < 5.5 && ms < 500) {
    stepBody(w, b, { ...still, fwd: 1 }, dt);
    ms += dt * 1000;
  }
  assert.ok(ms < 60, `full speed after ${ms.toFixed(0)} ms`);
  ms = 0;
  while (Math.hypot(b.vx, b.vz) > 0.05 && ms < 500) {
    stepBody(w, b, still, dt);
    ms += dt * 1000;
  }
  assert.ok(ms < 70, `stopped after ${ms.toFixed(0)} ms`);
});
