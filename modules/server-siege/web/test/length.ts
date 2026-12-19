// How long a game takes at 1x with the real build timers: `node --experimental-transform-types test/length.ts <level> <diff> <crew> [endless]`.
import { ALLIES, EXPERT, newMind, think } from '../src/bots.ts';
import { STEP, WAVES } from '../src/consts.ts';
import { Sim } from '../src/sim.ts';

export function length(level: number, diff: number, crew: number, endless: boolean, seed = 1): { won: boolean; wave: number; mins: number; lives: number } {
  const s = new Sim({ level, diff, endless, crew, seed });
  const plans = Array.from({ length: crew }, (_, i) => (i === 0 ? EXPERT : ALLIES[i % ALLIES.length]));
  const minds = plans.map(() => newMind());
  let acc = 0;
  // Players press ready as soon as their money is spent, so a build phase ends after FIRST/NEXT unless nothing is left to buy.
  while (!s.over && s.t < 60 * 200 && s.wave < (endless ? 120 : WAVES + 1)) {
    s.step(STEP);
    s.events.length = 0;
    acc += STEP;
    if (acc >= 0.5) { acc = 0; plans.forEach((p, i) => think(s, i, p, minds[i])); }
  }
  return { won: s.phase === 'won', wave: s.wave, mins: s.t / 60, lives: s.lives };
}

if (process.argv[1]?.endsWith('length.ts')) {
  const [level, diff, crew, endless] = [Number(process.argv[2] ?? 0), Number(process.argv[3] ?? 1), Number(process.argv[4] ?? 1), process.argv[5] === 'endless'];
  const r = length(level, diff, crew, endless);
  console.log(`L${level} d${diff} crew ${crew}${endless ? ' endless' : ''}: ${r.won ? 'won' : 'ended'} wave ${r.wave} in ${r.mins.toFixed(1)} min, lives ${r.lives}`);
}
