// Win rates over many seeds: `node --experimental-transform-types test/balance-seeds.ts <level> <diff> [seeds]`.
import { EXPERT, MIXED, MONO_PLANS } from '../src/bots.ts';
import type { Plan } from '../src/bots.ts';
import { play } from './balance.ts';

export function rate(level: number, diff: number, plans: Plan[], seeds: number): { wins: number; avgWave: number } {
  let wins = 0;
  let waves = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const o = play(level, diff, plans, 0, seed);
    if (o.won) wins++;
    waves += o.wave;
  }
  return { wins, avgWave: waves / seeds };
}

if (process.argv[1]?.endsWith('balance-seeds.ts')) {
  const level = Number(process.argv[2] ?? 0);
  const diff = Number(process.argv[3] ?? 1);
  const seeds = Number(process.argv[4] ?? 12);
  const only = process.argv[5]?.split(',');
  const out: string[] = [];
  for (const plan of [...MONO_PLANS, MIXED, EXPERT].filter((p) => !only || only.some((n) => p.name.includes(n)))) {
    const r = rate(level, diff, [plan], seeds);
    out.push(`${plan.name.replace('only ', '')} ${r.wins}/${seeds} w${r.avgWave.toFixed(0)}`);
  }
  console.log(`L${level} d${diff}: ${out.join(' | ')}`);
}
