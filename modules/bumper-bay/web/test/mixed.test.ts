import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA_GEN, arenaById, newestId } from '../src/arena.ts';
import * as C from '../src/consts.ts';
import { dashedAhead, tracePath } from '../src/draw_arena.ts';
import { Host } from '../src/host.ts';
import { easedRing } from '../src/render.ts';
import { ARENA_RANDOM } from '../src/rules.ts';
import { PH_COUNTDOWN, PH_PLAYING, PH_ROUND_END, decodeState, encodeState } from '../src/wire.ts';
import type { StateMsg } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

const idle = { x: 0, y: 0, d: 0, u: 0, h: 0 };
const mk = (id: string, seed = 3): { host: Host; sent: string[] } => {
  const sent: string[] = [];
  const host = new Host(id, { send: (_to, json) => { sent.push(json); return true; }, events: () => undefined, seed });
  host.settings.bots = 0;
  host.settings.mod = 0;
  return { host, sent };
};
const lastState = (sent: string[]): Record<string, unknown> => JSON.parse(sent.filter((j) => JSON.parse(j).m === 'st').pop()!);

test('an older page that takes a seat in the lobby gets a map it can draw at once, and the new one comes back when it leaves', () => {
  const { host } = mk('a');
  host.settings.arena = 6;
  host.addHuman('a', 'A');
  host.addHuman('b', 'B', undefined, ARENA_GEN);
  host.command({ c: 'set', arena: 6 });
  assert.equal(host.sim.arena.id, 6);
  host.addHuman('o', 'O', undefined, 0);
  assert.equal(host.sim.arena.id, 2);
  assert.equal(host.state().ar, 2);
  host.removeHuman('o');
  assert.equal(host.sim.arena.id, 6);
});

test('an older page that takes over the seat of a leaver changes the lobby map too', () => {
  const { host } = mk('a');
  host.addHuman('a', 'A');
  host.addHuman('b', 'B', undefined, ARENA_GEN);
  host.command({ c: 'set', arena: 7 });
  assert.equal(host.sim.arena.id, 7);
  host.removeHuman('b');
  host.addHuman('o', 'O', undefined, 0);
  assert.equal(host.sim.arena.id, 3);
});

test('a page tells the host what it can draw in its seat message, before it has sent any input', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  a.session.command({ c: 'set', arena: 6 });
  room.join('Bea');
  assert.equal(a.session.host!.state().ar, 6, 'a current page seats without dragging the room back to the old map');
});

test('a page that goes from new to old in its input moves the lobby back, and the reverse moves it forward', () => {
  const { host } = mk('a');
  host.addHuman('a', 'A');
  host.addHuman('b', 'B', undefined, ARENA_GEN);
  host.command({ c: 'set', arena: 6 });
  host.input('b', { ...idle });
  assert.equal(host.sim.arena.id, 2, 'an input without ca is a page from before the field');
  host.input('b', { ...idle, ca: ARENA_GEN });
  assert.equal(host.sim.arena.id, 6);
});

test('an older page that joins a round is told the map it replaced, and the round goes on for everyone else', () => {
  const { host, sent } = mk('a');
  host.settings.arena = 6;
  host.addHuman('a', 'A');
  host.addHuman('b', 'B', undefined, ARENA_GEN);
  host.command({ c: 'start' });
  for (let i = 0; i < 60 * (C.COUNTDOWN + 2); i++) host.update(1 / 60);
  const t = host.sim.t;
  host.addHuman('o', 'O', undefined, 0);
  host.input('o', { ...idle });
  host.update(1 / 60);
  assert.equal(host.sim.arena.id, 6);
  assert.equal(host.ph, PH_PLAYING);
  assert.ok(host.sim.t >= t, 'the round was not started again');
  assert.equal(lastState(sent).ar, 2);
});

test('a host whose connection drops for a moment keeps the round, the map and the lobby', () => {
  const room = new FakeRoom();
  const a = room.join('Ada');
  const b = room.join('Bea');
  const back = (): void => a.session.onWelcome({ you: a.id, host: a.id, peers: [a, b].map((s) => ({ id: s.id, name: s.name })) });
  a.session.command({ c: 'set', arena: 6, bots: 0 });
  const host = a.session.host!;
  back();
  host.input(a.id, { ...idle, ca: ARENA_GEN });
  assert.equal(host.sim.arena.id, 6, 'the lobby');
  a.session.command({ c: 'start' });
  for (let i = 0; i < 60 * (C.COUNTDOWN + 2); i++) host.update(1 / 60);
  const t = host.sim.t;
  back();
  for (const s of [a, b]) host.input(s.id, { ...idle, ca: ARENA_GEN });
  host.update(1 / 60);
  assert.equal(host.ph, PH_PLAYING);
  assert.equal(host.sim.arena.id, 6);
  assert.ok(host.sim.t >= t);
});

test('the old fields of a state message always hold ids an older page draws, and the real pair rides beside them', () => {
  const st = { ep: 1, ph: 0, rd: 0, rw: -1, win: -1, ar: 6, md: 0, settings: { bots: 1, fill: 4, target: 5, arena: 7, mode: 0, mod: 0 }, members: [], away: [], wait: '', rr: 0, bk: [], rdy: [] } as StateMsg;
  const raw = JSON.parse(encodeState(st));
  assert.equal(raw.ar, 2);
  assert.equal(raw.cfg[3], 3);
  assert.deepEqual(raw.nw, [6, 7]);
  const d = decodeState(raw)!;
  assert.equal(d.ar, 6);
  assert.equal(d.settings.arena, 7);
  delete raw.nw;
  assert.equal(decodeState(raw)!.ar, 2, 'from an older host there is only the old pair');
  assert.equal(encodeState({ ...st, settings: { ...st.settings, arena: ARENA_RANDOM } }).includes('"nw":[6,5]'), true);
});

test('a retired setting from an older host means the map that replaced it, and the real setting survives a handover', () => {
  assert.equal(newestId(2), 6);
  assert.equal(newestId(4), 8);
  assert.equal(newestId(0), 0);
  const { host: old, sent } = mk('a');
  old.settings.arena = 6;
  old.addHuman('a', 'A');
  old.addHuman('o', 'O', undefined, 0);
  old.addHuman('b', 'B', undefined, ARENA_GEN);
  old.update(0.1);
  const raw = lastState(sent);
  const st = decodeState(raw)!;
  assert.equal(st.settings.arena, 6, 'the setting is not left on the retired id');
  const h = new Host('b', { send: () => true, events: () => undefined, seed: 4 }, 2);
  h.restore(st, old.snap(), new Set(['b', 'o']));
  h.removeHuman('o');
  h.addHuman('n', 'N', undefined, ARENA_GEN);
  h.input('n', { ...idle, ca: ARENA_GEN });
  h.command({ c: 'start' });
  assert.equal(h.settings.arena, 6);
  assert.equal(h.sim.arena.id, 6);
  delete raw.nw;
  raw.cfg = (raw.cfg as number[]).map((v, i) => (i === 3 ? 2 : v));
  raw.ar = 2;
  const fromOld = decodeState(raw)!;
  const h2 = new Host('b', { send: () => true, events: () => undefined, seed: 4 }, 2);
  h2.restore(fromOld, null, new Set(['b']));
  assert.equal(h2.settings.arena, 6);
});

test('a lobby that changes host does not flip its map while the pages have not spoken yet', () => {
  const { host: h0 } = mk('a');
  for (const p of 'abcd') h0.addHuman(p, p, undefined, ARENA_GEN);
  h0.command({ c: 'set', arena: 6 });
  const h = new Host('b', { send: () => true, events: () => undefined, seed: 4 }, 2);
  h.restore(h0.state(), h0.snap(), new Set(['b', 'c', 'd']));
  const ids = [h.sim.arena.id];
  for (const p of 'cd') { h.input(p, { ...idle, ca: ARENA_GEN }); ids.push(h.sim.arena.id); }
  assert.deepEqual(ids, [6, 6, 6]);
});

function ctx(): { g: CanvasRenderingContext2D; loops: number[]; pts: Array<[number, number]> } {
  const loops = [0];
  const pts: Array<[number, number]> = [];
  const noop = (): void => undefined;
  const g = { arc: noop, beginPath: noop, save: noop, restore: noop, setLineDash: noop, stroke: noop, closePath: () => { loops[0]++; }, moveTo: (x: number, y: number) => pts.push([x, y]), lineTo: (x: number, y: number) => pts.push([x, y]) };
  return { g: g as unknown as CanvasRenderingContext2D, loops, pts };
}
const cam = { cx: 0, cy: 0, s: 1 };

test('the dashed line shows the shape of the round five seconds on, not of the page clock', () => {
  const a = arenaById(4);
  const early = ctx();
  dashedAhead(early.g, cam, a, C.R0 * 0.9, 5, 400);
  assert.equal(early.loops[0], 1, 'the plank is still there five seconds into the round, however long the page has run');
  const late = ctx();
  dashedAhead(late.g, cam, a, C.R0 * 0.9, 40, 0);
  assert.equal(late.loops[0], 0, 'and gone once the round has run past it');
});

test('pools that are about to touch are drawn as the circles they are, with no stray points', () => {
  const a = arenaById(8);
  let checked = 0;
  for (let ring = 6; ring <= 14; ring += 0.05) {
    const c = ctx();
    tracePath(c.g, cam, a, ring, 40);
    for (const [x, y] of c.pts) assert.ok(Math.abs(a.sdf(x, y, 40, ring)) < 0.12, `ring ${ring.toFixed(2)}: ${x.toFixed(2)},${y.toFixed(2)}`);
    checked++;
  }
  assert.ok(checked > 100);
});

test('the pools stay where the boats are at the end of a round instead of swelling back apart', () => {
  assert.equal(arenaById(8).noSwell, true);
  assert.equal(arenaById(0).noSwell, undefined);
  assert.equal(easedRing({ ph: PH_ROUND_END, pt: 3, ring: 3 }, false), 3);
  assert.equal(easedRing({ ph: PH_ROUND_END, pt: 3, ring: 3 }), C.R0);
});

test('the outline of a frame is walked once, and the full-size one never again', () => {
  for (const id of [6, 7, 8]) {
    const a = arenaById(id);
    let calls = 0;
    const real = a.sdf;
    a.sdf = (...p: Parameters<typeof real>) => { calls++; return real(...p); };
    try {
      const c = ctx();
      for (let k = 0; k < 2; k++) tracePath(c.g, cam, a, C.R0, 0);
      const first = calls;
      for (let k = 0; k < 2; k++) tracePath(c.g, cam, a, C.R0, 0);
      assert.equal(calls, first, `${a.name}: the full-size outline is kept`);
      calls = 0;
      const ring = 11.37 + id * 0.01;
      tracePath(c.g, cam, a, ring, 12);
      const once = calls;
      for (let k = 0; k < 2; k++) tracePath(c.g, cam, a, ring, 12);
      assert.equal(calls, once, `${a.name}: clip, fill and foam share one walk`);
      assert.ok(once < 7000, `${a.name}: ${once} distance calls for one outline`);
    } finally {
      a.sdf = real;
    }
  }
});
