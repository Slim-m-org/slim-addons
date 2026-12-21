import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { ARMS_ORDER } from '../src/armsrace.ts';
import { ITEMS } from '../src/bomb/shop.ts';
import { killPay } from '../src/bomb/rules.ts';
import { BLADE, MELEE, MELEE_KINDS, PISTOL, RIFLE, SENTRY_GUN, SHOTGUN, SMG, SNIPER, STAB, WEAPONS } from '../src/combat.ts';
import { PRIMARIES, SECONDARIES } from '../src/loadout.ts';
import { shotName } from '../src/sound/mix.ts';
import { cratePool } from '../src/survival/gameuse.ts';
import { scrub } from './scrub.ts';
import { BOT_CLOSE, SPECS } from '../src/weapons/specs.ts';

const SRC = join(import.meta.dirname, '../src');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? sources(p) : p.endsWith('.ts') ? [p] : [];
  });
}

// Where weapon numbers are the subject: the table, the specs and the recorded clips keyed by them.
const REGISTRY = /(?:^|\/)(combat\.ts|weapons\/[a-z]+\.ts|sound\/clips\.ts)$/;
// Whole words only: `kitePath` and `heldMs` are not weapons, and `q.w` is whatever q says it is.
const WORD = String.raw`(?:weapons?|weaponId|wi|held|loadout|kit|primar(?:y|ies)|secondar(?:y|ies))`;
const CLAIM = String.raw`(?:claim|rec|shot|kill|feed)\.w`;
const NAME = String.raw`(?:\w+\.weapon|${CLAIM}|\b(?:weapon|weaponId|wi|held)\b)`;
const CMP = String.raw`(?:===|!==|==|!=)`;
const TABLES = 'WEAPONS|SPECS|HIP|AIM_Z|HEAVY|SHOT_GAIN|CYCLES|CYCLE_SECS|GUN_MAKERS';
// A name that is a weapon, a set of them, or ends in one in camel or snake case.
const WEAPONISH = /^(?:weapons?|weaponId|wi|held|loadout|kit|primar(?:y|ies)|secondar(?:y|ies)|\w*[a-z](?:Weapons?|Loadout|Kit)|\w*_(?:WEAPONS?|LOADOUT|KIT|CRATE)|(?:WEAPONS?|PRIMARIES|SECONDARIES)_\w+)$/i;
const RAW: RegExp[] = [
  new RegExp(String.raw`${NAME}\s*${CMP}\s*\d+\b`),
  new RegExp(String.raw`\b\d+\s*${CMP}\s*${NAME}`),
  new RegExp(String.raw`\b(?:${TABLES})\[\s*\d+\s*\]`),
  new RegExp(String.raw`\b${WORD}\s*:\s*\d+\b`),
  new RegExp(String.raw`\b\w*${WORD}\.(?:includes|has|indexOf)\(\s*\d+\s*\)`),
  new RegExp(String.raw`\[\s*\d+(?:\s*,\s*\d+)*\s*\]\s*\.includes\(\s*${NAME}\s*\)`),
  new RegExp(String.raw`\b(?:weapon|weaponId|held)\s*=\s*\d+\b`),
];

// A numeric array or set assigned to a name that says it holds weapons.
function weaponLists(code: string): string[] {
  const found: string[] = [];
  for (const m of code.matchAll(/(?:^|[\s;{(])(?:this\.)?([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=\s*(?:new Set\()?\[\s*-?\d/g)) if (WEAPONISH.test(m[1])) found.push(`${m[1]} holds numbers`);
  return found;
}

// A `case N:` under a switch whose subject names a weapon.
function switchCases(code: string): string[] {
  const out: string[] = [];
  for (const m of code.matchAll(new RegExp(String.raw`switch\s*\(([^)]*)\)\s*\{`, 'g'))) {
    if (!new RegExp(NAME).test(m[1])) continue;
    let depth = 1;
    let j = (m.index ?? 0) + m[0].length;
    const start = j;
    while (j < code.length && depth > 0) depth += code[j] === '{' ? 1 : code[j] === '}' ? -1 : 0, j++;
    for (const c of code.slice(start, j).matchAll(/\bcase\s+\d+\s*:/g)) out.push(`${m[1].trim()}: ${c[0]}`);
  }
  return out;
}

export function rawWeaponUses(text: string): string[] {
  const code = scrub(text);
  const lines = code.split('\n').flatMap((line, i) => (RAW.some((re) => re.test(line)) ? [`${i + 1}: ${line.trim()}`] : []));
  return [...lines, ...weaponLists(code), ...switchCases(code).map((c) => `switch ${c}`)];
}

test('no consumer names a weapon by its raw number', () => {
  const found = sources(SRC).filter((f) => !REGISTRY.test(f)).flatMap((f) => rawWeaponUses(readFileSync(f, 'utf8')).map((u) => `${f.slice(SRC.length + 1)}:${u}`));
  assert.deepEqual(found, []);
});

test('the gate sees every way of writing a raw weapon number, and nothing a comment or string holds', () => {
  const caught = [
    'if (weapon === 4) go();', 'if (4 === weapon) go();', 'if (claim.w != 3) go();', 'if (rec.w == 7) go();',
    'const a = WEAPONS[3];', 'x.weapon = 2; const y = { weapon: 5 };', 'const keepWeapons = new Set([1, 2]);', 'const loadout = [0, 1];',
    'if ([1, 2].includes(weapon)) go();', 'if (weapons.has(4)) go();', 'if (loadout.includes(3)) go();', 'if (4 === rec.w) go();', 'if (me.weapon == 3) go();', 'function f(held = 0) {}', 'switch (weapon) { case 3: go(); }', 'const t = `${weapon === 3 ? 1 : 2}`;',
  ];
  for (const c of caught) assert.ok(rawWeaponUses(c).length > 0, c);
  const clean = ["// weapon === 4", "const s = 'weapon === 4';", "const s = `weapon === 4`;", 'const r = /weapon === 4/;', '/* WEAPONS[3] */', 'switch (kind) { case 3: go(); }', 'if (weapon === SNIPER) go();', 'if (count === 3) go();', 'if (q.w === 1) go();', 'if (keys.has(0)) go();', 'if ([0, 1].includes(team)) go();', 'const kitePath = [1, 2];', 'const heldMs = 5;', 'if (held === SNIPER) go();'];
  for (const c of clean) assert.deepEqual(rawWeaponUses(c), [], c);
});

test('every spec sits at its own index in the weapon table', () => {
  assert.equal(SPECS.length, WEAPONS.length);
  SPECS.forEach((s, i) => assert.equal(s.id, i));
});

test('named ids point at the weapons they say', () => {
  assert.equal(WEAPONS[RIFLE].name, '7.62 Assault Rifle');
  assert.equal(WEAPONS[SHOTGUN].name, '12-Gauge Pump');
  assert.deepEqual([...MELEE_KINDS], [BLADE, MELEE, STAB]);
  for (const k of MELEE_KINDS) assert.ok(WEAPONS[k].melee);
});

test('the buy menu names each gun as the weapon table does, with the prices it always had', () => {
  const was = [600, 900, 1200, 1300, 2000, 2700, 3100, 4700];
  const guns = ITEMS.filter((i) => i.weapon !== undefined);
  assert.deepEqual(guns.map((i) => i.price), was);
  for (const i of guns) assert.equal(i.name, WEAPONS[i.weapon as number].name);
  assert.deepEqual(guns.map((i) => i.weapon), [12, 13, SMG, SHOTGUN, 11, RIFLE, 5, SNIPER]);
});

test('the loadout lists, the arms race ladder and the crate use the ids they used', () => {
  assert.deepEqual([...PRIMARIES], [0, 4, 11, 5, 14, 6]);
  assert.deepEqual([...SECONDARIES], [1, 3, 12, 13, 7]);
  assert.deepEqual(ARMS_ORDER, [3, 12, 4, 11, 0, 1, 14, 5, 13, 6, 2, 7]);
});

test('the crate never deals the starting gun, the sidearm or what is never held', () => {
  const none = cratePool(0);
  for (const i of [RIFLE, PISTOL, SENTRY_GUN, MELEE, STAB]) assert.ok(!none.includes(i), `weapon ${i}`);
  assert.deepEqual(SPECS.flatMap((s, i) => (s.noCrate ? [i] : [])), [0, 3, 8, 9, 10]);
});

test('what a kill pays follows the competitive reward table', () => {
  assert.deepEqual([BLADE, MELEE, STAB].map(killPay), [1500, 1500, 1500]);
  assert.deepEqual([SHOTGUN, SMG, SNIPER, PISTOL].map(killPay), [900, 600, 100, 300]);
});

test('the sound names of the strike and the thrust are what they were', () => {
  assert.deepEqual([MELEE, STAB, 4].map(shotName), ['swing', 'shot7', 'shot4']);
});

test('bots keep the ranges they had', () => {
  assert.equal(BOT_CLOSE, 8.5);
  assert.deepEqual(SPECS.flatMap((s, i) => (s.bot ? [[i, s.bot]] : [])), [[1, { fireWithin: 11 }], [2, { closeBelow: 14 }], [7, { fireWithin: 2 }]]);
});

test('the wall guns of the survival maps are named by id, and what they sell is a real weapon', () => {
  for (const f of ['survival/frostline.ts', 'survival/square.ts']) {
    const text = readFileSync(join(SRC, f), 'utf8');
    assert.deepEqual(text.match(/st\(\d+, 'wall',[^\n]*, \d+, '/g) ?? [], [], f);
  }
});
