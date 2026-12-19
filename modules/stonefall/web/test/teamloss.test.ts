import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { FakeRoom } from './room.ts';

const LIMIT = 150;
const SEEDS = Array.from({ length: 12 }, (_, i) => 3 + i * 4);

// Seconds a two-player co-op team lasts, with the second player lost after six seconds in the given way.
function lasted(seed: number, loss: 'none' | 'hidden' | 'leaves'): number {
  const r = new FakeRoom();
  const a = r.join('a', seed, 2, 'A');
  const b = r.join('b', 8, 2, 'B');
  a.session.command({ c: 'set', mode: C.MODE_COOP, bots: 0 });
  a.session.command({ c: 'start' });
  r.run(6);
  if (loss === 'hidden') b.paused = true;
  if (loss === 'leaves') r.leave(b.id);
  let t = 0;
  while (r.seats.get(r.hostId)?.session.phase() === 2 && t < LIMIT) {
    r.run(1);
    t++;
  }
  return t;
}

const median = (xs: number[]): number => [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)];

for (const loss of ['hidden', 'leaves'] as const) {
  test(`a co-op team that loses a player (${loss}) keeps most of its life`, () => {
    const base = SEEDS.map((s) => lasted(s, 'none'));
    const hit = SEEDS.map((s) => lasted(s, loss));
    assert.ok(median(hit) >= median(base) / 2, `median ${median(hit)} s against ${median(base)} s`);
    assert.ok(Math.min(...hit) >= 60, `shortest ${Math.min(...hit)} s`);
  });
}
