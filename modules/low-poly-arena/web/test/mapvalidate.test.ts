import test from 'node:test';
import assert from 'node:assert/strict';
import { stairs, crate, barrier, container, perimeter, wallRun, type Part } from '../src/mapkit/parts.ts';
import { compile, type MapSpec } from '../src/mapkit/spec.ts';
import { validateMap, type Report, type ValidateOpts } from '../src/mapkit/validate.ts';
import { buildNav } from '../src/nav.ts';
import { PALETTE, type Ramp } from '../src/world.ts';
import { SIM_DT } from '../src/consts.ts';
import { newBody, stepBody } from '../src/physics.ts';
import { allMaps, reportOf } from './fixtures.ts';
import { CEILINGS } from './mapceilings.ts';
import { goodOpts, goodSpec, HALF, NORTH } from './mapspecs.ts';

const checks = (r: Report): string[] => [...new Set(r.findings.map((f) => f.check))];
const run = (spec: MapSpec, opts: ValidateOpts = goodOpts()): Report => validateMap(compile(spec), opts);
const withParts = (extra: Part[], more: Partial<MapSpec> = {}): MapSpec => ({ ...goodSpec(), ...more, parts: [...goodSpec().parts, ...extra] });

for (const d of allMaps()) {
  test(`${d.label}: every validator number is pinned and has not moved`, () => {
    const r = reportOf(d);
    const { max, min } = CEILINGS[d.id];
    const m = r.metrics as unknown as Record<string, number>;
    const got: Record<string, number> = { ...m, objectiveSeconds: Math.max(0, ...r.metrics.objectives.flatMap((o) => o.seconds)) };
    for (const [k, v] of Object.entries(got)) {
      if (k === 'objectives' || (k === 'objectiveSeconds' && r.metrics.objectives.length === 0)) continue;
      assert.ok(k in max || k in min, `${k} is not in the ceilings table for map ${d.id}`);
      assert.equal(v, (max[k] ?? min[k]), `${k} is ${v}; the table pins ${max[k] ?? min[k]}, so edit it in the same change`);
    }
    for (const k of [...Object.keys(max), ...Object.keys(min)]) assert.ok(k in got, `the table pins ${k}, which the validator no longer reports`);
    assert.ok(r.metrics.boxes <= d.budgets.boxes && r.metrics.navNodes <= d.budgets.navNodes, `box or nav budget passed: ${r.metrics.boxes} boxes, ${r.metrics.navNodes} nodes`);
  });

  test(`${d.label}: every error finding is one the map is known to have`, () => {
    const errors = reportOf(d).findings.filter((f) => f.severity === 'error').map((f) => f.check);
    assert.deepEqual([...new Set(errors)].sort(), KNOWN_ERRORS[d.id] ?? []);
  });
}

// The two real faults the validator found on shipped maps: the sides' spawns see down Quarry Gate's middle street, and a Brine Works pickup sits inside a stair run.
const KNOWN_ERRORS: Record<number, string[]> = { 2: ['pickup-blocked'], 5: ['spawn-sight'] };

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
bad('a pickup inside a crate', 'pickup-blocked', () => run({ ...goodSpec(), pickups: [{ kind: 0, x: -6, y: 0, z: -5 }] }));
bad('a pickup floating above the floor', 'pickup-floor', () => run({ ...goodSpec(), pickups: [{ kind: 0, x: 0, y: 2, z: 6 }] }));
bad('two pickups close together', 'pickup-gap', () => run({ ...goodSpec(), pickups: [{ kind: 0, x: 0, y: 0, z: 6 }, { kind: 1, x: 0.5, y: 0, z: 6 }] }));
bad('a pickup out of reach', 'pickup-island', () => run({ ...goodSpec(), pickups: [{ kind: 1, x: 8, y: 3.2, z: 8 }], parts: [...goodSpec().parts, tower()] }));
bad('too little cover', 'cover', () => run({ ...goodSpec(), parts: [perimeter(HALF, 6), ...goodSpec().parts.slice(1, 4)] }, { ...goodOpts(), minSpawnPath: 0 }));
bad('a sight line longer than a bot sees', 'sightline', () => run({ ...goodSpec(), rules: { ...goodSpec().rules, sight: 10 } }));
bad('an objective one side reaches far sooner', 'objective-fair', () => run(goodSpec(), { ...goodOpts(), fairness: { min: 0.9, max: 1.1 }, objectives: [{ name: 'site', x: -10, y: -0, z: 11, kind: 'site' }] }));

const ramp: Ramp = { x0: -2, x1: 2, z0: 6, z1: 12, axis: 'z', hiAt: 6, yHi: 2, yLo: 0, color: PALETTE.ramp };
const deckAt = (): Part => ({ boxes: [{ x0: -2, x1: 2, z0: 3, z1: 6, y0: 0, y1: 2, color: PALETTE.deck }], ramps: [] });
bad('a ramp walled off part way up', 'ramp-blocked', () => run(withParts([deckAt(), stairs(ramp), container({ x0: -3, x1: 3, z0: 9, z1: 9.6 }, 3)], { pickups: [] })));

bad('a spawn with no walking node beside it', 'spawn-nav', () => run({ ...goodSpec(), rules: { ...goodSpec().rules, navHalf: 4 } }));
bad('a spawn sealed in a room', 'spawn-island', () => run(withParts([sealed()], { spawns: [...goodSpec().spawns, { x: 8, y: 0, z: 8, yaw: 0 }] })));
bad('an objective inside a crate', 'objective-blocked', () => run(goodSpec(), { ...goodOpts(), objectives: [{ name: 'site', x: -6, y: 0, z: -5, kind: 'site' }] }));

const wall = (): Part => wallRun({ fixed: -8, from: -HALF, to: HALF, alongX: true, h: 4, t: 0.6, color: PALETTE.wall });
const cut = (): MapSpec => ({ ...goodSpec(), parts: [perimeter(HALF, 6), wall(), crate(-6, -5), crate(6, 5)], pickups: [] });
bad('sides split by a wall with no way through', 'spawn-path', () => run(cut(), { ...goodOpts(), minSpawnPath: 0 }));
bad('an objective one side cannot reach is never a pass on fairness', 'objective-unreachable', () => run(cut(), { ...goodOpts(), minSpawnPath: 0, fairness: { min: 0.5, max: 2 }, objectives: [{ name: 'site', x: 0, y: 0, z: 8, kind: 'site' }] }));

// The flight and its head, with every step down from the head taken out of the walk, as a nav that cannot descend would leave it.
const upOnly = (): Report => {
  const spec = withParts([deckAt(), stairs(ramp)], { pickups: [] });
  const w = compile(spec);
  const nav = buildNav(w);
  nav.forEach((n) => {
    if (n.y > 1.5) n.links = n.links.filter((j) => nav[j].y > 1.5);
  });
  return validateMap(w, { ...goodOpts(), nav });
};
bad('a ramp up to a head with no walk back down', 'ramp-one-way', upOnly);
bad('a place a body can walk onto but not off', 'trap', upOnly);

test('a window is too small to pass standing, crouched, jumping or crouched mid-jump', () => {
  const w = compile({ rules: { id: 94, name: 'Window' }, half: 20, parts: [wallRun({ fixed: 0, from: -10, to: 10, alongX: true, h: 3, color: PALETTE.wall, gaps: [{ at: 0, kind: 'window' }] })], spawns: [] });
  const tries: Array<[string, (t: number) => { jump: boolean; crouch: boolean }]> = [
    ['stand', () => ({ jump: false, crouch: false })], ['crouch', () => ({ jump: false, crouch: true })],
    ['jump', (t) => ({ jump: t > 0.3, crouch: false })], ['jump and crouch', (t) => ({ jump: t > 0.3, crouch: t > 0.3 })], ['crouch mid-jump', (t) => ({ jump: t > 0.3, crouch: t > 0.45 })], ['slide and jump', (t) => ({ jump: t > 0.6, crouch: t > 0.4 && t < 0.6 })],
  ];
  for (const [name, input] of tries) {
    const b = newBody(0, 0, -6);
    for (let i = 0; i < 300; i++) stepBody(w, b, { fwd: 1, side: 0, yaw: Math.PI, sprint: true, ...input(i * SIM_DT) }, SIM_DT);
    assert.ok(b.z < 0.5, `${name} got through the window to z ${b.z.toFixed(2)}`);
  }
});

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
