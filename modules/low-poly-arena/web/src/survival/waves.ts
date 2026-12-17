import { FOES, KIND_BOSS, KIND_BRUTE, KIND_CASTER, KIND_COMMON, KIND_SKITTER } from './foes.ts';

// How a wave is shaped. Pure numbers, so the pacing can be read and tested without a host.

export const MAX_ALIVE = 24;
export const FIRST_PREP_MS = 12000;
export const BREAK_MS = 14000;
export const START_POINTS = 500;
export const HEAVY_FROM = 5;
export const CASTER_FROM = 7;
export const BOSS_EVERY = 6;

export const SPECIAL_NONE = 0;
export const SPECIAL_WHITEOUT = 1;
export const SPECIAL_BLACKOUT = 2;
export const SPECIAL_NAMES = ['', 'WHITEOUT', 'BLACKOUT'];

export interface WavePlan { common: number; fast: number; heavy: number; caster: number; boss: number }

export const isBossWave = (wave: number): boolean => wave > 0 && wave % BOSS_EVERY === 0;

// Every sixth wave from the third is a special one, and they take turns: whiteout, then blackout.
export const specialOf = (wave: number): number => (wave >= 3 && wave % BOSS_EVERY === 3 ? 1 + (((wave - 3) / BOSS_EVERY) % 2) : SPECIAL_NONE);

export const planCounts = (q: WavePlan): number[] => [q.common, q.fast, q.heavy, q.caster, q.boss];
export const planOf = (c: number[]): WavePlan => ({ common: c[KIND_COMMON] ?? 0, fast: c[KIND_SKITTER] ?? 0, heavy: c[KIND_BRUTE] ?? 0, caster: c[KIND_CASTER] ?? 0, boss: c[KIND_BOSS] ?? 0 });

export function planWave(wave: number, players: number): WavePlan {
  const p = Math.max(1, players);
  const special = specialOf(wave);
  const boss = isBossWave(wave);
  const scale = boss ? 0.55 : special === SPECIAL_BLACKOUT ? 0.85 : 1;
  const base = wave <= 10 ? 5 + 2.8 * (wave - 1) : 30.2 + 0.6 * (wave - 10);
  const total = Math.round(base * (0.7 + 0.3 * p) * scale);
  const share = special === SPECIAL_WHITEOUT ? 0.55 : wave >= 2 ? Math.min(0.35, 0.1 + 0.035 * wave) : 0;
  const fast = Math.round(total * share);
  const heavyBase = wave >= HEAVY_FROM ? Math.max(1, Math.round(((wave - 3) / 2.6) * (0.5 + 0.5 * p) * 0.8)) : 0;
  const heavy = special === SPECIAL_WHITEOUT ? 0 : Math.round(heavyBase * (boss ? 0.5 : 1));
  const casters = wave >= CASTER_FROM && special !== SPECIAL_BLACKOUT && !boss ? Math.max(1, Math.round(((wave - 4) / 4) * (0.5 + 0.5 * p) * 0.8)) : boss && wave > BOSS_EVERY ? 1 : 0;
  return { common: Math.max(1, total - fast - heavy - casters), fast, heavy, caster: casters, boss: boss ? 1 + Math.floor((wave - BOSS_EVERY) / (BOSS_EVERY * 4)) : 0 };
}

export const totalOf = (q: WavePlan): number => q.common + q.fast + q.heavy + q.caster + q.boss;

export function maxAlive(wave: number, players: number): number {
  return Math.min(MAX_ALIVE, 3 + 2 * Math.max(1, players) + 2 * wave);
}

export const spawnGap = (wave: number, players: number): number => Math.max(0.45, 2 - 0.12 * wave) / (0.8 + 0.2 * Math.max(1, players));

// The order they arrive in: mostly mixed, with the heavy ones held back so a wave opens on the small things, and the boss a third of the way in.
export function queueOf(plan: WavePlan, rnd: () => number): number[] {
  const small = [...Array<number>(plan.common).fill(KIND_COMMON), ...Array<number>(plan.fast).fill(KIND_SKITTER)];
  for (let i = small.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [small[i], small[j]] = [small[j], small[i]];
  }
  const out = small.slice();
  const put = (kind: number, n: number, from: number): void => {
    for (let h = 0; h < n; h++) out.splice(Math.min(out.length, Math.floor(out.length * (from + ((0.95 - from) * (h + rnd())) / n))), 0, kind);
  };
  put(KIND_BRUTE, plan.heavy, 0.35);
  put(KIND_CASTER, plan.caster, 0.25);
  put(KIND_BOSS, plan.boss, 0.3);
  return out;
}

export const killBonus = (kind: number, weak: boolean): number => Math.round(FOES[kind].kill * (weak ? 1.3 : 1));

// A hit pays by what it did, so a gun that fires fifteen times a second does not out-earn one that fires twice.
export const hitPoints = (damage: number): number => Math.max(1, Math.min(10, Math.round(damage / 5)));
export const REPAIR_POINTS = 10;
