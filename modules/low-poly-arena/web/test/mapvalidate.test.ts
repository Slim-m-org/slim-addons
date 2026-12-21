import test from 'node:test';
import assert from 'node:assert/strict';
import { stairs, crate, barrier, container, perimeter, wallRun, type Part } from '../src/mapkit/parts.ts';
import { compile, type MapSpec } from '../src/mapkit/spec.ts';
import { validateMap, type Report, type ValidateOpts } from '../src/mapkit/validate.ts';
import { PALETTE, type Ramp } from '../src/world.ts';
import { allMaps, reportOf } from './fixtures.ts';
import { CEILINGS } from './mapceilings.ts';
import { goodOpts, goodSpec, HALF, NORTH } from './mapspecs.ts';

const checks = (r: Report): string[] => [...new Set(r.findings.map((f) => f.check))];
const run = (spec: MapSpec, opts: ValidateOpts = goodOpts()): Report => validateMap(compile(spec), opts);
const withParts = (extra: Part[], more: Partial<MapSpec> = {}): MapSpec => ({ ...goodSpec(), ...more, parts: [...goodSpec().parts, ...extra] });

for (const d of allMaps()) {
  test(`${d.label}: no finding past what the map has today`, () => {
    const r = reportOf(d);
    const { max, min } = CEILINGS[d.id];
    const m = r.metrics as unknown as Record<string, number>;
    for (const [k, v] of Object.entries(max)) {
      const got = k === 'objectiveSeconds' ? Math.max(0, ...r.metrics.objectives.flatMap((o) => o.seconds)) : m[k];
      assert.ok(got <= v, `${k} is ${got}, past its ceiling of ${v}`);
    }
    for (const [k, v] of Object.entries(min)) assert.ok(m[k] >= v, `${k} is ${m[k]}, under its floor of ${v}`);
    assert.ok(r.metrics.boxes <= d.budgets.boxes && r.metrics.navNodes <= d.budgets.navNodes, `box or nav budget passed: ${r.metrics.boxes} boxes, ${r.metrics.navNodes} nodes`);
  });

  test(`${d.label}: every error finding is one the map is known to have`, () => {
    const errors = reportOf(d).findings.filter((f) => f.severity === 'error').map((f) => f.check);
    assert.deepEqual([...new Set(errors)].sort(), KNOWN_ERRORS[d.id] ?? []);
  });
}

// The two real faults the validator found on shipped maps: the sides' spawns see down Quarry Gate's middle street, and a Brine Works pickup sits inside a stair run.
const KNOWN_ERRORS: Record<number, string[]> = { 2: ['pickup'], 5: ['spawn-sight'] };

test('Quarry Gate: defenders reach both sites first, and both ratios stay in the fairness band', () => {
  const r = reportOf(allMaps()[5]);
  assert.equal(r.metrics.objectives.length, 2);
  for (const o of r.metrics.objectives) assert.ok(o.seconds[1] < o.seconds[0] && o.ratio >= 1 && o.ratio <= 3, `${o.name}: ${o.seconds} s`);
});

test('survival maps: every opening and the exit pad can be walked to from the spawn hall', () => {
  for (const d of allMaps().filter((x) => x.rules === 'survival')) {
    const r = reportOf(d);
    assert.equal(r.metrics.objectivesStranded, 0, d.label);
    assert.ok(r.metrics.objectives.length > 10, `${d.label} lists its openings`);
  }
});

test('a good small map has no finding at all', () => {
  const r = run(goodSpec());
  assert.deepEqual(r.findings, [], JSON.stringify(r.findings));
});

const bad = (name: string, check: string, build: () => Report): void => {
  test(`bad spec: ${name}`, () => assert.ok(checks(build()).includes(check), `no ${check} finding: ${JSON.stringify(checks(build()))}`));
};

bad('a spawn inside a wall', 'spawn-blocked', () => run({ ...goodSpec(), spawns: [...goodSpec().spawns, { x: -8, y: 0, z: 0, yaw: 0 }] }));
bad('a spawn floating above the floor', 'spawn-floor', () => run({ ...goodSpec(), spawns: [...goodSpec().spawns, { x: 8, y: 2, z: 8, yaw: 0 }] }));
bad('a spawn outside the map', 'spawn-bounds', () => run({ ...goodSpec(), spawns: [...goodSpec().spawns, { x: HALF + 0.5, y: 0, z: 0, yaw: 0 }] }));
bad('two spawns on top of each other', 'spawn-gap', () => run({ ...goodSpec(), spawns: [...goodSpec().spawns, { ...NORTH[0], x: NORTH[0].x + 0.3 }] }));
bad('spawns that see each other', 'spawn-sight', () => run({ ...goodSpec(), parts: [perimeter(HALF, 6), crate(0, 0)] }));
bad('sides that are too close on foot', 'spawn-path', () => run(goodSpec(), { ...goodOpts(), minSpawnPath: 200 }));

const sealed = (): Part => ({ ...wallRunBox(), ramps: [] });
function wallRunBox(): Part {
  const room = [wallRun({ fixed: 6, from: 5, to: 11, alongX: true, h: 4, color: PALETTE.wall }), wallRun({ fixed: 11, from: 5, to: 11, alongX: true, h: 4, color: PALETTE.wall }), wallRun({ fixed: 5, from: 6, to: 11, alongX: false, h: 4, color: PALETTE.wall }), wallRun({ fixed: 11, from: 6, to: 11, alongX: false, h: 4, color: PALETTE.wall })];
  return { boxes: room.flatMap((p) => p.boxes).concat([{ x0: 4.7, x1: 11.3, z0: 5.7, z1: 11.3, y0: 4, y1: 4.5, color: PALETTE.wall }]), ramps: [] };
}
bad('a site in a sealed room', 'objective-island', () => run(withParts([sealed()]), { ...goodOpts(), objectives: [{ name: 'site', x: 8, y: 0, z: 8, kind: 'site' }] }));
bad('a sealed room is an island', 'island', () => run(withParts([sealed()])));

const tower = (): Part => ({ boxes: [{ x0: 4, x1: 10, z0: 4, z1: 10, y0: 0, y1: 3.2, color: PALETTE.deck }], ramps: [] });
bad('a platform behind a ledge taller than a jump and mantle', 'ledge-too-high', () => run(withParts([tower()])));

const lowRoof = (): Part => ({ boxes: [{ x0: 2, x1: 12, z0: -12, z1: -9, y0: 1.5, y1: 1.8, color: PALETTE.wall }], ramps: [] });
bad('a ceiling too low to stand under', 'low-ceiling', () => run(withParts([lowRoof()])));

// A perimeter low enough to jump onto, with its caps taken off.
const lowWall = (): Part => ({ boxes: perimeter(HALF, 2).boxes.filter((b) => !b.pane), ramps: [] });
bad('a low outer wall with no cap over it', 'wall-top', () => run({ ...goodSpec(), parts: [lowWall(), ...goodSpec().parts.slice(1)] }));
bad('standable floor outside the field', 'out-of-bounds', () => run({ ...goodSpec(), rules: { ...goodSpec().rules, navHalf: HALF + 4 } }));
bad('a pickup inside a crate', 'pickup', () => run({ ...goodSpec(), pickups: [{ kind: 0, x: -6, y: 0.4, z: -5 }] }));
bad('a pickup out of reach', 'pickup', () => run({ ...goodSpec(), pickups: [{ kind: 1, x: 8, y: 3.2, z: 8 }], parts: [...goodSpec().parts, tower()] }));
bad('too little cover', 'cover', () => run({ ...goodSpec(), parts: [perimeter(HALF, 6), ...goodSpec().parts.slice(1, 4)] }, { ...goodOpts(), minSpawnPath: 0 }));
bad('a sight line longer than a bot sees', 'sightline', () => run({ ...goodSpec(), rules: { ...goodSpec().rules, sight: 10 } }));
bad('an objective one side reaches far sooner', 'objective-fair', () => run(goodSpec(), { ...goodOpts(), fairness: { min: 0.9, max: 1.1 }, objectives: [{ name: 'site', x: -10, y: -0, z: 11, kind: 'site' }] }));

const ramp: Ramp = { x0: -2, x1: 2, z0: 6, z1: 12, axis: 'z', hiAt: 6, yHi: 2, yLo: 0, color: PALETTE.ramp };
const deckAt = (): Part => ({ boxes: [{ x0: -2, x1: 2, z0: 3, z1: 6, y0: 0, y1: 2, color: PALETTE.deck }], ramps: [] });
bad('a ramp walled off part way up', 'ramp-blocked', () => run(withParts([deckAt(), stairs(ramp), container({ x0: -3, x1: 3, z0: 9, z1: 9.6 }, 3)], { pickups: [] })));

test('an asymmetric map is caught against its declared symmetry, and a symmetric one is not', () => {
  const ring = (extra: Part[]): MapSpec => ({ rules: { id: 91, name: 'Ring' }, half: HALF, parts: [perimeter(HALF, 6), crate(6, 3), crate(-3, 6), crate(-6, -3), crate(3, -6), ...extra], spawns: [{ x: 0, y: 0, z: 0, yaw: 0 }] });
  const o: ValidateOpts = { rules: 'ffa', symmetry: 'rot4', minCover: 0 };
  assert.equal(run(ring([]), o).metrics.symmetryMismatch, 0);
  const r = run(ring([barrier({ x0: 7, x1: 9, z0: 7, z1: 8 })]), o);
  assert.ok(r.metrics.symmetryMismatch > 0 && checks(r).includes('symmetry'));
});

test('the validator gives the same answer twice', () => {
  const a = run(goodSpec());
  assert.deepEqual(run(goodSpec()), a);
});
