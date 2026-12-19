import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Engine } from '../src/engine.ts';
import { computeLayout } from '../src/layout.ts';
import type { MiniModel } from '../src/render.ts';
import { incomingOf, pickRivals, racePlace, shownCount } from '../src/view.ts';

const mini = (id: string, over: Partial<MiniModel> = {}): MiniModel => ({ id, name: id, slot: 0, msg: null, alive: true, place: 0, away: false, bot: false, aimed: false, aimsAtMe: false, wins: 0, score: 0, tail: '', ...over });

test('a desktop shows every rival', () => {
  assert.equal(shownCount(1280, 720, 7, 9, false), 7);
});

test('a phone shows only as many rivals as stay readable, at least two', () => {
  for (const [w, h] of [[390, 844], [360, 640], [844, 390], [667, 375]] as Array<[number, number]>) {
    const k = shownCount(w, h, 7, 9, true);
    assert.ok(k >= 2 && k < 7, `${w}x${h} shows ${k}`);
    const l = computeLayout({ w, h, opponents: k, cols: 9, touch: true });
    assert.equal(l.minis.length, k);
    if (k > 2) assert.ok(l.minis[0].cell >= 8, `${w}x${h} cell ${l.minis[0].cell}`);
  }
});

test('the boards kept are the target, those aiming at you, the leader, then the best scores', () => {
  const all = [mini('a', { score: 10 }), mini('b', { score: 500 }), mini('c', { aimsAtMe: true }), mini('d', { aimed: true }), mini('e', { score: 40 }), mini('f', { alive: false, score: 9000 })];
  const ids = pickRivals(all, 3).map((m) => m.id);
  assert.deepEqual(ids, ['b', 'c', 'd']);
});

test('nothing is hidden when everyone fits, and the order stays as it was', () => {
  const all = [mini('a'), mini('b'), mini('c')];
  assert.equal(pickRivals(all, 3), all);
  const kept = pickRivals([mini('x'), mini('y', { aimed: true }), mini('z', { aimsAtMe: true }), mini('w')], 2).map((m) => m.id);
  assert.deepEqual(kept, ['y', 'z']);
});

test('a 360 wide phone keeps its buttons at least 48 px tall and the board clear of the header', () => {
  const l = computeLayout({ w: 360, h: 640, opponents: 3, cols: 9, touch: true });
  assert.ok(l.padRect.h >= 52 + 72);
  assert.ok(l.board.y >= 56);
  assert.ok(l.board.cell >= 12, `cell ${l.board.cell}`);
});

test('everyone tied in a race shares one rank, and a rank counts only those strictly ahead', () => {
  const m = (lines: number, late = false) => ({ id: 'x', slot: 0, name: 'n', bot: false, level: 0, wins: 0, alive: true, place: 0, score: 0, lines, sent: 0, late, away: false, fin: 0, who: '' });
  const st = (lines: number[]) => ({ members: lines.map((l) => m(l)) }) as unknown as Parameters<typeof racePlace>[1];
  assert.equal(racePlace(0, st([0, 0, 0, 0, 0, 0, 0, 0])), '1/8');
  assert.equal(racePlace(5, st([5, 5, 9, 1])), '2/4');
  assert.equal(racePlace(5, st([9, 8, 7, 5])), '4/4');
  assert.equal(racePlace(0, null), '1/1');
});

test('incoming gravel names the sender and when it lands', () => {
  const e = new Engine({ seed: 3 });
  const st = { members: [{ id: 'x', name: 'Slate' }] } as unknown as Parameters<typeof incomingOf>[1];
  assert.equal(incomingOf(e, st), null);
  e.receive(3, 'x');
  e.receive(2, 'x');
  assert.deepEqual(incomingOf(e, st), { n: 5, from: 'Slate', when: 'soon' });
  e.incoming[0].age = 1;
  assert.equal(incomingOf(e, st)?.when, 'next stone');
  const sudden = new Engine({ seed: 3 });
  sudden.receive(1, '');
  assert.equal(incomingOf(sudden, st)?.from, 'Sudden death');
});
