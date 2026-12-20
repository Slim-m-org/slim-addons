// SPDX-License-Identifier: GPL-2.0-or-later
// Saves in the middle of every kind of moving sector: the loaded game must keep moving exactly as the one that was never saved.
import assert from 'node:assert/strict';
import test from 'node:test';
import { KEYS, boot, dataWithSpecial } from './support/engine.mjs';

const CASES = {
  doors: { specials: [1, 31], sectors: [-1] },
  floors: { specials: [5, 19, 36], sectors: [-1] },
  lifts: { specials: [10, 88, 62], sectors: Array.from({ length: 40 }, (_, i) => i) },
  ceilings: { specials: [40, 41, 44], sectors: [-1] },
  crushers: { specials: [6, 25, 73, 77], sectors: [-1] },
  stairs: { specials: [7, 8], sectors: [-1] },
};
const LEVELS = ['E1M1', 'E1M2', 'E1M3'];
const SECONDS = 20;

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const bootWith = (level, special, sector) => boot({ warp: [1, Number(level.slice(3))], skill: 1, data: dataWithSpecial(level, special, sector), extraArgs: ['-nomonsters'] });

/** Walks and presses use until some sector has moved; returns that game, or null when nothing did. */
async function startedMoving(level, special, sector) {
  const e = await bootWith(level, special, sector);
  e.run(5);
  const rest = e.sectorHeights();
  e.key(true, KEYS.up);
  for (let t = 0; t < 35 * 25; t++) {
    if (t % 12 === 0) e.key(true, KEYS.use);
    if (t % 12 === 3) e.key(false, KEYS.use);
    if (t % 70 === 0) e.mouse(600);
    e.run(1);
    if (e.dead) return null;
    if (!same(rest, e.sectorHeights())) {
      e.key(false, KEYS.up);
      e.key(false, KEYS.use);
      return e;
    }
  }
  return null;
}

/** Saves a game with a sector moving; true when the loaded game then moved the same way tic by tic, false when nothing could be started. */
async function loadedMovesTheSame(level, special, sector) {
  const original = await startedMoving(level, special, sector);
  if (!original) return false;
  original.run(4);
  const start = original.state('leveltime');
  /** The original's sectors by level time, to hold the loaded game to at the same time. */
  const trail = new Map([[start, original.sectorHeights()]]);
  original.saveToSlot(1);
  for (let t = 0; t < 35 * SECONDS; t++) {
    original.run(1);
    trail.set(original.state('leveltime'), original.sectorHeights());
  }
  assert.equal(original.dead, null, `special ${special}: ${JSON.stringify(original.dead)}`);
  const bytes = original.readFile(original.savePath(1));
  assert.ok(bytes, `special ${special} saved`);

  const loaded = await bootWith(level, special, sector);
  loaded.writeFile(loaded.savePath(1), bytes);
  loaded.loadFromSlot(1);
  loaded.run(2);
  let compared = 0;
  for (let t = 0; t < 35 * SECONDS - 5; t++) {
    const now = loaded.state('leveltime');
    const want = trail.get(now);
    if (!want) break;
    if (!same(loaded.sectorHeights(), want)) assert.fail(`special ${special} on ${level} sector ${sector}: heights differ at level time ${now}, ${now - start} tics after the save`);
    compared++;
    loaded.run(1);
  }
  assert.equal(loaded.dead, null, `special ${special}: ${JSON.stringify(loaded.dead)}`);
  assert.ok(compared > 35 * SECONDS - 10, `special ${special}: compared ${compared} tics`);
  const first = trail.get(start);
  return [...trail.values()].some((h) => !same(h, first));
}

for (const [kind, { specials, sectors }] of Object.entries(CASES)) {
  test(`${kind} that are moving at the time of a save keep moving the same way after a load`, async () => {
    let compared = 0;
    for (const special of specials) {
      for (const level of LEVELS) {
        let did = false;
        for (const sector of sectors) {
          did = await loadedMovesTheSame(level, special, sector);
          if (did) break;
        }
        if (did) {
          compared++;
          break;
        }
      }
    }
    assert.ok(compared >= 1, `no line special of ${kind} could be made to keep moving: ${specials}`);
  });
}
