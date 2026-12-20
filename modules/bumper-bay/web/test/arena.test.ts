import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ARENAS, ARENAS, arenaById, hillAt, inward, twinBridge, TWIN_C } from '../src/arena.ts';
import * as C from '../src/consts.ts';
import { MODE_HILL } from '../src/rules.ts';
import { EV_ROCK, EV_SINK, newBoat, Sim } from '../src/sim.ts';
import type { Input } from '../src/sim.ts';

const none: Array<Input | null> = new Array(8).fill(null);

test('there are at least four arenas with different shapes and names', () => {
  assert.ok(ARENAS.length >= 4);
  assert.equal(new Set(ARENAS.map((a) => a.name)).size, ARENAS.length);
  const probe = ARENAS.map((a) => [a.sdf(14, 0, 0, C.R0) > 0, a.sdf(0, 8, 0, C.R0) > 0, a.sdf(0, 0, 0, C.R0) > 0, a.sdf(14, 7, 0, C.R0) > 0].join());
  assert.ok(new Set(probe).size >= 4, 'the shapes really differ');
});

test('every arena places one to eight boats in the water, clear of rocks and of each other', () => {
  for (const a of ALL_ARENAS) {
    for (let n = 1; n <= 8; n++) {
      for (let i = 0; i < n; i++) {
        const [x, y] = a.spawn(i, n, 0.7);
        assert.ok(a.sdf(x, y, 0, C.R0) >= C.BOAT_R + 1, `${a.name} ${n} boats, seat ${i} is ${a.sdf(x, y, 0, C.R0).toFixed(2)} from the edge`);
        for (const r of a.rocks) assert.ok(Math.hypot(x - r.x, y - r.y) > r.r + C.BOAT_R, `${a.name} seat ${i} sits on a rock`);
        for (let j = 0; j < i; j++) {
          const [ox, oy] = a.spawn(j, n, 0.7);
          assert.ok(Math.hypot(x - ox, y - oy) > C.BOAT_R * 2, `${a.name} ${n} boats, seats ${i} and ${j} overlap`);
        }
      }
    }
  }
});

test('every arena keeps its king of the raft spots in the water, even at the smallest size', () => {
  for (const a of ALL_ARENAS) {
    for (const [x, y] of a.hills) assert.ok(a.sdf(x, y, 40, C.R0 * 0.8) > C.HILL_R, `${a.name} hill at ${x},${y}`);
  }
});

test('the water drains from every arena and ends at nothing', () => {
  for (const a of ALL_ARENAS) {
    const sim = new Sim(1);
    sim.arena = a;
    const early = sim.ringFor(0);
    const late = sim.ringFor(C.SHRINK_DELAY + C.SHRINK_TIME + 1);
    assert.equal(early, C.R0);
    assert.ok(late < early * 0.85, a.name);
    assert.equal(sim.ringFor(500), 0);
  }
});

test('the whirlpool drain in the middle sinks a boat that drifts into it', () => {
  const s = new Sim(1);
  s.arena = arenaById(1);
  s.place([0, 1]);
  s.boats[0]!.x = 6; s.boats[0]!.y = 0; s.boats[0]!.vx = -9; s.boats[0]!.vy = 0;
  for (let i = 0; i < 90; i++) s.step(C.STEP, none);
  assert.equal(s.boats[0]!.alive, false);
  assert.ok(s.events.some((e) => e[0] === EV_SINK && e[1] === 0));
});

test('the whirlpool current carries a boat around the drain', () => {
  const s = new Sim(1);
  s.arena = arenaById(1);
  s.place([0, 1]);
  const b = s.boats[0]!;
  b.x = 9; b.y = 0; b.vx = 0; b.vy = 0;
  for (let i = 0; i < 40; i++) s.step(C.STEP, none);
  assert.ok(Math.abs(b.vy) > 1, 'swept sideways');
});

test('a rock in the crossroads stops a boat and bounces it back', () => {
  const s = new Sim(1);
  s.arena = arenaById(2);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, 6, 0, 0);
  s.boats[0]!.vx = -14;
  s.boats[1] = null;
  let bumped = false;
  for (let i = 0; i < 60; i++) { s.step(C.STEP, none); bumped = bumped || s.events.some((e) => e[0] === EV_ROCK); }
  assert.ok(bumped);
  assert.ok(s.boats[0]!.x > 3.3, 'never inside the post');
  assert.ok(s.boats[0]!.vx > 0, 'sent back');
});

test('a boat can hop over a rock', () => {
  const s = new Sim(1);
  s.arena = arenaById(2);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, 5.2, 0, 0);
  s.boats[0]!.vx = -18;
  s.boats[1] = null;
  const inp: Array<Input | null> = [{ mx: 0, my: 0, dash: false, use: false, hop: true }, ...none.slice(1)];
  s.step(C.STEP, inp);
  for (let i = 0; i < 24; i++) s.step(C.STEP, none);
  assert.ok(s.boats[0]!.x < 0, 'carried over the post');
});

test('the crossroads has no floor between the arms', () => {
  const a = arenaById(2);
  assert.ok(a.sdf(9, 9, 0, C.R0) < 0);
  assert.ok(a.sdf(12, 0, 0, C.R0) > 0);
});

test('the rapids current swings one way and then the other', () => {
  const a = arenaById(3);
  const early = a.flow(0, 0, 3)[0];
  const later = a.flow(0, 0, 13)[0];
  assert.ok(early > 2 && later < -2);
});

test('a boat in the rapids drifts with the current when left alone', () => {
  const s = new Sim(1);
  s.arena = arenaById(3);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, -1.5, 1.2, 0);
  s.boats[1] = null;
  s.t = 3;
  for (let i = 0; i < 90; i++) s.step(C.STEP, none);
  assert.ok(s.boats[0]!.vx > 1.5 || s.boats[0]!.x > 0);
});

test('the twin isles bridge narrows and then is gone', () => {
  assert.equal(twinBridge(0), 2.4);
  assert.ok(twinBridge(20) < 1.5 && twinBridge(20) > 0);
  assert.equal(twinBridge(40), 0);
  const a = arenaById(4);
  assert.ok(a.sdf(0, 0, 0, C.R0) > 1, 'the middle is a plank at first');
  assert.ok(a.sdf(0, 0, 40, C.R0) < 0, 'and open water after');
  assert.ok(a.sdf(TWIN_C, 0, 40, C.R0) > 3, 'the islands stay');
});

test('a boat caught on the bridge when it goes falls in', () => {
  const s = new Sim(1);
  s.arena = arenaById(4);
  s.place([0, 1]);
  s.boats[0] = newBoat(0, 0, 0, 0);
  s.boats[1] = null;
  s.t = 30;
  s.step(C.STEP, none);
  assert.equal(s.boats[0]!.alive, false);
});

test('teams start on their own islands', () => {
  const [lx] = arenaById(4).spawn(0, 4, 0);
  const [rx] = arenaById(4).spawn(3, 4, 0);
  assert.ok(lx < -5 && rx > 5);
});

test('the king of the raft spot moves on a timer', () => {
  const a = arenaById(0);
  assert.notDeepEqual(hillAt(a, 0), hillAt(a, C.HILL_MOVE + 1));
  assert.deepEqual(hillAt(a, 0), hillAt(a, C.HILL_MOVE * a.hills.length));
});

test('the way in points toward the water from any edge', () => {
  for (const a of ALL_ARENAS) {
    const [x, y] = a.spawn(0, 2, 0);
    const [nx, ny] = inward(a, x * 1.6, y * 1.6, 0, C.R0);
    assert.ok(Number.isFinite(nx) && Number.isFinite(ny));
    assert.ok(Math.abs(Math.hypot(nx, ny) - 1) < 1e-6);
  }
});

test('in the lobby a boat is held inside any arena', () => {
  for (const a of ALL_ARENAS) {
    const s = new Sim(2);
    s.arena = a;
    s.lobby = true;
    s.place([0]);
    const b = s.boats[0]!;
    const inp: Array<Input | null> = [{ mx: 1, my: 0.3, dash: false, use: false, hop: false }, ...none.slice(1)];
    for (let i = 0; i < 600; i++) s.step(C.STEP, inp);
    assert.ok(a.sdf(b.x, b.y, 0, C.R0) > 0, `${a.name} lobby boat escaped`);
  }
});

test('king of the raft keeps the pond near full size so the raft always fits', () => {
  const s = new Sim(1);
  s.mode = MODE_HILL;
  assert.ok(s.ringFor(500) >= C.R0 * 0.8 - 1e-9);
});
