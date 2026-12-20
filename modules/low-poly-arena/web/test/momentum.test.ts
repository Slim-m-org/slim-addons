import test from 'node:test';
import assert from 'node:assert/strict';
import { BOTS_OFF, CHAIN_WINDOW, MAX_SPEED, MOVE_STEPS, SIM_DT, SLIDE_SPEED, SPRINT, WALK } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { newBody, stepBody, type Body, type MoveInput } from '../src/physics.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import type { World } from '../src/world.ts';
import { buildWorld, type Box } from '../src/world.ts';

const DT = SIM_DT / MOVE_STEPS;
const idle: MoveInput = { fwd: 0, side: 0, yaw: 0, jump: false, sprint: false, crouch: false };
const speed = (b: Body): number => Math.hypot(b.vx, b.vz);
const flat = (boxes: Box[] = []): World => ({ ...buildWorld(), boxes, ramps: [], spawns: [], pickups: [], query: () => boxes, queryRay: () => boxes });
const run = (w: World, b: Body, inp: Partial<MoveInput>, secs: number): void => {
  for (let i = 0; i < secs / DT; i++) stepBody(w, b, { ...idle, ...inp }, DT);
};
const sprinter = (w: World): Body => {
  const b = newBody(0, 0, 0);
  run(w, b, { fwd: 1, sprint: true }, 2);
  return b;
};
const timeTo = (w: World, b: Body, inp: Partial<MoveInput>, target: number): number => {
  for (let i = 0; i < 4 / DT; i++) {
    stepBody(w, b, { ...idle, ...inp }, DT);
    if (speed(b) >= target) return i * DT;
  }
  return Infinity;
};

test('a start is crisp but sprint builds over a moment', () => {
  const w = flat();
  assert.ok(timeTo(w, newBody(0, 0, 0), { fwd: 1, sprint: true }, WALK * 0.95) < 0.1, 'walking pace comes at once');
  const full = timeTo(w, newBody(0, 0, 0), { fwd: 1, sprint: true }, SPRINT * 0.97);
  assert.ok(full > 0.35 && full < 0.9, `sprint took ${full}`);
});

test('a stop is crisp even from a sprint', () => {
  const w = flat();
  const b = sprinter(w);
  let t = 0;
  while (speed(b) > 0.1 && t < 2) {
    stepBody(w, b, idle, DT);
    t += DT;
  }
  assert.ok(t < 0.2, `stopped in ${t}`);
});

test('landing keeps the speed of the jump and gives it up slowly', () => {
  const w = flat();
  const b = sprinter(w);
  run(w, b, { fwd: 1, sprint: true, crouch: true }, 0.3);
  stepBody(w, b, { ...idle, fwd: 1, sprint: true, jump: true }, DT);
  while (!b.onGround) stepBody(w, b, { ...idle, fwd: 1, sprint: true }, DT);
  const landed = speed(b);
  assert.ok(landed > SPRINT + 0.3, `landed at ${landed}`);
  run(w, b, { fwd: 1, sprint: true }, 0.1);
  assert.ok(speed(b) > landed - 0.8, `lost ${landed - speed(b)} in a tenth of a second`);
  run(w, b, { fwd: 1, sprint: true }, 2);
  assert.ok(Math.abs(speed(b) - SPRINT) < 0.01, 'and settles on sprint');
});

test('a slide carries a long way', () => {
  const w = flat();
  const b = sprinter(w);
  const z0 = b.z;
  let t = 0;
  do {
    stepBody(w, b, { ...idle, fwd: 1, sprint: true, crouch: true }, DT);
    t += DT;
  } while (b.sliding && t < 4);
  assert.ok(Math.abs(b.z - z0) > 8.5, `slid ${Math.abs(b.z - z0)} m`);
});

// Treads that fall toward +z along 40 m: heading +z is downhill and -z is uphill, at a slope of 0.4.
const surface = (z: number): number => 16 * (1 - (z + 40) / 40);
function hill(): World {
  const boxes: Box[] = [];
  for (let i = 0; i < 400; i++) boxes.push({ x0: -4, x1: 4, z0: -40 + i * 0.1, z1: -39.9 + i * 0.1, y0: 0, y1: surface(-40 + i * 0.1 + 0.05), color: 0 });
  return flat(boxes);
}

test('a slide gains speed going down a slope and loses it going up', () => {
  const w = hill();
  const slideFrom = (z: number, vz: number, yaw: number): number => {
    const b = newBody(0, surface(z) + 0.001, z);
    b.vz = vz;
    b.onGround = true;
    run(w, b, { fwd: 1, yaw, sprint: true }, 0.05);
    run(w, b, { fwd: 1, yaw, sprint: true, crouch: true }, 0.6);
    return speed(b);
  };
  const level = (): number => {
    const b = sprinter(flat());
    run(flat(), b, { fwd: 1, sprint: true, crouch: true }, 0.6);
    return speed(b);
  };
  const down = slideFrom(-36, 8.2, Math.PI);
  const up = slideFrom(-6, -8.2, 0);
  assert.ok(down > level() + 0.8, `down ${down}, level ${level()}`);
  assert.ok(up < level() - 1.5, `up ${up}, level ${level()}`);
});

// Slide, jump out of it, land and slide again after `gap` seconds.
function chain(gap: number, n: number): number[] {
  const w = flat();
  const b = sprinter(w);
  const starts: number[] = [];
  for (let k = 0; k < n; k++) {
    let i = 0;
    while (!b.sliding && i++ < 400) stepBody(w, b, { ...idle, fwd: 1, sprint: true, crouch: true }, DT);
    starts.push(speed(b));
    run(w, b, { fwd: 1, sprint: true, crouch: true }, 0.05);
    stepBody(w, b, { ...idle, fwd: 1, sprint: true, jump: true, crouch: true }, DT);
    while (!b.onGround) stepBody(w, b, { ...idle, fwd: 1, sprint: true }, DT);
    run(w, b, { fwd: 1, sprint: true }, gap);
  }
  return starts;
}

test('chained slide and jump rewards timing, up to a cap', () => {
  const quick = chain(0.04, 9);
  assert.ok(quick[3] > quick[0] + 0.5, `${quick}`);
  assert.ok(quick.every((v, i) => i === 0 || v >= quick[i - 1] - 0.05), `${quick}`);
  assert.ok(Math.max(...quick) <= MAX_SPEED + 1e-6 && Math.max(...quick) > SLIDE_SPEED + 1.5, `${quick}`);
  const late = chain(CHAIN_WINDOW + 0.2, 4);
  assert.ok(Math.max(...late) < SLIDE_SPEED + 0.6, `a late slide gets no chain: ${late}`);
});

test('keys bend a jump but cannot undo it', () => {
  const w = flat();
  const a = sprinter(w);
  stepBody(w, a, { ...idle, fwd: 1, sprint: true, jump: true }, DT);
  let reversed = false;
  while (!a.onGround) {
    stepBody(w, a, { ...idle, fwd: -1 }, DT);
    if (a.vz > 0) reversed = true;
  }
  assert.equal(reversed, false, 'holding back turned the jump around');
  const b = sprinter(w);
  stepBody(w, b, { ...idle, fwd: 1, sprint: true, jump: true }, DT);
  while (!b.onGround) stepBody(w, b, { ...idle, side: 1 }, DT);
  const turned = (Math.atan2(b.vx, -b.vz) * 180) / Math.PI;
  assert.ok(turned > 60 && speed(b) > 7, `bent ${turned} degrees at ${speed(b)}`);
});

test('a wall keeps the speed along it', () => {
  const w = flat([{ x0: 3, x1: 4, z0: -80, z1: 80, y0: 0, y1: 3, color: 0 }]);
  const b = newBody(0, 0, 0);
  run(w, b, { fwd: 1, sprint: true, yaw: -yawAlong() }, 1.4);
  assert.ok(Math.abs(b.vz) > SPRINT * 0.95, `slid at ${Math.abs(b.vz)}`);
});

// A yaw that heads mostly down +z with a shallow lean toward +x, so a wall at +x is met at about 23 degrees.
function yawAlong(): number {
  return Math.PI - 0.4;
}

test('a body slides along seams between boxes without losing speed', () => {
  const boxes: Box[] = [];
  for (let i = 0; i < 40; i++) boxes.push({ x0: 3, x1: 4, z0: -40 + i * 2, z1: -38 + i * 2, y0: 0, y1: 3, color: 0 });
  const w = flat(boxes);
  const b = newBody(0, 0, -30);
  run(w, b, { fwd: 1, sprint: true, yaw: -yawAlong() }, 2.5);
  assert.ok(b.z > -30 + 14, `got to ${b.z}`);
  assert.ok(Math.abs(b.vz) > SPRINT * 0.95, `${b.vz}`);
});

test('a corner that only just catches the shoulder is slid past', () => {
  const w = flat([{ x0: 1, x1: 5, z0: -6, z1: -5, y0: 0, y1: 3, color: 0 }]);
  const b = newBody(0.8, 0, 0);
  run(w, b, { fwd: 1, sprint: true, yaw: 0 }, 1.2);
  assert.ok(b.z < -8, `stopped at ${b.z}`);
});

function hostWith(): { h: Host; e: ReturnType<Host['byPeer']> } {
  const h = new Host({ ...flat(), spawns: buildWorld().spawns }, { rnd: mulberry32(4), bots: BOTS_OFF });
  h.addHuman('a', 'Ada');
  const e = h.byPeer('a')!;
  h.handleState('a', { n: 0, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: e.rc, sh: [] });
  return { h, e };
}

test('the host accepts every speed the movement can reach and still refuses a teleport', () => {
  const { h, e } = hostWith();
  const w = h.world;
  const b = newBody(0, 0, -28);
  let yaw = Math.PI;
  let slid = 0;
  e!.body.x = b.x;
  e!.body.y = b.y;
  e!.body.z = b.z;
  const before = h.stats.stateRejected;
  let top = 0;
  for (let frame = 0; frame < 20 * 14; frame++) {
    for (let k = 0; k < MOVE_STEPS * 3; k++) {
      const t = frame * 0.05 + (k * DT);
      stepBody(w, b, { ...idle, fwd: 1, side: 0, sprint: true, yaw, jump: b.sliding && ++slid > 12, crouch: b.sliding || (b.onGround && speed(b) > 6.5 && b.slideWait === 0) }, DT);
      if (!b.sliding) slid = 0;
      if (b.z > 24) yaw = 0;
      if (b.z < -24) yaw = Math.PI;
      top = Math.max(top, speed(b));
    }
    h.step(0.05);
    h.handleState('a', { n: frame + 1, p: [Math.round(b.x * 100), Math.round(b.y * 100), Math.round(b.z * 100), 0, 0], f: b.onGround ? 4 : 0, w: 0, rc: e!.rc, sh: [] });
  }
  assert.ok(top > SLIDE_SPEED, `the drive only reached ${top}`);
  assert.equal(h.stats.stateRejected - before, 0);
  const x = e!.body.x;
  h.step(0.05);
  h.handleState('a', { n: 9999, p: [Math.round((x + 3) * 100), 0, Math.round(e!.body.z * 100), 0, 0], f: 4, w: 0, rc: e!.rc, sh: [] });
  assert.equal(h.stats.stateRejected - before, 1);
  assert.equal(e!.body.x, x);
});

test('holding jump hops once, a fresh press hops again', () => {
  const w = flat();
  const b = sprinter(w);
  let hops = 0;
  for (let i = 0; i < 3 / DT; i++) if (stepBody(w, b, { ...idle, fwd: 1, sprint: true, jump: true }, DT).jumped) hops++;
  assert.equal(hops, 1);
  run(w, b, { fwd: 1, sprint: true }, 0.05);
  assert.ok(b.onGround);
  assert.ok(stepBody(w, b, { ...idle, fwd: 1, sprint: true, jump: true }, DT).jumped);
});

test('holding crouch with sprint and jump slides once, not on every landing', () => {
  const w = flat();
  const b = sprinter(w);
  let slides = 0;
  for (let i = 0; i < 6 / DT; i++) if (stepBody(w, b, { ...idle, fwd: 1, sprint: true, jump: true, crouch: true }, DT).slid) slides++;
  assert.equal(slides, 1);
});

test('timed taps still chain slide and jump, bounded by the cap', () => {
  const taps = chain(0.04, 9);
  assert.equal(taps.length, 9);
  assert.ok(Math.max(...taps) <= MAX_SPEED + 1e-6);
});

test('a light or heavy gun pace does not bring back chained jumps or slides while held', () => {
  const w = flat();
  for (const boost of [0.8, 1, 1.12]) {
    const b = sprinter(w);
    let hops = 0;
    let slides = 0;
    for (let i = 0; i < 5 / DT; i++) {
      const n = stepBody(w, b, { ...idle, fwd: 1, sprint: true, jump: true, crouch: true, boost }, DT);
      if (n.jumped) hops++;
      if (n.slid) slides++;
    }
    assert.equal(hops, 1, `hops at ${boost}`);
    assert.equal(slides, 1, `slides at ${boost}`);
  }
});

test('a slide can be cut short and started again at once, and doing it over and over is no faster than running', () => {
  const w = flat();
  const b = sprinter(w);
  run(w, b, { fwd: 1, sprint: true, crouch: true }, 0.25);
  assert.ok(b.sliding);
  run(w, b, { fwd: 1, sprint: true }, 0.15);
  assert.ok(!b.sliding && !b.crouch, 'letting go stands up');
  assert.ok(speed(b) > SPRINT - 0.1, `still at a run: ${speed(b)}`);
  run(w, b, { fwd: 1, sprint: true, crouch: true }, 0.02);
  assert.ok(b.sliding, 'and the next one takes at once');
  const far = (inp: (t: number) => Partial<MoveInput>): number => {
    const c = sprinter(w);
    const z = c.z;
    for (let t = 0; t < 8; t += DT) stepBody(w, c, { ...idle, fwd: 1, sprint: true, ...inp(t) }, DT);
    return Math.abs(c.z - z);
  };
  const ran = far(() => ({}));
  for (const [down, up] of [[0.1, 0.15], [0.2, 0.15], [0.3, 0.2], [0.5, 0.15]]) {
    const got = far((t) => ({ crouch: t % (down + up) < down }));
    assert.ok(got < ran * 1.12, `${down} down, ${up} up: ${got.toFixed(1)} m against ${ran.toFixed(1)} m`);
  }
});
