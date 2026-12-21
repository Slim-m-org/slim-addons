import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_COUNT, worldOf } from '../src/maps.ts';
import { defOf, REGISTRY } from '../src/mapkit/registry.ts';
import { both, mirrorX, crate } from '../src/mapkit/parts.ts';
import { validateMap, type ValidateOpts } from '../src/mapkit/validate.ts';
import { kindOf } from '../src/boxkind.ts';
import { LOOKS, finishOf } from '../src/render/looks.ts';
import { contactDecal, paintGeometry } from '../src/render/paint.ts';
import { buildFixture, FIXTURE_ATTACK, FIXTURE_DEF, FIXTURE_DEFEND, FIXTURE_ID, FIXTURE_SITES } from './fixturemap.ts';

const opts = (): ValidateOpts => ({ rules: FIXTURE_DEF.rules, symmetry: FIXTURE_DEF.symmetry, teams: FIXTURE_DEF.teams?.(), objectives: FIXTURE_DEF.objectives?.(), fairness: FIXTURE_DEF.fairness });
const tris = (g: { getAttribute(n: string): { count: number } }): number => g.getAttribute('position').count / 3;

test('the fixture map is not shipped: no wire id, not in the registry, the id falls back to Arena', () => {
  assert.ok(FIXTURE_ID >= MAP_COUNT);
  assert.ok(!REGISTRY.some((d) => d.id === FIXTURE_ID || d.label === FIXTURE_DEF.label));
  assert.equal(defOf(FIXTURE_ID), REGISTRY[0]);
  assert.equal(worldOf(FIXTURE_ID).id, 0);
});

test('the fixture map passes every check of its rule set with no finding at all', () => {
  const r = validateMap(buildFixture(), opts());
  assert.deepEqual(r.findings, [], JSON.stringify(r.findings));
});

test('the fixture map reports the numbers a bomb map is judged by', () => {
  const m = validateMap(buildFixture(), opts()).metrics;
  assert.equal(m.spawnSight, 0);
  assert.ok(m.spawnPathMin >= 40, `sides are ${m.spawnPathMin} m apart on foot`);
  assert.equal(m.objectives.length, FIXTURE_SITES.length);
  for (const o of m.objectives) assert.ok(o.seconds[1] < o.seconds[0] && o.ratio >= 1 && o.ratio <= 3, `${o.name}: ${o.seconds} s`);
  assert.ok(m.coverShare >= 0.15);
  assert.ok(m.sightMax < buildFixture().sight);
  assert.equal(m.symmetryMismatch, 0);
  assert.equal(m.openWallTops + m.outOfBounds + m.ledgesTooHigh + m.sealedNodes + m.rampsBlocked + m.trapNodes, 0);
  assert.ok(m.ledgesJump > 0, 'the decks and crates are reached by a jump, which the fixture is meant to exercise');
  assert.ok(m.boxes <= FIXTURE_DEF.budgets.boxes && m.navNodes <= FIXTURE_DEF.budgets.navNodes);
});

test('the validator answers the same twice on the fixture map', () => {
  assert.deepEqual(validateMap(buildFixture(), opts()), validateMap(buildFixture(), opts()));
});

test('every box a part made carries a tag, and the renderer knows the kind of every solid one', () => {
  for (const b of buildFixture().boxes) {
    if (b.pane || b.hidden) continue;
    assert.ok(b.tag !== undefined, `an untagged box at ${b.x0},${b.z0}`);
    if (!b.ramp) assert.ok(kindOf(b) !== undefined, `no kind for tag ${b.tag} at ${b.x0},${b.z0}`);
  }
});

test('the fixture map is drawn through the registry render hook with no scene edit, and its paint stays in budget', () => {
  const world = buildFixture();
  const raw = FIXTURE_DEF.render.meshes(world);
  const finish = finishOf(LOOKS[0]);
  const dull = paintGeometry(raw.dull, world, finish, FIXTURE_ID);
  const metal = paintGeometry(raw.metal, world, finish, FIXTURE_ID + 50);
  assert.ok(tris(dull.geometry) > 1000 && tris(dull.geometry) < 50000, `${tris(dull.geometry)} dull triangles`);
  assert.ok(tris(metal.geometry) < 20000);
  for (const g of [raw.dull, raw.metal, raw.glow, dull.geometry, metal.geometry]) {
    const a = g.getAttribute('position');
    if (a.count) assert.ok(Array.from(a.array as Float32Array).every(Number.isFinite), 'a NaN vertex');
  }
  const decal = contactDecal(world, finish);
  assert.ok(!decal || tris(decal) / (tris(raw.dull) + tris(raw.metal)) <= 0.1);
  assert.ok(FIXTURE_DEF.render.overview.radius > 0 && FIXTURE_DEF.render.surround(world, LOOKS[0]).length > 0);
});

test('both sides start on their own half, facing the middle', () => {
  for (const s of FIXTURE_ATTACK) assert.ok(s.z < 0);
  for (const s of FIXTURE_DEFEND) assert.ok(s.z > 0);
});

test('mirrorX is its own inverse and both() doubles a part', () => {
  const part = crate(-6, -5);
  assert.deepEqual(mirrorX(mirrorX(part)), part);
  assert.equal(both(part).boxes.length, 2 * part.boxes.length);
  assert.equal(mirrorX(part).boxes[0].x0, 6 - 0.9);
});

test('wall, sill and lintel tags are drawn as the concrete block they are, not as a perimeter wall', () => {
  const walls = buildFixture().boxes.filter((b) => b.tag === 'wall' || b.tag === 'sill' || b.tag === 'lintel');
  assert.ok(walls.length > 20);
  for (const b of walls) assert.equal(kindOf(b), 'block');
});
