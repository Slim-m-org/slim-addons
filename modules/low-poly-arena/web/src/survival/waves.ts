import { FOES, KIND_BRUTE, KIND_COMMON, KIND_SKITTER } from './foes.ts';

// How a wave is shaped. Pure numbers, so the pacing can be read and tested without a host.

export const MAX_ALIVE = 24;
export const FIRST_PREP_MS = 12000;
export const BREAK_MS = 12000;
export const START_POINTS = 500;
export const HEAVY_FROM = 5;

export interface WavePlan { common: number; fast: number; heavy: number }

export function planWave(wave: number, players: number): WavePlan {
  const p = Math.max(1, players);
  const total = Math.round((5 + 2.8 * (wave - 1)) * (0.7 + 0.3 * p));
  const fast = wave >= 2 ? Math.round(total * Math.min(0.35, 0.1 + 0.035 * wave)) : 0;
  const heavy = wave >= HEAVY_FROM ? Math.max(1, Math.round(((wave - 3) / 2) * (0.5 + 0.5 * p) * 0.8)) : 0;
  return { common: Math.max(1, total - fast - heavy), fast, heavy };
}

export const totalOf = (q: WavePlan): number => q.common + q.fast + q.heavy;

export function maxAlive(wave: number, players: number): number {
  return Math.min(MAX_ALIVE, 3 + 2 * Math.max(1, players) + 2 * wave);
}

export const spawnGap = (wave: number, players: number): number => Math.max(0.45, 2 - 0.12 * wave) / (0.8 + 0.2 * Math.max(1, players));

// The order they arrive in: mostly mixed, with the heavy ones held back so a wave opens on the small things.
export function queueOf(plan: WavePlan, rnd: () => number): number[] {
  const small = [...Array<number>(plan.common).fill(KIND_COMMON), ...Array<number>(plan.fast).fill(KIND_SKITTER)];
  for (let i = small.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [small[i], small[j]] = [small[j], small[i]];
  }
  const out = small.slice();
  for (let h = 0; h < plan.heavy; h++) out.splice(Math.min(out.length, Math.floor(out.length * (0.35 + (0.6 * (h + rnd())) / plan.heavy))), 0, KIND_BRUTE);
  return out;
}

export const killBonus = (kind: number, weak: boolean): number => Math.round(FOES[kind].kill * (weak ? 1.3 : 1));
export const HIT_POINTS = 10;
export const REPAIR_POINTS = 10;
