import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { ARMS_ORDER } from '../src/armsrace.ts';
import { ITEMS } from '../src/bomb/shop.ts';
import { killPay } from '../src/bomb/rules.ts';
import { BLADE, MELEE, MELEE_KINDS, PISTOL, RIFLE, SHOTGUN, SMG, SNIPER, STAB, WEAPONS } from '../src/combat.ts';
import { PRIMARIES, SECONDARIES } from '../src/loadout.ts';
import { shotName } from '../src/sound/mix.ts';
import { cratePool } from '../src/survival/gameuse.ts';
import { BOT_CLOSE, SPECS } from '../src/weapons/specs.ts';

const SRC = join(import.meta.dirname, '../src');

// Comments and the text of strings go before any looking, so neither can hide or fake a use.
function scrub(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, ' ')
    .replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? sources(p) : p.endsWith('.ts') ? [p] : [];
  });
}

// Where weapon numbers are the subject: the table, the specs and the recorded clips keyed by them.
const REGISTRY = /(?:^|\/)(combat\.ts|weapons\/[a-z]+\.ts|sound\/clips\.ts)$/;
const RAW = [
  /\b(?:weapon|w|wi|held|killer)\s*(?:===|!==)\s*\d+\b/,
  /\b\w*\.(?:weapon|w)\s*(?:===|!==)\s*\d+\b/,
  /\bWEAPONS\[\d+\]/,
  /\bSPECS\[\d+\]/,
  /\bweapon:\s*\d+\b/,
];

test('no consumer names a weapon by its raw number', () => {
  const found: string[] = [];
  for (const file of sources(SRC)) {
    if (REGISTRY.test(file)) continue;
    scrub(readFileSync(file, 'utf8')).split('\n').forEach((line, i) => {
      if (RAW.some((re) => re.test(line))) found.push(`${file.slice(SRC.length + 1)}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(found, []);
});

test('the scrubber lets a comment or a string hold a number without tripping the gate', () => {
  const line = scrub("const a = 1; // weapon === 4\nconst b = 'weapon === 4';").split('\n').join(' ');
  assert.ok(!RAW.some((re) => re.test(line)));
  assert.ok(RAW.some((re) => re.test(scrub('if (weapon === 4) go();'))));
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
  for (const i of [RIFLE, PISTOL, 8, MELEE, STAB]) assert.ok(!none.includes(i), `weapon ${i}`);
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
