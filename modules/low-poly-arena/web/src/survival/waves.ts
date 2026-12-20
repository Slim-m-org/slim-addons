import { SPECIALS, windLine } from './layout.ts';
import { FOES, KIND_BLISTER, KIND_BOSS, KIND_BRUTE, KIND_CASTER, KIND_COMMON, KIND_CRAWLER, KIND_SKITTER, KIND_WAILER } from './foes.ts';

// How a night is shaped. Pure numbers, so the pacing can be read and tested without a host.

export const MAX_ALIVE = 24;
export const FIRST_PREP_MS = 30000;
// Once the way out is there, the next wave does not wait.
export const ESCAPE_BREAK_MS = 8000;
// Once everybody is ready the break runs down to this.
export const READY_SKIP_MS = 2500;
export const START_POINTS = 800;
// A lone player has nobody to share the first buy with.
export const startPoints = (players: number): number => START_POINTS;
export const BOSS_EVERY = 5;
// Clear this wave and the sled comes; the night goes on without end for anybody who stays.
export const WIN_WAVE = 10;

export const SPECIAL_NONE = 0;
export const SPECIAL_WHITEOUT = 1;
export const SPECIAL_BLACKOUT = 2;
export const SPECIAL_RUSH = 3;
export const SPECIAL_NAMES = ['', 'WHITEOUT', 'BLACKOUT', 'RUSH'];
const SPECIAL_RULES = ['', '', 'The lamps are failing. Listen for the cry. Storm pay: 1.5x', 'No time between them. Storm pay: 1.5x'];

export const specialRule = (special: number): string => (special === SPECIAL_WHITEOUT ? windLine() : SPECIAL_RULES[special]);

// The wave each kind first turns up in.
export const INTRO = [1, 2, 4, 8, BOSS_EVERY, 7, 6, 3];

// How many waves past the last one of the night: from here on every wave is harder than the one before, with no ceiling on their health.
export const pastWin = (wave: number): number => Math.max(0, wave - WIN_WAVE);

export interface WavePlan { counts: number[] }

export const isBossWave = (wave: number): boolean => wave > 0 && wave % BOSS_EVERY === 0;


// The first ten waves are fixed by the map; after that its rule changes come round again every five waves, off the boss's own.
export const specialOf = (wave: number): number => (wave <= WIN_WAVE ? SPECIALS[wave] : REPEAT.find(([turn, special]) => wave % BOSS_EVERY === turn && Object.values(SPECIALS).includes(special))?.[1]) ?? SPECIAL_NONE;
const REPEAT = [[3, SPECIAL_WHITEOUT], [2, SPECIAL_BLACKOUT], [4, SPECIAL_RUSH]];

export const planOf = (c: number[]): WavePlan => ({ counts: FOES.map((_, k) => c[k] ?? 0) });
export const totalOf = (q: WavePlan): number => q.counts.reduce((a, n) => a + n, 0);

// A lit lamp draws more of them in.
export const LAMP_CROWD = 1.15;
export const LAMP_PAY = 1.25;

// How big a night is for a small team: the town is wide, so one or two players get a thinner crowd than the straight per-player rule.
export const crowdScale = (p: number): number => (p >= 4 ? 0.75 + 0.25 * p : [0, 0.7, 0.85, 1.3][p]);

// Fewer people means fewer hands to cover each other, so foes hit a small team a little softer.
export const smallTeamGuard = (p: number): number => (p >= 3 ? 1 : p === 2 ? 0.8 : 0.65);

// The heavy ones take the most health from a big team, so their number grows slower than the team does.
const heavyCrowd = (p: number): number => (p < 2 ? 1 : 1 + 0.25 * p);

export function planWave(wave: number, players: number, lit = false): WavePlan {
  const p = Math.max(1, players);
  const sp = specialOf(wave);
  const boss = isBossWave(wave);
  const crowd = 0.5 + 0.5 * p;
  const base = wave <= 10 ? 5 + 2.6 * (wave - 1) : 28.4 + Math.min(40, 2 * pastWin(wave));
  const total = Math.round(base * crowdScale(p) * (boss ? 0.5 : sp === SPECIAL_BLACKOUT ? 0.75 : 1) * (lit ? LAMP_CROWD : 1));
  const c = FOES.map(() => 0);
  const calm = sp !== SPECIAL_WHITEOUT && sp !== SPECIAL_RUSH;
  if (wave >= INTRO[KIND_BRUTE] && calm) c[KIND_BRUTE] = Math.max(1, Math.round(((wave - 2) / 2.6) * heavyCrowd(p) * 0.8 * (boss ? 0.5 : 1)));
  if (wave >= INTRO[KIND_BLISTER] && calm) c[KIND_BLISTER] = Math.max(1, Math.round(((wave - 4) / 2.4) * crowd * 0.7));
  if (wave >= INTRO[KIND_WAILER] && sp !== SPECIAL_RUSH && !boss) c[KIND_WAILER] = (sp === SPECIAL_BLACKOUT && p > 1 ? 2 : 1) + Math.floor(Math.max(0, wave - 10) / 5);
  if (wave >= INTRO[KIND_CASTER] && sp !== SPECIAL_BLACKOUT && !boss) c[KIND_CASTER] = Math.max(1, Math.round(((wave - 6) / 4) * crowd * 0.8));
  if (boss) c[KIND_BOSS] = 1 + Math.floor((wave - BOSS_EVERY) / (BOSS_EVERY * 4));
  const rest = Math.max(1, total - c.reduce((a, n) => a + n, 0));
  const fastShare = sp === SPECIAL_WHITEOUT ? 0.4 : sp === SPECIAL_RUSH ? 0.5 : wave >= 2 ? Math.min(0.3, 0.1 + 0.03 * wave) : 0;
  const crawlShare = wave < INTRO[KIND_CRAWLER] ? 0 : sp === SPECIAL_WHITEOUT ? 0.18 : sp === SPECIAL_RUSH ? 0.12 : Math.min(0.14, 0.04 + 0.015 * wave);
  c[KIND_SKITTER] = Math.round(rest * fastShare);
  c[KIND_CRAWLER] = Math.round(rest * crawlShare);
  c[KIND_COMMON] = Math.max(1, rest - c[KIND_SKITTER] - c[KIND_CRAWLER]);
  return { counts: c };
}

export function maxAlive(wave: number, players: number): number {
  return Math.min(MAX_ALIVE, 3 + 2 * Math.max(1, players) + 2 * wave);
}

// The eighth wave holds its breath before it starts.
export const firstSpawnIn = (wave: number): number => (wave === 8 ? 8 : 0.4);

export const spawnGap = (wave: number, players: number): number => ((wave <= WIN_WAVE ? 2 - 0.12 * wave : Math.max(0.3, 0.8 - 0.05 * pastWin(wave))) / (0.8 + 0.2 * Math.max(1, players))) * (specialOf(wave) === SPECIAL_RUSH ? 0.6 : 1);

// How far into the wave each of the rarer kinds first shows up, as a share of it.
const ARRIVE: Record<number, number> = { [KIND_BRUTE]: 0.35, [KIND_BLISTER]: 0.3, [KIND_CASTER]: 0.25, [KIND_WAILER]: 0.45, [KIND_BOSS]: 0.3 };

// The order they arrive in: the small kinds mixed, with the rare ones held back so a wave opens on the crowd and the boss comes a third of the way in.
export function queueOf(plan: WavePlan, rnd: () => number): number[] {
  const small: number[] = [];
  for (const k of [KIND_COMMON, KIND_SKITTER, KIND_CRAWLER]) small.push(...new Array<number>(plan.counts[k]).fill(k));
  for (let i = small.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [small[i], small[j]] = [small[j], small[i]];
  }
  const out = small.slice();
  for (const [kind, from] of Object.entries(ARRIVE)) {
    const n = plan.counts[Number(kind)];
    for (let h = 0; h < n; h++) out.splice(Math.min(out.length, Math.floor(out.length * (from + ((0.95 - from) * (h + rnd())) / n))), 0, Number(kind));
  }
  return out;
}

export const killBonus = (kind: number, weak: boolean): number => Math.round(FOES[kind].kill * (weak ? 1.3 : 1));

// A hit pays by what it did, so a gun that fires fifteen times a second does not out-earn one that fires twice.
export const hitPoints = (damage: number): number => Math.max(1, Math.min(10, Math.round(damage / 5)));
export const REPAIR_POINTS = 10;
export const REVIVE_POINTS = 100;
// What a foe is worth to somebody who hurt it but did not land the last hit, as a share of the kill.
export const ASSIST_SHARE = 0.25;
