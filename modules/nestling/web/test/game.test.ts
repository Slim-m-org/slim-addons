import assert from 'node:assert/strict';
import { test } from 'node:test';
import { idx, pend, put, startTurn, table } from './support.ts';
import { actionSize, defaultPay, validPay, welcomeCost } from '../src/rules/bonus.ts';
import { BIRDS } from '../src/data/index.ts';
import { apply, canUndo, newGame, replay, waitingOn } from '../src/rules/game.ts';
import { playBots } from '../src/rules/sim.ts';
import { awardGoal, breakdown, goalValue, placing, privPoints, sameRank } from '../src/rules/score.ts';
import { mods } from '../src/rules/state.ts';

test('setup waits for every player to keep a private goal, then round one starts', () => {
  const g = newGame({ seed: 5, roster: [{ name: 'A', bot: false }, { name: 'B', bot: false }], rounds: 4 });
  assert.equal(g.phase, 'setup');
  assert.deepEqual(waitingOn(g), [0, 1]);
  assert.equal(apply(g, { t: 'k', s: 1, i: 1 }, 0), 'not your choice');
  assert.equal(apply(g, { t: 'k', s: 0, i: 1 }, 0), null);
  assert.equal(g.seats[0].goal, g.seats[0].opts[1]);
  assert.equal(apply(g, { t: 'k', s: 0, i: 0 }, 0), 'cannot keep');
  apply(g, { t: 'k', s: 1, i: 0 }, 1);
  assert.equal(g.phase, 'turn');
  assert.equal(pend(g)?.kind, 'act');
  assert.equal(g.seats[0].turns, 5);
});

test('a table of bots needs nobody to start', () => {
  const g = newGame({ seed: 5, roster: [{ name: 'A', bot: true }, { name: 'B', bot: true }], rounds: 3 });
  assert.equal(g.phase, 'turn');
  assert.equal(g.seats[0].turns, 5);
});

test('only the player whose turn it is can act, and a wrong move changes nothing', () => {
  const g = startTurn(table(2));
  const v = g.v;
  assert.equal(apply(g, { t: 'f', p: [0, 1] }, 1 - g.active), 'not your turn');
  assert.equal(apply(g, { t: 'f', p: [0] }, g.active), 'bad forage');
  assert.equal(apply(g, { t: 'f', p: [1, 1] }, g.active), 'bad forage');
  assert.equal(g.v, v);
});

test('foraging takes the chosen tokens, refills the pantry and passes the turn', () => {
  const g = startTurn(table(2));
  const who = g.active;
  assert.equal(apply(g, { t: 'f', p: [0, 1] }, who), null);
  assert.equal(Object.values(g.seats[who].food).reduce((a, b) => a + b, 0), 2);
  assert.equal(g.pantry.length, 5);
  assert.equal(g.active, 1 - who);
  assert.equal(g.seats[who].turns, 3);
});

test('reeds raise a forage and weather adds to it', () => {
  const g = table();
  const board = g.seats[0].board;
  assert.equal(actionSize('forage', board, mods(g)), 2);
  put(g, 0, 'reeds', 'mallard');
  put(g, 0, 'reeds', 'coot');
  assert.equal(actionSize('forage', board, mods(g)), 3);
  put(g, 0, 'reeds', 'moorhen');
  put(g, 0, 'reeds', 'teal');
  assert.equal(actionSize('forage', board, mods(g)), 4);
  g.weather[g.round] = 'berry-glut';
  assert.equal(actionSize('forage', board, mods(g)), 5);
});

test('gale doubles crag birds for the habitat discount', () => {
  const g = table();
  put(g, 0, 'crag', 'swift');
  const def = BIRDS[idx('robin')];
  assert.deepEqual(welcomeCost(def, g.seats[0].board, mods(g), 0, 'canopy'), { seed: 1 });
  g.weather[g.round] = 'gale';
  assert.deepEqual(welcomeCost(def, g.seats[0].board, mods(g), 0, 'canopy'), {});
});

test('a bird costs more in a crowded row, and less with a bright dawn', () => {
  const g = table();
  const def = BIRDS[idx('great-tit')];
  const b = g.seats[0].board;
  assert.deepEqual(welcomeCost(def, b, mods(g), 0, 'canopy'), { seed: 1, berry: 1 });
  put(g, 0, 'canopy', 'robin');
  put(g, 0, 'canopy', 'wren');
  assert.deepEqual(welcomeCost(def, b, mods(g), 0, 'canopy'), { seed: 1, berry: 1, a: 1 });
  g.weather[g.round] = 'bright-dawn';
  assert.deepEqual(welcomeCost(def, b, mods(g), 1, 'canopy'), { seed: 1, berry: 1 });
  assert.deepEqual(welcomeCost(def, b, mods(g), 0, 'canopy'), { seed: 1, berry: 1, a: 1 });
});

test('payment must match the cost exactly and be food the player holds', () => {
  const food = { seed: 2, berry: 1, grub: 0, fish: 0 };
  assert.equal(validPay({ seed: 1, a: 1 }, [2, 0, 0, 0], food), true);
  assert.equal(validPay({ seed: 1, a: 1 }, [1, 0, 0, 0], food), false);
  assert.equal(validPay({ seed: 1, a: 1 }, [3, 0, 0, 0], food), false);
  assert.equal(validPay({ seed: 1, a: 1 }, [1, 0, 1, 0], food), false);
  assert.deepEqual(defaultPay({ seed: 1, a: 1 }, food), [2, 0, 0, 0]);
  assert.equal(defaultPay({ fish: 1 }, food), null);
});

test('welcoming a bird spends the food, places the bird and fires its arrival', () => {
  const g = startTurn(table(2));
  const who = g.active;
  const s = g.seats[who];
  s.food.seed = 1;
  s.hand = [idx('robin')];
  const bag = g.bag.length;
  assert.equal(apply(g, { t: 'w', c: idx('robin'), h: 0, pay: [1, 0, 0, 0] }, who), null);
  assert.equal(s.board[0][0].eggs, 1);
  assert.equal(s.hand.length, 0);
  assert.equal(s.food.seed, 0);
  assert.equal(g.bag.length, bag + 1);
});

test('a bird cannot go where it does not live, from a hand without it, or for the wrong price', () => {
  const g = startTurn(table(2));
  const who = g.active;
  g.seats[who].hand = [idx('robin')];
  g.seats[who].food.seed = 3;
  assert.equal(apply(g, { t: 'w', c: idx('robin'), h: 3, pay: [1, 0, 0, 0] }, who), 'cannot live there');
  assert.equal(apply(g, { t: 'w', c: idx('great-tit'), h: 0, pay: [1, 1, 0, 0] }, who), 'not in hand');
  assert.equal(apply(g, { t: 'w', c: idx('robin'), h: 0, pay: [2, 0, 0, 0] }, who), 'wrong payment');
});

test('nesting lays the chosen eggs and checks how much room there is', () => {
  const g = startTurn(table(2));
  const who = g.active;
  put(g, who, 'heath', 'skylark', 2);
  assert.equal(apply(g, { t: 'n', e: [8, 8] }, who), 'bad nest');
  assert.equal(apply(g, { t: 'n', e: [8] }, who), null);
  assert.equal(g.seats[who].board[2][0].eggs, 3);
});

test('studying takes from the display or the deck and shows new cards', () => {
  const g = startTurn(table(2));
  const who = g.active;
  const first = g.display[0];
  const deck = g.deck.length;
  assert.equal(apply(g, { t: 's', d: [0, -1] }, who), null);
  assert.equal(g.seats[who].hand.includes(first), true);
  assert.equal(g.display.length, 3);
  assert.equal(g.deck.length, deck - 2 );
});

test('nothing that revealed a card can be taken back, but a plain move can', () => {
  const g = startTurn(table(2));
  const who = g.active;
  apply(g, { t: 'f', p: [0, 1] }, who);
  assert.equal(canUndo(g, who), false);
  const h = startTurn(table(2));
  const w = h.active;
  put(h, w, 'heath', 'grey-partridge');
  h.reveal = -1;
  apply(h, { t: 'n', e: [8, 8] }, w);
  assert.equal(canUndo(h, w), true);
  assert.equal(canUndo(h, 1 - w), false);
});

test('the same seed always deals the same table', () => {
  const cfg = { seed: 77, roster: [{ name: 'A', bot: true }, { name: 'B', bot: true }], rounds: 4 };
  assert.deepEqual(replay(cfg, []).deck, newGame(cfg).deck);
});

test('long dusk adds a turn and brisk day takes one', () => {
  const g = table(2);
  g.weather = ['long-dusk', 'brisk-day', 'settled', 'settled'];
  assert.equal(mods(g).turns, 1);
  g.round = 1;
  assert.equal(mods(g).turns, -1);
});

test('public goals pay 5, 3 and 1 and ties share what they cover', () => {
  const g = table(3);
  put(g, 0, 'canopy', 'robin');
  put(g, 0, 'canopy', 'wren');
  put(g, 1, 'canopy', 'robin');
  assert.deepEqual(awardGoal(g, 'canopy'), [5, 3, 0]);
  put(g, 2, 'canopy', 'goldcrest');
  assert.deepEqual(awardGoal(g, 'canopy'), [5, 2, 2]);
  assert.deepEqual(awardGoal(table(2), 'canopy'), [0, 0]);
  assert.equal(goalValue('canopy', g.seats[0]), 2);
});

test('a private goal pays by the highest tier reached, with its own tiers for a Full game', () => {
  const g = table();
  for (const id of ['great-tit', 'blue-tit', 'coal-tit', 'robin']) put(g, 0, 'canopy', id);
  assert.equal(privPoints('clan', g.seats[0]), 0);
  put(g, 0, 'reeds', 'mallard');
  assert.equal(privPoints('clan', g.seats[0]), 3);
  assert.equal(privPoints('clan', g.seats[0], 6), 0);
  for (const id of ['moorhen', 'coot']) put(g, 0, 'reeds', id);
  assert.equal(privPoints('clan', g.seats[0]), 6);
});

test('the final score adds birds, eggs, end rules, goals and points scored', () => {
  const g = table();
  put(g, 0, 'canopy', 'golden-oriole', 2);
  put(g, 0, 'canopy', 'robin', 1);
  g.seats[0].goalPts = 5;
  g.seats[0].bonus = 2;
  g.seats[0].goal = 'sweep';
  const b = breakdown(g, 0);
  assert.equal(b.birds, BIRDS[idx('golden-oriole')].pts + BIRDS[idx('robin')].pts);
  assert.equal(b.eggs, 3);
  assert.equal(b.end, 2);
  assert.equal(b.total, b.birds + 3 + 2 + 5 + 2);
});

test('an end rule is capped at eight points', () => {
  const g = table();
  put(g, 0, 'canopy', 'goshawk');
  for (const id of ['skylark', 'linnet', 'quail', 'whinchat', 'wren', 'robin']) put(g, 0, id === 'wren' || id === 'robin' ? 'canopy' : 'heath', id);
  assert.equal(breakdown(g, 0).end, 8);
});

test('every table size and length reaches a final score with bots in every seat', () => {
  for (const players of [2, 3, 4, 5]) {
    for (const rounds of [3, 4]) {
      const r = playBots(players * 100 + rounds, players, rounds);
      assert.equal(r.g.phase, 'over');
      assert.ok(r.scores.every((s) => s.total > 10), `${players}p ${rounds}r`);
      assert.equal(r.g.round, rounds - 1);
    }
  }
});

test('replaying a finished game from its log gives the same scores', () => {
  const r = playBots(9, 3, 4);
  const again = replay({ seed: 9, roster: r.g.seats.map((s) => ({ name: s.name, bot: true })), rounds: 4 }, r.log);
  assert.deepEqual(again.seats.map((_, i) => breakdown(again, i).total), r.scores.map((s) => s.total));
});

test('a Full game has six rounds with its own turn plan, a Short one four', () => {
  for (const [rounds, turns] of [[4, 18], [6, 30]] as const) {
    const r = playBots(11, 3, rounds);
    assert.equal(r.g.phase, 'over');
    assert.equal(r.g.weather.length, rounds);
    assert.equal(r.g.goals.length, rounds);
    const acts = r.log.filter((e) => ['f', 'w', 'n', 's'].includes(e.a.t)).length;
    assert.equal(acts, turns * 3);
  }
});

test('a tie on points goes to eggs, then food left, then is shared', () => {
  const b = (total: number, eggs: number, food: number) => ({ birds: 0, eggs, end: 0, goals: 0, priv: 0, bonus: 0, total, food });
  assert.deepEqual(placing([b(50, 10, 2), b(50, 12, 0), b(40, 20, 9)]), [1, 0, 2]);
  assert.deepEqual(placing([b(50, 10, 2), b(50, 10, 5)]), [1, 0]);
  assert.equal(sameRank(b(50, 10, 2), b(50, 10, 2)), true);
  assert.equal(sameRank(b(50, 10, 2), b(50, 10, 3)), false);
});
