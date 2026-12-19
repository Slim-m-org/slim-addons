import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot, evalBoard, placements, temperFrom } from '../src/bot.ts';
import { BotSeat } from '../src/botseat.ts';
import * as C from '../src/consts.ts';
import { Engine } from '../src/engine.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

function play(level: number, seconds: number, seed: number): Engine {
  const e = new Engine({ seed, levelByLines: true, level: 1 });
  const bot = new Bot(level, mulberry32(seed + 1));
  for (let t = 0; t < seconds * 60 && e.alive; t++) {
    bot.update(e, 1 / 60);
    e.step(1 / 60);
    e.drain();
  }
  return e;
}

test('a flat board with no holes scores above one with a hole and a tower', () => {
  const flat = new Uint8Array(9 * 22);
  flat.fill(1, 20 * 9);
  const bad = new Uint8Array(9 * 22);
  bad.fill(1, 21 * 9);
  bad[21 * 9 + 3] = 0;
  for (let y = 12; y < 21; y++) bad[y * 9] = 1;
  assert.ok(evalBoard(flat, 9, 22, 0) > evalBoard(bad, 9, 22, 0));
});

test('placements cover every column the piece can reach', () => {
  const e = new Engine({ seed: 1 });
  e.cur = { kind: 2, rot: 0, x: 3, y: 2 };
  const list = placements(e, 2);
  assert.equal(list.length, 8);
  assert.ok(list.every((p) => p.y > 0));
});

test('a hard bot survives a minute and clears many rows', () => {
  const e = play(C.BOT_HARD, 60, 11);
  assert.ok(e.alive, 'still alive');
  assert.ok(e.lines >= 25, `rows ${e.lines}`);
});

test('a hard bot clears more than an easy one over the same time', () => {
  let easy = 0;
  let hard = 0;
  for (const seed of [3, 4, 5]) {
    easy += play(C.BOT_EASY, 50, seed).lines;
    hard += play(C.BOT_HARD, 50, seed).lines;
  }
  assert.ok(hard > easy * 1.4, `hard ${hard} easy ${easy}`);
});

test('a medium bot keeps playing without ever getting stuck', () => {
  const e = play(C.BOT_MEDIUM, 40, 21);
  assert.ok(e.placed > 20, `placed ${e.placed}`);
});

function boardAfter(level: number, botSeed: number, pieces: number): string {
  const e = new Engine({ seed: 5, levelByLines: true, level: 1 });
  const bot = new Bot(level, mulberry32(botSeed));
  for (let t = 0; t < 60 * 120 && e.alive && e.placed < pieces; t++) {
    bot.update(e, 1 / 60);
    e.step(1 / 60);
    e.drain();
  }
  return Array.from(e.grid.cells).join('');
}

test('bots with different seeds build different stacks from the same pieces within a dozen pieces', () => {
  for (const level of [0, 1, 2]) {
    const boards = new Set([11, 22, 33, 44, 55].map((s) => boardAfter(level, s, 12)));
    assert.ok(boards.size >= 4, `level ${level} gave ${boards.size} distinct boards of 5`);
  }
});

test('the same seed plays the same game', () => {
  assert.equal(boardAfter(2, 7, 12), boardAfter(2, 7, 12));
});

test('every temperament stays inside its range and the bots differ in pace', () => {
  const temps = Array.from({ length: 20 }, (_, i) => temperFrom(mulberry32(i + 1)));
  for (const t of temps) {
    assert.ok(t.pace >= 0.85 && t.pace <= 1.2 && t.slip >= 0 && t.slip <= 0.02 && t.holes >= 0.6 && t.holes <= 1.5);
  }
  assert.ok(new Set(temps.map((t) => t.pace.toFixed(2))).size > 10);
});

test('bot seats of one room get their own choice stream', () => {
  const opts = { seed: 9, levelByLines: false, level: 0 };
  const a = new BotSeat('bot1', 2, opts);
  const b = new BotSeat('bot2', 2, opts);
  assert.notDeepEqual(a.bot.temper, b.bot.temper);
});

function race(level: number, seed: number, limit: number): { t: number; lines: number; pieces: number; alive: boolean } {
  const e = new Engine({ seed, levelByLines: true, level: 1 });
  const bot = new Bot(level, mulberry32(seed * 31 + 5));
  let t = 0;
  for (; t < limit && e.alive && e.lines < C.RACE_LINES; t += 1 / 60) {
    bot.update(e, 1 / 60);
    e.step(1 / 60);
    e.drain();
  }
  return { t, lines: e.lines, pieces: e.placed, alive: e.alive };
}

const runs = (level: number, limit: number) => Array.from({ length: 12 }, (_, i) => race(level, i + 1, limit));
const mean = (xs: number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;

test('easy plays about a piece every two seconds and rarely falls over in the first minutes', () => {
  const rs = runs(0, 180);
  const pps = mean(rs.map((r) => r.pieces / r.t));
  assert.ok(pps >= 0.4 && pps <= 0.8, `pieces a second ${pps.toFixed(2)}`);
  assert.ok(rs.filter((r) => !r.alive && r.t < 100).length <= 1, 'dies early');
  assert.ok(mean(rs.map((r) => r.lines)) >= 15, 'a real opponent, not a pushover');
  assert.ok(rs.filter((r) => r.lines >= C.RACE_LINES && r.t < 120).length === 0, 'beatable: nobody finishes forty rows in two minutes');
});

test('medium takes about a minute to ninety seconds for forty rows', () => {
  const rs = runs(1, 200).filter((r) => r.lines >= C.RACE_LINES);
  assert.ok(rs.length >= 10, `${rs.length} finished`);
  const t = mean(rs.map((r) => r.t));
  assert.ok(t >= 60 && t <= 90, `mean ${t.toFixed(0)} s`);
});

test('hard takes about forty seconds for forty rows, and always finishes', () => {
  const rs = runs(2, 120);
  assert.ok(rs.every((r) => r.lines >= C.RACE_LINES));
  const t = mean(rs.map((r) => r.t));
  assert.ok(t >= 33 && t <= 45, `mean ${t.toFixed(0)} s`);
});
