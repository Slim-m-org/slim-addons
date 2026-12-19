// Expert win rate against starting money, to see whether the bot plan sits on a knife edge: `node ... test/sweep.ts <level> <diff> [seeds]`.
import { EXPERT } from '../src/bots.ts';
import { DIFFICULTIES } from '../src/content.ts';
import { rate } from './balance-seeds.ts';

const level = Number(process.argv[2] ?? 0);
const diff = Number(process.argv[3] ?? 1);
const seeds = Number(process.argv[4] ?? 10);
const base = DIFFICULTIES[diff].money;
const out: string[] = [];
for (let money = base - 20; money <= base + 40; money += 10) {
  DIFFICULTIES[diff].money = money;
  const r = rate(level, diff, [EXPERT], seeds);
  out.push(`${money}:${r.wins}/${seeds}`);
}
DIFFICULTIES[diff].money = base;
console.log(`L${level} d${diff} ${out.join(' ')}`);
