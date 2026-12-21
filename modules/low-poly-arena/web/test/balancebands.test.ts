import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ANVIL, COMET, CINDER, HUSH, LMG, MARKSMAN, PISTOL, RIFLE, SHOTGUN, SMG, SNIPER, SPINDLE, SUNLANCE, TRIAD, WEAPONS } from '../src/combat.ts';
import { ITEMS } from '../src/bomb/shop.ts';
import { PRIMARIES, SECONDARIES } from '../src/loadout.ts';
import { sim } from './balance.ts';
import { BANDS, dps, perShot, shotsToKill, tableRows, ttk } from './balancetable.ts';

// What a player can pick or buy; the crate guns are prizes in the zombie mode and never meet a player.
const CHOSEN = [...PRIMARIES, ...SECONDARIES, SNIPER].filter((w) => !WEAPONS[w].melee);
const AUTOS = [RIFLE, SMG, TRIAD, LMG, SPINDLE];
const PISTOLS = [PISTOL, ANVIL];

test('the SMG kills faster than the rifle inside 10 m, the rifle faster past 30 m, with every shot landing and with real aim', () => {
  for (const d of [3, 5, 8, 10]) assert.ok(ttk(SMG, d, 'body') < ttk(RIFLE, d, 'body'), `${d} m`);
  for (const d of [30, 45, 60, 90]) assert.ok(ttk(RIFLE, d, 'body') < ttk(SMG, d, 'body'), `${d} m`);
  assert.ok(sim(SMG, 6, true, false, 1500) < sim(RIFLE, 6, true, false, 1500), 'moving at 6 m');
  assert.ok(sim(RIFLE, 30, false, true, 1500) < sim(SMG, 30, false, true, 1500), 'aimed at 30 m');
});

test('only the bolt sniper, the crate rifle and a blast at arm reach kill with one body shot', () => {
  const oneShot = (w: number, d: number): boolean => shotsToKill(w, d, 'body') === 1;
  for (const w of WEAPONS.map((_, i) => i).filter((i) => !WEAPONS[i].melee && WEAPONS[i].name !== 'Sentry Gun')) {
    for (const d of [2, ...BANDS, 120]) {
      const meant = w === SNIPER || w === COMET || ((w === SHOTGUN || w === CINDER) && d <= 7);
      if (d <= WEAPONS[w].range) assert.equal(oneShot(w, d), meant, `${WEAPONS[w].name} at ${d} m`);
    }
  }
  const sniper = WEAPONS[SNIPER];
  assert.ok(sniper.damage * (sniper.limbMul ?? 1) < 100, 'a leg shot from the sniper does not kill');
  assert.ok(shotsToKill(MARKSMAN, 15, 'head') === 2 && shotsToKill(MARKSMAN, 15, 'body') === 3, 'the marksman needs a second shot even to the head');
});

test('the pistols never out-damage an automatic primary, at any range', () => {
  for (const p of PISTOLS) {
    for (const d of [3, ...BANDS]) {
      for (const a of AUTOS) assert.ok(dps(p, d) < dps(a, d), `${WEAPONS[p].name} vs ${WEAPONS[a].name} at ${d} m: ${dps(p, d).toFixed(0)} vs ${dps(a, d).toFixed(0)}`);
      const fastest = Math.min(...PRIMARIES.map((w) => ttk(w, d, 'body')));
      assert.ok(ttk(p, d, 'body') > fastest, `${WEAPONS[p].name} out-kills every primary at ${d} m`);
    }
  }
});

test('shotguns fall off hard', () => {
  for (const s of [SHOTGUN, CINDER]) {
    assert.ok(perShot(s, 30, 'body') < perShot(s, 5, 'body') * 0.1, `${WEAPONS[s].name} at 30 m`);
    assert.ok(perShot(s, 15, 'body') < perShot(s, 5, 'body') * 0.4, `${WEAPONS[s].name} at 15 m`);
    assert.ok(ttk(s, 30, 'body') > 3 * Math.max(0.6, ttk(RIFLE, 30, 'body')), `${WEAPONS[s].name} 30 m kill`);
  }
});

test('nothing a player can choose is the best in every band, head or body, up close or far', (t) => {
  const bands: Array<[string, (w: number) => number]> = [
    ['5 m moving', (w) => sim(w, 5, true, false, 1500)],
    ['15 m moving', (w) => sim(w, 15, true, false, 1500)],
    ['30 m aimed', (w) => sim(w, 30, false, true, 1500)],
    ['60 m aimed', (w) => sim(w, 60, false, true, 1500)],
    ...BANDS.map((d): [string, (w: number) => number] => [`${d} m head`, (w) => ttk(w, d, 'head')]),
  ];
  const wins = new Map<number, string[]>();
  for (const [name, run] of bands) {
    const rows = CHOSEN.map((w) => ({ w, s: run(w) }));
    const best = Math.min(...rows.map((r) => r.s));
    const top = rows.filter((r) => r.s <= best * 1.03 + 0.005);
    t.diagnostic(`${name.padEnd(12)} best ${top.map((r) => WEAPONS[r.w].name).join(', ')} ${best.toFixed(2)} s`);
    for (const r of top) wins.set(r.w, [...(wins.get(r.w) ?? []), name]);
  }
  for (const [w, where] of wins) assert.ok(where.length < bands.length, `${WEAPONS[w].name} wins everywhere`);
  assert.ok(wins.size >= 3, 'at least three different weapons win somewhere');
});

test('in the 5v5 bomb shop no cheaper gun beats a dearer one everywhere', () => {
  const guns = ITEMS.filter((i) => i.weapon !== undefined && i.kind === 'prim');
  const strength = (w: number): number[] => [sim(w, 5, true, false, 800), sim(w, 15, true, false, 800), ...[30, 60].map((d) => ttk(w, d, 'body'))];
  const s = new Map(guns.map((g) => [g.weapon!, strength(g.weapon!)]));
  for (const cheap of guns) {
    for (const dear of guns.filter((g) => g.price > cheap.price)) {
      const a = s.get(cheap.weapon!)!;
      const b = s.get(dear.weapon!)!;
      assert.ok(a.some((v, k) => v > b[k] * 1.02), `${cheap.name} (${cheap.price}) beats ${dear.name} (${dear.price}) at every range`);
    }
  }
});

test('the table in the weapon doc is the one the numbers give', () => {
  const doc = readFileSync(new URL('../../WEAPON-BALANCE.md', import.meta.url), 'utf8');
  for (const row of tableRows([...PRIMARIES, SNIPER, SHOTGUN, PISTOL, ANVIL, HUSH, CINDER, COMET, SUNLANCE])) assert.ok(doc.includes(row), `stale row, regenerate with test/balancedoc.ts: ${row}`);
});
