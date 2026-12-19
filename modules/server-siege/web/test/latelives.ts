// A crew that starts small and grows by one at a given wave, against crews that were there from the start: `node ... test/latelives.ts <level> <diff> [seeds]`.
import { ALLIES, EXPERT, newMind, think } from '../src/bots.ts';
import { STEP } from '../src/consts.ts';
import { Sim } from '../src/sim.ts';

function play(level: number, diff: number, crew: number, joinAt: number[], seed: number): { won: boolean; lives: number; wave: number } {
  const s = new Sim({ level, diff, endless: false, crew, seed });
  const minds = [newMind(), newMind(), newMind(), newMind()];
  const joins = [...joinAt];
  let acc = 0;
  while (!s.over && s.t < 12000) {
    if (s.phase === 'build' && joins.length && s.wave >= joins[0]) { s.addSeat(); joins.shift(); }
    s.step(STEP);
    s.events.length = 0;
    acc += STEP;
    if (acc >= 0.5) { acc = 0; s.players.forEach((_, i) => think(s, i, i === 0 ? EXPERT : ALLIES[i % ALLIES.length], minds[i])); }
  }
  return { won: s.phase === 'won', lives: s.lives, wave: s.wave };
}

const [level, diff, seeds] = [Number(process.argv[2] ?? 0), Number(process.argv[3] ?? 1), Number(process.argv[4] ?? 6)];
const cases: Array<[string, number, number[]]> = [['1p', 1, []], ['2p', 2, []], ['3p', 3, []], ['4p', 4, []]];
for (const w of [3, 8, 14, 20, 24]) cases.push([`1p+1@${w}`, 1, [w]], [`3p+1@${w}`, 3, [w]]);
cases.push(['1p+3@10', 1, [10, 10, 10]], ['1p+1@5,10,15', 1, [5, 10, 15]]);
for (const [name, crew, joins] of cases) {
  const r = Array.from({ length: seeds }, (_, i) => play(level, diff, crew, joins, i + 1));
  console.log(`L${level} d${diff} ${name.padEnd(13)} won ${r.filter((x) => x.won).length}/${seeds}  lives ${(r.reduce((n, x) => n + x.lives, 0) / seeds).toFixed(1)}  wave ${(r.reduce((n, x) => n + x.wave, 0) / seeds).toFixed(1)}`);
}
