// Plays many bot games and prints scores, the first player's edge, and cards that win too often or never get played.
import { BIRDS } from '../src/data/index.ts';
import { playBots } from '../src/rules/sim.ts';

const games = Number(process.argv[2] ?? 500);
const players = Number(process.argv[3] ?? 3);
const rounds = Number(process.argv[4] ?? 4);
const seatWins = Array<number>(players).fill(0);
const startWins = Array<number>(players).fill(0);
const seatScore = Array<number>(players).fill(0);
const played = new Map<number, number>();
const wonWith = new Map<number, number>();
const parts = { birds: 0, eggs: 0, end: 0, goals: 0, priv: 0, bonus: 0 };
let n = 0;
let ties = 0;
let totalActs = 0;
const spread: number[] = [];
for (let seed = 1; seed <= games; seed++) {
  const r = playBots(seed * 7 + 3, players, rounds);
  const top = Math.max(...r.scores.map((x) => x.total));
  const champs = r.scores.map((x, i) => (x.total === top ? i : -1)).filter((i) => i >= 0);
  if (champs.length > 1) ties++;
  for (const c of champs) {
    seatWins[c] += 1 / champs.length;
    startWins[(c - firstOf(r) + players) % players] += 1 / champs.length;
  }
  r.scores.forEach((s, i) => {
    seatScore[i] += s.total;
    for (const k of Object.keys(parts) as Array<keyof typeof parts>) parts[k] += s[k];
    n++;
    r.g.seats[i].board.flat().forEach((b) => {
      played.set(b.c, (played.get(b.c) ?? 0) + 1);
      if (champs.includes(i)) wonWith.set(b.c, (wonWith.get(b.c) ?? 0) + 1 / champs.length);
    });
  });
  const sorted = r.scores.map((s) => s.total).sort((a, b) => b - a);
  spread.push(sorted[0] - sorted[1]);
  totalActs += r.log.length;
}
function firstOf(r: ReturnType<typeof playBots>): number {
  return r.log[0] ? r.log.find((e) => e.a.t !== 'k')?.by ?? 0 : 0;
}
const f = (x: number): string => (x / n).toFixed(1);
console.log(`${games} games, ${players} players, ${rounds} rounds, ${(totalActs / games).toFixed(0)} actions each`);
console.log('avg score', f(seatScore.reduce((a, b) => a + b, 0)), 'parts', Object.entries(parts).map(([k, v]) => `${k} ${f(v)}`).join(', '));
console.log('wins by seat', seatWins.map((w) => (w / games).toFixed(2)).join(' '), '| wins by turn order (0 = first)', startWins.map((w) => (w / games).toFixed(2)).join(' '));
console.log('tied games', (ties / games).toFixed(3));
console.log('avg winning margin', (spread.reduce((a, b) => a + b, 0) / games).toFixed(1));
const rows = BIRDS.map((b, i) => ({ id: b.id, played: played.get(i) ?? 0, win: (wonWith.get(i) ?? 0) / Math.max(1, played.get(i) ?? 0) }));
const base = 1 / players;
console.log('never played:', rows.filter((r) => r.played === 0).map((r) => r.id).join(', ') || 'none');
const seen = rows.filter((r) => r.played >= 25).sort((a, b) => b.win - a.win);
console.log('win rate when played (expected ~', base.toFixed(2), '): best', seen.slice(0, 8).map((r) => `${r.id} ${r.win.toFixed(2)} (${r.played})`).join(', '));
console.log('worst', seen.slice(-8).map((r) => `${r.id} ${r.win.toFixed(2)} (${r.played})`).join(', '));
const pl = rows.map((r) => r.played).sort((a, b) => a - b);
console.log('plays per card: min', pl[0], 'median', pl[Math.floor(pl.length / 2)], 'max', pl[pl.length - 1], 'lowest', rows.slice().sort((a, b) => a.played - b.played).slice(0, 8).map((r) => `${r.id} ${r.played}`).join(', '));

const costOf = (i: number): number => Object.values(BIRDS[i].cost).reduce((a, b) => a + b, 0);
const byCost = new Map<number, typeof rows>();
rows.forEach((r, i) => byCost.set(costOf(i), [...(byCost.get(costOf(i)) ?? []), r]));
for (const [c, list] of [...byCost].sort((a, b) => a[0] - b[0])) {
  const ok = list.filter((r) => r.played >= 25);
  const mean = ok.reduce((a, r) => a + r.win, 0) / Math.max(1, ok.length);
  const out = ok.filter((r) => Math.abs(r.win - mean) > 0.09).map((r) => `${r.id} ${(r.win - mean >= 0 ? '+' : '')}${(r.win - mean).toFixed(2)}`);
  console.log(`cost ${c}: ${list.length} cards, mean win ${mean.toFixed(2)}, outliers: ${out.join(', ') || 'none'}`);
}
const use = { f: 0, w: 0, n: 0, s: 0 } as Record<string, number>;
for (let seed = 1; seed <= 200; seed++) for (const e of playBots(seed * 7 + 3, players, rounds).log) if (e.a.t in use) use[e.a.t]++;
const sum = Object.values(use).reduce((a, b) => a + b, 0);
console.log('actions: forage', (use.f / sum).toFixed(2), 'welcome', (use.w / sum).toFixed(2), 'nest', (use.n / sum).toFixed(2), 'study', (use.s / sum).toFixed(2));
