import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ANVIL, COMET, CINDER, HUSH, LMG, MARKSMAN, PISTOL, RIFLE, SHOTGUN, SMG, SNIPER, SPINDLE, SUNLANCE, TRIAD, WEAPONS } from '../src/combat.ts';
import { ITEMS } from '../src/bomb/shop.ts';
import { PRIMARIES, SECONDARIES } from '../src/loadout.ts';
import { WEAPON_LINES } from '../src/weaponlines.ts';
import { sim } from './balance.ts';
import type { Wear } from './target.ts';
import { BANDS, dps, perShot, shotsToKill, tableRows, ttk } from './balancetable.ts';

// What a player can pick or buy; the crate guns are prizes in the zombie mode and never meet a player.
const CHOSEN = [...PRIMARIES, ...SECONDARIES, SNIPER].filter((w) => !WEAPONS[w].melee);
const AUTOS = [RIFLE, SMG, TRIAD, LMG, SPINDLE];
const PISTOLS = [PISTOL, ANVIL];

const WEARS: Wear[] = ['none', 'armour', 'helmet'];

test('the SMG beats the rifle by a tenth or more inside 10 m, and the rifle is faster past 30 m', (t) => {
  for (const wear of WEARS) {
    const lead = [4, 6, 8, 10].map((d) => 1 - sim(SMG, d, true, false, 2000, wear) / sim(RIFLE, d, true, false, 2000, wear));
    t.diagnostic(`${wear.padEnd(6)} lead at 4, 6, 8 and 10 m: ${lead.map((v) => `${Math.round(v * 100)} %`).join(', ')}`);
    // A helmet takes away the head hits a spray lives on, so there the lead only has to hold at arm's reach.
    (wear === 'helmet' ? lead.slice(0, 2) : lead).forEach((v, k) => assert.ok(v >= 0.1, `${wear} at ${4 + k * 2} m: ${v.toFixed(2)}`));
    for (const d of [4, 6, 8, 10]) assert.ok(ttk(SMG, d, 'body', wear) <= ttk(RIFLE, d, 'body', wear) * 0.9, `${wear} every shot landing at ${d} m`);
    for (const d of [30, 45, 60, 90]) assert.ok(ttk(RIFLE, d, 'body', wear) < ttk(SMG, d, 'body', wear), `${wear} at ${d} m`);
    assert.ok(sim(RIFLE, 30, false, true, 1500, wear) < sim(SMG, 30, false, true, 1500, wear), `${wear} aimed at 30 m`);
  }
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

// Where a cheaper gun may win, by class: the cheap one, the dear one (-1 is any) and up to how many metres.
const CLASS_RULES: Array<[cheap: number, dear: number, upTo: number]> = [
  [SMG, -1, 15],
  [SHOTGUN, -1, 7],
  [SMG, SHOTGUN, Infinity],
  [-1, SNIPER, 15],
  [RIFLE, MARKSMAN, 10],
];

test('in the 5v5 shop a cheaper gun beats a dearer one only where a class rule says so, whatever the target wears', () => {
  const guns = ITEMS.filter((i) => i.weapon !== undefined && i.kind === 'prim');
  const allowed = (cheap: number, dear: number, d: number): boolean => CLASS_RULES.some(([c, e, upTo]) => (c < 0 || c === cheap) && (e < 0 || e === dear) && d <= upTo);
  for (const wear of WEARS) {
    for (const d of BANDS) {
      const s = new Map(guns.map((g) => [g.weapon!, [ttk(g.weapon!, d, 'body', wear), sim(g.weapon!, d, d < 10, d >= 10, 1200, wear)]]));
      for (const cheap of guns) {
        for (const dear of guns.filter((g) => g.price > cheap.price && !allowed(cheap.weapon!, g.weapon!, d))) {
          s.get(cheap.weapon!)!.forEach((v, k) => {
            const w = s.get(dear.weapon!)![k];
            assert.ok(!Number.isFinite(w) || v >= w * 0.9, `${cheap.name} (${v.toFixed(2)}) beats ${dear.name} (${w.toFixed(2)}) at ${d} m, ${wear}, ${k ? 'with real aim' : 'every shot landing'}`);
          });
        }
      }
    }
  }
});

test('the marksman rifle is worth its price over the rifle at range, most of all against armour', () => {
  for (const wear of WEARS) {
    for (const d of BANDS) assert.ok(ttk(MARKSMAN, d, 'body', wear) < ttk(RIFLE, d, 'body', wear), `${wear} at ${d} m`);
    assert.ok(sim(MARKSMAN, 60, false, true, 1500, wear) < sim(RIFLE, 60, false, true, 1500, wear) * 0.8, `${wear} aimed at 60 m`);
  }
});

test('armour saves its wearer from one chest shot of the bolt sniper but not from a head shot', () => {
  for (const wear of ['armour', 'helmet'] as Wear[]) assert.equal(shotsToKill(SNIPER, 30, 'body', wear), 2);
  assert.equal(shotsToKill(SNIPER, 30, 'head', 'helmet'), 1);
  assert.match(WEAPON_LINES[SNIPER], /armour/);
});

test('the table in the weapon doc is the one the numbers give', () => {
  const doc = readFileSync(new URL('../../WEAPON-BALANCE.md', import.meta.url), 'utf8');
  for (const row of tableRows([...PRIMARIES, SNIPER, SHOTGUN, PISTOL, ANVIL, HUSH, CINDER, COMET, SUNLANCE])) assert.ok(doc.includes(row), `stale row, regenerate with test/balancedoc.ts: ${row}`);
});
