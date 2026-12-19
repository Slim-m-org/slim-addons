// Average lives left at the end, per crew size, over several seeds: `node ... test/crewlives.ts <level> <diff> [seeds]`.
import { length } from './length.ts';

const level = Number(process.argv[2] ?? 0);
const diff = Number(process.argv[3] ?? 1);
const seeds = Number(process.argv[4] ?? 6);
const out: string[] = [];
for (const crew of [1, 2, 3, 4]) {
  let lives = 0, wins = 0, mins = 0;
  for (let seed = 1; seed <= seeds; seed++) { const r = length(level, diff, crew, false, seed); lives += r.lives; mins += r.mins; if (r.won) wins++; }
  out.push(`${crew}p: ${wins}/${seeds} won, lives ${(lives / seeds).toFixed(1)}, ${(mins / seeds).toFixed(1)} min`);
}
console.log(`L${level} d${diff}  ${out.join('  |  ')}`);
