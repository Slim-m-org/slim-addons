// Plays whole games with bot strategies, with no browser: `node --experimental-transform-types test/balance.ts [quick]`.
import { ALLIES, EXPERT, HEAVY, MIXED, MONO_PLANS, newMind, think } from '../src/bots.ts';
import type { Plan } from '../src/bots.ts';
import { STEP, WAVES } from '../src/consts.ts';
import { DIFFICULTIES } from '../src/content.ts';
import { Sim } from '../src/sim.ts';

export interface Outcome { won: boolean; wave: number; lives: number; secs: number }

export function play(level: number, diff: number, plans: Plan[], endlessTo = 0, seed = 1): Outcome {
  const s = new Sim({ level, diff, endless: endlessTo > 0, crew: plans.length, seed });
  const minds = plans.map(() => newMind());
  let acc = 0;
  const limit = (endlessTo || WAVES) * 200;
  while (!s.over && s.t < limit) {
    s.step(STEP);
    s.events.length = 0;
    acc += STEP;
    if (acc >= 0.5) {
      acc = 0;
      plans.forEach((p, i) => think(s, i, p, minds[i]));
    }
    if (s.phase === 'build' && s.buildT > 3 && s.wave > 0 && s.enemies.length === 0 && s.t > 0) s.buildT = Math.min(s.buildT, 3);
    if (endlessTo && s.wave > endlessTo) break;
  }
  return { won: s.phase === 'won', wave: s.wave, lives: s.lives, secs: Math.round(s.t) };
}

if (process.argv[1]?.endsWith('balance.ts')) {
  const quick = process.argv.includes('quick');
  const rows: string[] = [];
  const lvls = quick ? [0] : [0, 1];
  for (const level of lvls) {
    for (const diff of [0, 1, 2]) {
      const line: string[] = [`L${level} ${DIFFICULTIES[diff].key.padEnd(6)}`];
      for (const plan of [...MONO_PLANS, HEAVY, MIXED, EXPERT]) {
        const o = play(level, diff, [plan]);
        line.push(`${plan.name.replace('only ', '')}:${o.won ? 'WIN' : o.wave}`);
      }
      const crew = play(level, diff, [EXPERT, MIXED]);
      const four = play(level, diff, [...ALLIES, EXPERT]);
      line.push(`2p:${crew.won ? 'WIN' : crew.wave}`, `4p:${four.won ? 'WIN' : four.wave}`);
      rows.push(line.join('  '));
      console.log(rows[rows.length - 1]);
    }
  }
}
