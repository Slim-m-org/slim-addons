// Suggests private goal tiers (2, 5 and 8 points) whose average over bot games is close to a target.
import { PRIVATE } from '../src/data/season.ts';
import { privValue } from '../src/rules/score.ts';
import { playBots } from '../src/rules/sim.ts';

const games = Number(process.argv[2] ?? 600);
const rounds = Number(process.argv[3] ?? 4);
const target = Number(process.argv[4] ?? 5);
const hist = new Map<string, number[]>();
for (const p of PRIVATE) hist.set(p.id, []);
for (const players of [2, 3, 4]) {
  for (let seed = 1; seed <= games / 3; seed++) {
    const r = playBots(seed * 11 + players, players, rounds);
    r.g.seats.forEach((s) => hist.get(s.goal)?.push(privValue(s.goal, s)));
  }
}
const PTS = [2, 5, 8];
for (const p of PRIVATE) {
  const vals = hist.get(p.id) ?? [];
  const max = Math.max(...vals, 1);
  let best: { t: number[]; avg: number } | null = null;
  for (let a = 1; a <= max; a++) {
    for (let b = a + 1; b <= max + 1; b++) {
      for (let c = b + 1; c <= max + 2; c++) {
        const t = [a, b, c];
        const avg = vals.reduce((n, v) => n + (t.reduce((pts, th, i) => (v >= th ? PTS[i] : pts), 0)), 0) / vals.length;
        if (!best || Math.abs(avg - target) < Math.abs(best.avg - target) - 0.05) best = { t, avg };
      }
    }
  }
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  console.log(p.id.padEnd(7), 'mean value', mean.toFixed(1), 'max', max, 'tiers', JSON.stringify(best?.t), 'avg', best?.avg.toFixed(1));
}
