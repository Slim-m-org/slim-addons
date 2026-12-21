import test from 'node:test';
import assert from 'node:assert/strict';
import { SIM_DT } from '../src/consts.ts';
import { DUEL_MAP_IDS, instanceOf, MAP_COUNT, MAP_LABELS, navOf, worldOf } from '../src/maps.ts';
import { buildGate, GATE_HALF, OPEN } from '../src/bomb/map.ts';
import { REGISTRY } from '../src/mapkit/registry.ts';
import { CLIMB_MAX, JUMP_APEX, STEP_H } from '../src/mapkit/limits.ts';
import { perimeter, solidFromOpen, stairs, wallRun, crate, stack, deck, room, corridor, merge, pillar, type Part } from '../src/mapkit/parts.ts';
import { compile } from '../src/mapkit/spec.ts';
import { newBody, stepBody } from '../src/physics.ts';
import { PALETTE, type Box } from '../src/world.ts';
import { worldHashes } from './fixtures.ts';

const plain = (boxes: Box[]): Box[] => boxes.map(({ tag: _tag, ...b }) => b);

test('map ids are wire ids: the registry order, labels and duel maps are pinned', () => {
  assert.deepEqual(REGISTRY.map((d) => d.id), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(MAP_LABELS, ['Arena', 'Pine Ridge (1v1 sniper)', 'Brine Works', 'Frostline Station (co-op waves)', 'Tramway Square (co-op waves)', 'Quarry Gate (5v5)', 'Kestrel Junction (5v5)']);
  assert.equal(MAP_COUNT, 7);
  assert.deepEqual(DUEL_MAP_IDS, [1]);
  assert.deepEqual(REGISTRY.map((d) => d.rules), ['ffa', 'duel', 'ffa', 'survival', 'survival', 'bomb', 'bomb']);
});

test('worldOf, instanceOf and navOf answer as they did', () => {
  for (const d of REGISTRY) assert.equal(worldOf(d.id).id, d.id);
  assert.equal(worldOf(99), worldOf(0));
  assert.equal(worldOf(-1), worldOf(0));
  assert.equal(instanceOf(5), worldOf(5));
  assert.notEqual(instanceOf(4), instanceOf(4));
  assert.equal(navOf(5), navOf(5));
  assert.ok(instanceOf(3).live && instanceOf(4).live, 'a survival copy keeps its own gates');
});

test('a render tag changes nothing the world hash covers', () => {
  const w = worldOf(5);
  const before = worldHashes(w);
  const b = w.boxes[0];
  b.tag = 'x';
  try {
    assert.deepEqual(worldHashes(w), before);
  } finally {
    delete b.tag;
  }
});

// A box in front of a runner, deep enough that it is not walked off the far side.
function climbs(height: number, jump: boolean): boolean {
  const w = compile({ rules: { id: 92, name: 'Ledge' }, half: 50, parts: [{ boxes: [{ x0: -8, x1: 8, z0: 3, z1: 40, y0: 0, y1: height, color: PALETTE.wall }], ramps: [] }], spawns: [] });
  const b = newBody(0, 0, 0);
  for (let i = 0; i < 240; i++) stepBody(w, b, { fwd: 1, side: 0, yaw: Math.PI, jump: jump && i * SIM_DT > 0.3, sprint: true, crouch: false }, SIM_DT);
  return b.y > height - 0.05;
}

test('the limits are what the physics does', () => {
  assert.ok(JUMP_APEX > 1.1 && JUMP_APEX < 1.2);
  assert.ok(climbs(STEP_H - 0.05, false) && !climbs(STEP_H + 0.4, false), 'a step is climbed by walking and a higher ledge is not');
  assert.ok(climbs(CLIMB_MAX - 0.15, true), 'a ledge just under the limit is climbed by a jump');
  assert.ok(!climbs(CLIMB_MAX + 0.15, true), 'a ledge just over the limit is not');
});

test("Quarry Gate's outer wall and solid blocks are the same boxes as the parts make", () => {
  const made = [...perimeter(GATE_HALF, 7, 1.5, PALETTE.wall).boxes, ...solidFromOpen(OPEN, GATE_HALF, 5.5, PALETTE.bunker).boxes];
  const real = buildGate().boxes.slice(0, made.length);
  assert.ok(made.length > 8);
  assert.deepEqual(JSON.parse(JSON.stringify(plain(made))), JSON.parse(JSON.stringify(plain(real))));
});

test('every Quarry Gate box is tagged by the part that made it', () => {
  const w = buildGate();
  assert.ok(w.boxes.every((b) => b.tag !== undefined), `untagged: ${JSON.stringify(w.boxes.find((b) => b.tag === undefined))}`);
  assert.deepEqual([...new Set(w.boxes.map((b) => b.tag))].sort(), ['barrier', 'block', 'cap', 'container', 'crate', 'perimeter', 'pillar', 'roof']);
});

test('parts carry the tags a renderer or a footstep can dispatch on', () => {
  const tags = (bs: Box[]): string[] => [...new Set(bs.map((b) => b.tag))].sort() as string[];
  assert.deepEqual(tags(perimeter(10, 6).boxes), ['cap', 'perimeter']);
  assert.deepEqual(tags(crate(0, 0).boxes), ['crate']);
  assert.equal(stack(0, 0).boxes.length, 2);
  const run = wallRun({ fixed: 0, from: 0, to: 10, alongX: true, h: 3, color: PALETTE.wall, gaps: [{ at: 3, kind: 'door' }, { at: 7, kind: 'window' }] });
  assert.deepEqual(tags(run.boxes), ['cap', 'lintel', 'sill', 'wall']);
  assert.ok(stairs({ x0: 0, x1: 2, z0: 0, z1: 8, axis: 'z', hiAt: 0, yHi: 3, yLo: 0, color: PALETTE.ramp }).ramps.length === 1);
});

test('a wall run leaves a doorway a body fits through and a window it does not', () => {
  const run = wallRun({ fixed: 0, from: 0, to: 10, alongX: true, h: 3, color: PALETTE.wall, gaps: [{ at: 3, kind: 'door' }, { at: 7, kind: 'window' }] });
  const w = compile({ rules: { id: 93, name: 'Wall' }, half: 12, parts: [run], spawns: [] });
  const through = (x: number): boolean => {
    const b = newBody(x, 0, -3);
    for (let i = 0; i < 180; i++) stepBody(w, b, { fwd: 1, side: 0, yaw: Math.PI, jump: false, sprint: false, crouch: false }, SIM_DT);
    return b.z > 1;
  };
  assert.ok(through(3), 'through the door');
  assert.ok(!through(7), 'not through the window');
  assert.ok(!through(5), 'not through the wall');
});

const walkTo = (w: ReturnType<typeof compile>, x: number, z: number, yaw: number, ticks = 240): { x: number; z: number } => {
  const b = newBody(x, 0, z);
  for (let i = 0; i < ticks; i++) stepBody(w, b, { fwd: 1, side: 0, yaw, jump: false, sprint: false, crouch: false }, SIM_DT);
  return b;
};
const world = (parts: Part[]) => compile({ rules: { id: 95, name: 'Part' }, half: 30, parts, spawns: [] });

test('a deck has its slab and an open rail, and the rail leaves the gaps it is given', () => {
  const rect = { x0: 0, x1: 8, z0: 0, z1: 8 };
  const closed = deck({ rect, y: 1, thick: 1, color: PALETTE.deck, rail: { color: PALETTE.rail, h: 1.1 } });
  const gapped = deck({ rect, y: 1, thick: 1, color: PALETTE.deck, rail: { color: PALETTE.rail, h: 1.1, gapsAt: [{ side: 's', at: 4, w: 2 }] } });
  assert.equal(closed.boxes.filter((b) => b.tag === 'rail').length, 4);
  assert.equal(gapped.boxes.filter((b) => b.tag === 'rail').length, 5);
  assert.ok(closed.boxes.filter((b) => b.tag === 'rail').every((b) => b.open));
  assert.equal(closed.boxes.find((b) => b.tag === 'deck')!.y1, 1);
  const south = gapped.boxes.filter((b) => b.tag === 'rail' && b.z1 < 1);
  assert.ok(south.length === 2 && south.every((b) => b.x1 <= 3 || b.x0 >= 5), 'nothing across x 3 to 5 on the south edge');
});

test('a room has walls, a door a body fits through and a roof', () => {
  const r = room({ rect: { x0: -5, x1: 5, z0: -5, z1: 5 }, h: 3, color: PALETTE.wall, doors: { s: [{ at: 0, kind: 'door' }] }, roof: { y: 3, thick: 0.3, color: PALETTE.wall } });
  assert.ok(r.boxes.some((b) => b.tag === 'roof') && r.boxes.some((b) => b.tag === 'lintel'));
  const w = world([r]);
  assert.ok(walkTo(w, 0, -9, Math.PI).z > 3, 'in through the door');
  assert.ok(walkTo(w, 3, -9, Math.PI).z < -4, 'stopped by the wall beside it');
});

test('a corridor walks end to end between its walls and keeps its roof', () => {
  const c = corridor({ from: -10, to: 10, at: 0, alongX: true, width: 2, h: 3, color: PALETTE.wall, roof: true });
  assert.ok(c.boxes.some((b) => b.tag === 'roof'));
  const w = world([c]);
  const end = walkTo(w, -12, 0, -Math.PI / 2, 300);
  assert.ok(end.x > 9, `reached x ${end.x}`);
  assert.ok(Math.abs(end.z) < 1);
});

test('merge puts the boxes and the ramps of several parts together in order', () => {
  const flight = stairs({ x0: 0, x1: 2, z0: 0, z1: 8, axis: 'z', hiAt: 0, yHi: 3, yLo: 0, color: PALETTE.ramp });
  const m = merge(crate(0, 0), pillar(5, 5), flight);
  assert.equal(m.boxes.length, 1 + 1 + flight.boxes.length);
  assert.equal(m.ramps.length, 1);
  assert.deepEqual(m.boxes.slice(0, 2).map((b) => b.tag), ['crate', 'pillar']);
});
