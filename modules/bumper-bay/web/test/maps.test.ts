import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ARENAS, ARENAS, ARENA_GEN, arenaById, arenaName, knownArena, playableId, poolC } from '../src/arena.ts';
import * as C from '../src/consts.ts';
import { tracePath } from '../src/draw_arena.ts';
import { Host } from '../src/host.ts';
import { rulesLine } from '../src/hud.ts';
import { ARENA_RANDOM } from '../src/rules.ts';
import { ARENA_UNKNOWN, BOTS_OFF, DEFAULT_SETTINGS, decodeState, encodeState } from '../src/wire.ts';
import type { StateMsg } from '../src/wire.ts';
import { newMind, thinkBot } from '../src/bots.ts';
import { Sim } from '../src/sim.ts';
import type { Input } from '../src/sim.ts';
import { measure, measureRaft } from './mapstats.ts';

interface Range { length: [number, number]; drove: number; noHit: number; edge: number }

// What a map must hold for bots at 2, 4 and 8 boats; the ones with a drain or a narrow shape get a little more edge time.
const BASE: Range = { length: [6, 45], drove: 0.05, noHit: 0.05, edge: 0.32 };
const RANGES: Record<number, Partial<Range>> = {
  1: { drove: 0.12, noHit: 0.12, edge: 0.42 },
  6: { edge: 0.38 },
  8: { edge: 0.4 },
};

test('every arena stays inside the play numbers for 2, 4 and 8 bots', () => {
  for (const a of ARENAS) {
    const r = { ...BASE, ...RANGES[a.id] };
    for (const n of [2, 4, 8]) {
      const m = measure(a.id, n, 30, 0.6, 1);
      const at = `${a.name} with ${n}`;
      assert.ok(m.length >= r.length[0] && m.length <= r.length[1], `${at}: rounds last ${m.length.toFixed(1)}s`);
      assert.equal(m.timeout, 0, `${at}: a round ran to the limit`);
      assert.ok(m.idle <= 0.02, `${at}: ${m.idle.toFixed(3)} of boat time stuck`);
      assert.ok(m.drove <= r.drove, `${at}: ${m.drove.toFixed(2)} of falls were a boat driving off`);
      assert.ok(m.noHit <= r.noHit, `${at}: ${m.noHit.toFixed(2)} of rounds ended with nobody pushed`);
      assert.ok(m.edge <= r.edge, `${at}: ${m.edge.toFixed(2)} of boat time inside a bot's edge margin`);
    }
  }
});

test('the reworked maps give bots no more self falls than the pond', () => {
  for (const id of [6, 7, 8]) {
    for (const n of [2, 4, 8]) {
      const mine = measure(id, n, 30, 0.6, 1);
      const pond = measure(0, n, 30, 0.6, 1);
      assert.ok(mine.drove <= pond.drove + 0.05, `${arenaById(id).name} with ${n}: ${mine.drove.toFixed(2)} against ${pond.drove.toFixed(2)}`);
    }
  }
});

test('no seat on a reworked map starts nearer the edge or nearer a foe than another', () => {
  for (const id of [6, 7]) {
    const a = arenaById(id);
    for (const n of [2, 3, 4, 5, 6, 7, 8]) {
      for (const off of [0, 0.9, 2.1, 4.4]) {
        const seats = Array.from({ length: n }, (_, i) => a.spawn(i, n, off));
        const edge = seats.map(([x, y]) => a.sdf(x, y, 0, C.R0));
        assert.ok(Math.max(...edge) - Math.min(...edge) < 1.6, `${a.name} ${n} boats, offset ${off}: edge distance runs ${Math.min(...edge).toFixed(1)} to ${Math.max(...edge).toFixed(1)}`);
        assert.ok(Math.min(...edge) >= 4, `${a.name}: a seat starts ${Math.min(...edge).toFixed(1)} from the edge`);
        for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(seats[i][0] - seats[j][0], seats[i][1] - seats[j][1]) > 4.4, `${a.name} ${n} boats: seats ${i} and ${j} start close`);
      }
    }
  }
});

test('the crossroads has an open middle with room in every arm to line up a run', () => {
  const a = arenaById(6);
  assert.deepEqual(a.rocks, []);
  assert.ok(a.sdf(0, 0, 0, C.R0) > 6);
  for (const [x, y] of [[10, 0], [-10, 0], [0, 10], [0, -10]]) assert.ok(a.sdf(x, y, 0, C.R0) > 5.5, 'each arm is wide enough to dodge in');
  assert.ok(a.sdf(11, 11, 0, C.R0) < 0, 'and there is still no floor between the arms');
});

test('the crossroads arms shorten and round off as the tide drops, and the middle is the last of it', () => {
  const a = arenaById(6);
  const reach = (ring: number): number => { let r = 0; while (a.sdf(r + 0.1, 0, 0, ring) > 0) r += 0.1; return r; };
  assert.ok(reach(C.R0 * 0.62) < reach(C.R0) - 4);
  assert.ok(a.sdf(0, 0, 0, C.R0 * 0.45) > 3, 'the middle still holds at the end of the tide');
  assert.ok(a.sdf(0, 0, 0, 0.3) < 1, 'and goes with the collapse');
});

test('the rapids bank runs opposite ways, the middle is still, and boats are not boxed in by rocks', () => {
  const a = arenaById(7);
  const f = (y: number, t: number): number => a.flow(0, y, t)[0];
  assert.equal(f(0, 3), 0);
  assert.ok(f(8, 3) > 2 && f(-8, 3) < -2);
  assert.ok(f(8, 3) * f(8, 3 + Math.PI * 3.4) < 0, 'the current swings back');
  const gaps = a.rocks.flatMap((r, i) => a.rocks.slice(0, i).map((o) => Math.hypot(r.x - o.x, r.y - o.y) - r.r - o.r));
  assert.ok(Math.min(...gaps) > C.BOAT_R * 2 + 0.5, 'a boat fits between any two rocks');
});

// A page from before the reworked maps only knows these ids, and a room must never ask it to draw any other.
test('while any page is older, the room plays the map that was replaced and never sends a new id', () => {
  const sent: string[] = [];
  const host = new Host('a', { send: (_to, json) => { sent.push(json); return true; }, events: () => undefined, seed: 3 });
  host.settings.bots = BOTS_OFF;
  host.settings.arena = 6;
  host.settings.mod = 0;
  host.addHuman('a', 'A');
  host.addHuman('b', 'B');
  host.command({ c: 'set', arena: 6 });
  assert.equal(host.state().ar, 2, 'the lobby shows the old crossroads');
  host.command({ c: 'start' });
  assert.equal(host.sim.arena.id, 2);
  const before = sent.map((j) => JSON.parse(j)).filter((m) => m.m === 'st');
  assert.ok(before.length > 0);
  for (const m of before) assert.ok(m.ar <= ARENA_RANDOM && m.cfg[3] <= ARENA_RANDOM, `sent arena ${m.ar} and setting ${m.cfg[3]}`);
});

test('once every page says it knows the new maps, the room plays them', () => {
  const host = new Host('a', { send: () => true, events: () => undefined, seed: 3 });
  host.settings.bots = BOTS_OFF;
  host.settings.mod = 0;
  host.addHuman('a', 'A');
  host.addHuman('b', 'B');
  host.command({ c: 'set', arena: 7 });
  assert.equal(host.state().ar, 3);
  host.input('b', { x: 0, y: 0, d: 0, u: 0, h: 0, ca: ARENA_GEN });
  assert.equal(host.state().ar, 7, 'the lobby switches as soon as the page says so');
  host.command({ c: 'start' });
  assert.equal(host.sim.arena.id, 7);
});

test('a page that has not spoken yet counts as old, so a random pick never shows it a shape it cannot draw', () => {
  const seen = new Set<number>();
  for (let seed = 1; seed <= 40; seed++) {
    const host = new Host('a', { send: () => true, events: () => undefined, seed });
    host.settings.bots = BOTS_OFF;
    host.settings.arena = ARENA_RANDOM;
    host.settings.mod = 0;
    host.addHuman('a', 'A');
    host.addHuman('b', 'B');
    host.command({ c: 'start' });
    seen.add(host.sim.arena.id);
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4]);
  const modern = new Set<number>();
  for (let seed = 1; seed <= 40; seed++) {
    const host = new Host('a', { send: () => true, events: () => undefined, seed });
    host.settings.bots = BOTS_OFF;
    host.settings.arena = ARENA_RANDOM;
    host.settings.mod = 0;
    host.addHuman('a', 'A');
    host.addHuman('b', 'B');
    host.input('b', { x: 0, y: 0, d: 0, u: 0, h: 0, ca: ARENA_GEN });
    host.command({ c: 'start' });
    modern.add(host.sim.arena.id);
  }
  assert.deepEqual([...modern].sort(), [0, 1, 6, 7, 8]);
});

test('a map is replaced by the one before it, however many generations apart', () => {
  assert.equal(playableId(6, 0), 2);
  assert.equal(playableId(7, 0), 3);
  assert.equal(playableId(6, ARENA_GEN), 6);
  assert.equal(playableId(0, 0), 0);
  assert.equal(playableId(4, 0), 4);
  assert.equal(playableId(8, 0), 4);
  assert.equal(playableId(8, 1), 4, 'a page that knows crossroads and rapids still cannot draw the new twin isles');
  assert.equal(playableId(7, 1), 7);
});

test('the retired crossroads and rapids still play as they did, for rooms an older page leads', () => {
  const x = arenaById(2);
  const r = arenaById(3);
  assert.ok(knownArena(2) && knownArena(3));
  assert.ok(!ARENAS.includes(x) && !ARENAS.includes(r) && ALL_ARENAS.includes(x) && ALL_ARENAS.includes(r));
  assert.equal(x.rocks.length, 1);
  assert.equal(r.rocks.length, 3);
  assert.equal(x.sdf(0, 6, 0, C.R0).toFixed(2), '4.90');
  assert.equal(x.sdf(12, 0, 0, C.R0).toFixed(2), '4.00');
  assert.equal(r.sdf(15, 0, 0, C.R0).toFixed(2), '1.50');
  assert.equal(r.flow(0, 5, 3)[0].toFixed(2), '4.35');
});

test('an id this page has never heard of is shown as a newer map, not as another shape', () => {
  const raw = JSON.parse(encodeState({ ep: 1, ph: 0, rd: 0, rw: -1, win: -1, ar: 6, md: 0, settings: { ...DEFAULT_SETTINGS }, members: [], away: [], wait: '', rr: 0, bk: [], rdy: [] } as StateMsg));
  delete raw.nw;
  const d = decodeState({ ...raw, ar: 42, cfg: [1, 4, 5, 42, 0, 6] })!;
  assert.equal(d.ar, ARENA_UNKNOWN);
  assert.equal(d.settings.arena, ARENA_RANDOM);
  assert.equal(arenaName(d.ar), 'Newer map');
  assert.ok(rulesLine(d).includes('Newer map'));
  assert.equal(decodeState({ ...raw, ar: 6, cfg: [1, 4, 5, 7, 0, 6] })!.settings.arena, 7);
});

function fakeCtx(): { g: CanvasRenderingContext2D; pts: Array<[number, number]> } {
  const pts: Array<[number, number]> = [];
  const g = { beginPath() {}, closePath() {}, moveTo: (x: number, y: number) => pts.push([x, y]), lineTo: (x: number, y: number) => pts.push([x, y]) };
  return { g: g as unknown as CanvasRenderingContext2D, pts };
}

test('the outline drawn for a reworked map is the edge boats fall at, at every tide', () => {
  for (const id of [6, 7, 8]) {
    const a = arenaById(id);
    for (const ring of [C.R0, C.R0 * 0.62, C.R0 * 0.45, C.R0 * 0.2]) {
      const { g, pts } = fakeCtx();
      tracePath(g, { cx: 0, cy: 0, s: 1 }, a, ring, 0);
      assert.ok(pts.length >= 240);
      for (const [x, y] of pts) assert.ok(Math.abs(a.sdf(x, y, 0, ring)) < 0.12, `${a.name} at ring ${ring.toFixed(1)}: ${x.toFixed(2)},${y.toFixed(2)} is ${a.sdf(x, y, 0, ring).toFixed(2)} off the edge`);
    }
  }
});

test('twin isles has a neck wide enough to fight on, which closes exactly as the pools slide into one', () => {
  const a = arenaById(8);
  assert.ok(a.sdf(0, 0, 0, C.R0) > 4, 'the neck is wide at the start');
  assert.ok(a.sdf(0, 0, 0, C.R0 * 0.55) > 1, 'the pools have met in the middle by the end of the tide');
  assert.ok(a.sdf(0, 0, 0, 0.2) < 1, 'and that shared pool goes with the collapse');
  for (let ring = C.R0 * 0.5; ring <= C.R0; ring += 0.05) {
    for (let x = -poolC(ring) + 1; x <= poolC(ring) - 1; x += 0.25) assert.ok(a.sdf(x, 0, 99, ring) > 0, `ring ${ring.toFixed(2)}: nobody can cross from one pool to the other at x=${x.toFixed(2)}`);
  }
});

test('every seat on twin isles has a foe it can reach while the neck is open', () => {
  const a = arenaById(8);
  for (let n = 2; n <= 8; n++) {
    const seats = Array.from({ length: n }, (_, i) => a.spawn(i, n, 1.1));
    assert.ok(seats.some(([x]) => x < 0) && seats.some(([x]) => x > 0), `${n} boats: both pools hold a boat`);
  }
});

test('bots cross the neck of twin isles to fight', () => {
  let crossed = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const sim = new Sim(seed);
    sim.arena = arenaById(8);
    sim.grace = C.START_GRACE;
    sim.place([0, 1]);
    const side0 = Math.sign(sim.boats[0]!.x);
    const minds = [newMind(seed, 0.6), newMind(seed + 50, 0.6)];
    let over = false;
    while (sim.t < 20 && !over) {
      const inputs: Array<Input | null> = new Array(8).fill(null);
      for (const s of [0, 1]) { const b = sim.boats[s]; if (b?.alive) inputs[s] = thinkBot(sim, b, minds[s], C.STEP); }
      sim.step(C.STEP, inputs);
      sim.events = [];
      if (sim.boats[0]!.alive && Math.sign(sim.boats[0]!.x) === -side0) over = true;
    }
    if (over) crossed++;
  }
  assert.ok(crossed >= 14, `only ${crossed} of 20 rounds had a bot cross`);
});

// A page that is handed a room by the host that left plays what it was last told, so what it was told must be a map it knows.
test('a page that takes the room over keeps the map the older page was shown', () => {
  const sent: string[] = [];
  const first = new Host('a', { send: (_to, json) => { sent.push(json); return true; }, events: () => undefined, seed: 5 });
  first.settings.bots = BOTS_OFF;
  first.settings.arena = 8;
  first.settings.mod = 0;
  first.addHuman('a', 'A');
  first.addHuman('b', 'B');
  first.command({ c: 'start' });
  const last = JSON.parse(sent.filter((j) => JSON.parse(j).m === 'st').pop()!);
  assert.ok(last.ar <= 4 && last.cfg[3] <= ARENA_RANDOM, 'an older page is only ever told ids it knows');
  const st = decodeState(last)!;
  assert.equal(st.settings.arena, 8, 'the real setting still rides along');
  const next = new Host('c', { send: () => true, events: () => undefined, seed: 6 });
  next.restore(st, null, new Set(['b', 'c']));
  assert.equal(next.sim.arena.id, 4, 'the new host plays the same shape the older page was drawing');
});

test('two boats playing king of the raft on twin isles finish in time, because the pools are never cut off from each other', () => {
  const r = measureRaft(8, 2, 30);
  assert.ok(r.timeout <= 0.12, `${r.timeout.toFixed(2)} of rounds ran to the limit`);
});
