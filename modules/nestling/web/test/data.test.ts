import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BIRDS } from '../src/data/index.ts';
import { GOALS, PRIVATE, WEATHER } from '../src/data/season.ts';
import { describeBird, describeFx } from '../src/rules/describe.ts';
import { costTotal } from '../src/rules/bonus.ts';
import { HABS, SLOTS, type Fx } from '../src/rules/types.ts';

test('there are at least 90 birds with their own names and species', () => {
  assert.ok(BIRDS.length >= 90);
  assert.equal(new Set(BIRDS.map((b) => b.id)).size, BIRDS.length);
  assert.equal(new Set(BIRDS.map((b) => b.name)).size, BIRDS.length);
  assert.equal(new Set(BIRDS.map((b) => b.latin)).size, BIRDS.length);
});

test('every bird id is kebab case and is in the species list the art is drawn from', () => {
  const species = readFileSync(new URL('../../../../../g8-tmp/birds/species.txt', import.meta.url), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('|')[0].trim());
  for (const b of BIRDS) {
    assert.match(b.id, /^[a-z]+(-[a-z]+)*$/);
    assert.ok(species.includes(b.id), `${b.id} is not in species.txt`);
  }
});

test('every bird has a sensible shape: habitats, cost, nest, points and a short fact', () => {
  for (const b of BIRDS) {
    assert.ok(b.habs.length >= 1 && b.habs.every((h) => HABS.includes(h)), b.id);
    assert.ok(costTotal(b.cost) >= 1 && costTotal(b.cost) <= 5, `${b.id} cost`);
    assert.ok(b.cap >= 0 && b.cap <= 4, `${b.id} cap`);
    assert.ok(b.pts >= 0 && b.pts <= 9, `${b.id} pts`);
    assert.ok(b.blurb.length > 20 && b.blurb.length <= 110, `${b.id} blurb ${b.blurb.length}`);
    assert.ok(!/[^\x20-\x7e]/.test(b.blurb + b.name), `${b.id} is plain ascii`);
  }
});

test('the four habitats each have a fair share of birds', () => {
  for (const h of HABS) assert.ok(BIRDS.filter((b) => b.habs.includes(h)).length >= 22, h);
});

test('every bird that reacts or scores at the end says so in words, and the words are not empty', () => {
  for (const b of BIRDS) {
    const t = describeBird(b);
    if (b.ab || b.end) assert.ok(t.length > 6, b.id);
  }
});

function walk(fx: Fx, seen: Set<string>): void {
  seen.add(fx.k);
  if (fx.k === 'swap' || fx.k === 'sell') walk(fx.get, seen);
  if (fx.k === 'all') walk(fx.fx, seen);
  if (fx.k === 'if') fx.then.forEach((f) => walk(f, seen));
}

test('the small set of effects is really used, and every one can be described', () => {
  const seen = new Set<string>();
  for (const b of BIRDS) b.ab?.fx.forEach((f) => { walk(f, seen); assert.ok(describeFx(f).length > 3); });
  for (const k of ['food', 'take', 'egg', 'draw', 'pts', 'echo', 'swap', 'sell', 'all', 'if']) assert.ok(seen.has(k), `no bird uses ${k}`);
  const events = new Set(BIRDS.map((b) => b.ab?.on));
  for (const e of ['play', 'forage', 'welcome', 'nest', 'study', 'egg', 'dusk']) assert.ok(events.has(e as never), `no bird listens to ${e}`);
});

test('there is a spread of costs, sizes and end-of-game scorers', () => {
  assert.ok(BIRDS.filter((b) => b.end).length >= 8);
  for (const s of ['S', 'M', 'L']) assert.ok(BIRDS.filter((b) => b.size === s).length >= 15);
  assert.ok(BIRDS.filter((b) => b.cap === 0).length <= 3);
  assert.ok(SLOTS === 4);
});

test('weather, goals and private goals are all different and complete', () => {
  for (const list of [WEATHER, GOALS, PRIVATE]) assert.equal(new Set(list.map((x) => x.id)).size, list.length);
  assert.ok(WEATHER.length >= 10 && GOALS.length >= 10 && PRIVATE.length >= 10);
  for (const p of PRIVATE) assert.ok(p.tiers.every(([, pts], i, a) => i === 0 || pts > a[i - 1][1]), p.id);
});
