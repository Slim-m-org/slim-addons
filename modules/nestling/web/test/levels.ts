// Plays mixed-level bot tables and prints each level's win rate.
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { levelAct, type Level } from '../src/rules/hardbot.ts';
import { apply, newGame, waitingOn } from '../src/rules/game.ts';
import { breakdown } from '../src/rules/score.ts';

const games = Number(process.argv[2] ?? 100);
const rounds = Number(process.argv[3] ?? 4);
const levels = (process.argv[4] ?? 'easy,normal').split(',') as Level[];
const wins = levels.map(() => 0);
const avg = levels.map(() => 0);
for (let seed = 1; seed <= games; seed++) {
  const rnd = mulberry32(seed * 31 + 7);
  const order = levels.map((_, i) => (i + seed) % levels.length);
  const roster = order.map((_, i) => ({ name: `B${i}`, bot: true }));
  const g = newGame({ seed, roster, rounds });
  for (let guard = 0; guard < 6000 && g.phase !== 'over'; guard++) {
    const who = waitingOn(g)[0];
    const err = apply(g, levelAct(g, who, levels[order[who]], rnd), who);
    if (err) throw new Error(err);
    g.notes = [];
  }
  const totals = g.seats.map((_, i) => breakdown(g, i).total);
  const top = Math.max(...totals);
  const champs = totals.map((t, i) => (t === top ? i : -1)).filter((i) => i >= 0);
  for (const c of champs) wins[order[c]] += 1 / champs.length;
  totals.forEach((t, i) => { avg[order[i]] += t; });
}
levels.forEach((l, i) => console.log(l, 'win', (wins[i] / games).toFixed(2), 'avg', (avg[i] / games).toFixed(1)));
