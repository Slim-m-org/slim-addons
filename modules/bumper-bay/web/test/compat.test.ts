import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, decodeState, encodeState } from '../src/wire.ts';
import type { StateMsg } from '../src/wire.ts';

// A frozen copy of the member row check of the version before backing and calls, which a page left open through an update still runs.
function oldRowsOk(rows: unknown): boolean {
  if (!Array.isArray(rows) || rows.length > 8) return false;
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 9 || r.length > 11) return false;
    const [id, slot, name, , wins, ko, falls, , team] = r as unknown[];
    if (typeof id !== 'string' || typeof name !== 'string') return false;
    for (const n of [slot, wins, ko, falls, team]) if (typeof n !== 'number' || !Number.isFinite(n)) return false;
  }
  return true;
}

const state = (): StateMsg => ({
  ep: 1, ph: 4, rd: 3, rw: 0, win: 0, ar: 1, md: 0, settings: { ...DEFAULT_SETTINGS },
  members: [
    { id: 'a1', slot: 0, name: 'Ada', bot: false, wins: 3, ko: 5, falls: 1, late: false, team: -1, key: 'k1', calls: 2 },
    { id: 'b2', slot: 3, name: 'Bea', bot: false, wins: 1, ko: 1, falls: 2, late: false, team: -1, key: '', gone: true },
  ],
  away: [{ id: 'o', slot: 5, name: 'Old', bot: false, wins: 0, ko: 0, falls: 0, late: false, team: -1, key: '', calls: 1 }],
  wait: '', rr: 1, bk: [-1, -1, -1, 0, -1, -1, -1, -1], rdy: [3],
});

test('a page from before calls reads every row of a new state message', () => {
  const raw = JSON.parse(encodeState(state()));
  assert.equal(oldRowsOk(raw.mem), true);
  assert.equal(oldRowsOk(raw.aw), true);
  for (const r of [...raw.mem, ...raw.aw]) assert.ok(r.length <= 11, 'rows keep their old width');
  assert.deepEqual(raw.cl.slice(0, 4), [2, 0, 0, 0], 'calls ride in their own field');
});

test('a state message from a page before calls still decodes, with no calls', () => {
  const raw = JSON.parse(encodeState(state()));
  delete raw.cl;
  delete raw.rr;
  delete raw.bk;
  delete raw.rdy;
  const d = decodeState(raw)!;
  assert.ok(d);
  assert.equal(d.members[0].calls, undefined);
  assert.equal(d.rr, 0);
  assert.ok(d.bk.every((v) => v === -1));
  assert.deepEqual(d.rdy, []);
});

test('calls and asks survive the round trip', () => {
  const d = decodeState(JSON.parse(encodeState(state())))!;
  assert.equal(d.members[0].calls, 2);
  assert.equal(d.members[1].calls, undefined);
  assert.deepEqual(d.rdy, [3]);
});
