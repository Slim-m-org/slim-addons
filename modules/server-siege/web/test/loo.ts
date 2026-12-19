// Leave-one-out: `node --experimental-transform-types test/loo.ts <level> <diff> [seeds] [crew]` plays varied bot plans with and without each tower.
import { BEST } from '../src/bots.ts';
import type { Plan } from '../src/bots.ts';
import { TOWERS } from '../src/content.ts';
import { play } from './balance.ts';

function lcg(seed: number): () => number {
  let x = (seed * 2654435761) >>> 0;
  return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
}

// Every tower once plus a few random repeats, shuffled; pace and placement vary with the seed.
export function variedPlan(seed: number, omit = -1): Plan {
  const r = lcg(seed + 11);
  const kinds = TOWERS.map((t) => t.id);
  for (let i = 0; i < 4; i++) kinds.push(Math.floor(r() * TOWERS.length));
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  return { name: `varied${seed}`, kinds: kinds.filter((k) => k !== omit), paths: BEST, pace: 0.34 + 0.2 * r(), jitter: 0.3 * r() };
}

export interface Score { wins: number; score: number }

export function score(level: number, diff: number, omit: number, seeds: number, crew = 1): Score {
  let wins = 0;
  let total = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const plans = Array.from({ length: crew }, (_, c) => variedPlan(seed * 7 + c, omit));
    const o = play(level, diff, plans, 0, seed);
    if (o.won) wins++;
    total += o.won ? 25 + o.lives / 10 : o.wave;
  }
  return { wins, score: total / seeds };
}

if (process.argv[1]?.endsWith('loo.ts')) {
  const [level, diff, seeds, crew] = [Number(process.argv[2] ?? 0), Number(process.argv[3] ?? 1), Number(process.argv[4] ?? 8), Number(process.argv[5] ?? 1)];
  const all = score(level, diff, -1, seeds, crew);
  const row = [`L${level} d${diff} c${crew} ALL ${all.wins}/${seeds} s${all.score.toFixed(1)}`];
  for (const t of TOWERS) {
    const r = score(level, diff, t.id, seeds, crew);
    row.push(`-${t.key} ${r.wins}/${seeds} s${r.score.toFixed(1)} (${(r.score - all.score).toFixed(1)})`);
  }
  console.log(row.join('  '));
}
