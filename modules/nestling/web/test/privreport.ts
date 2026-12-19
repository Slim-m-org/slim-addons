// Average private goal points, and the value each goal reaches, over many bot games.
import { PRIVATE } from '../src/data/season.ts';
import { privValue } from '../src/rules/score.ts';
import { playBots } from '../src/rules/sim.ts';

const games = Number(process.argv[2] ?? 300);
const rounds = Number(process.argv[3] ?? 4);
const players = Number(process.argv[4] ?? 3);
const tally = new Map<string, { n: number; pts: number; val: number }>();
for (let seed = 1; seed <= games; seed++) {
  const r = playBots(seed * 7 + 3, players, rounds);
  r.g.seats.forEach((s, i) => {
    const t = tally.get(s.goal) ?? { n: 0, pts: 0, val: 0 };
    t.n++;
    t.pts += r.scores[i].priv;
    t.val += privValue(s.goal, s);
    tally.set(s.goal, t);
  });
}
for (const p of PRIVATE) {
  const t = tally.get(p.id);
  console.log(p.id.padEnd(7), t ? `${(t.pts / t.n).toFixed(1)} pts  value ${(t.val / t.n).toFixed(1)}  (${t.n})` : 'never held', JSON.stringify(p.tiers));
}
