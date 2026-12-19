import { WAVES } from './consts.ts';
import { DIFFICULTIES, ENEMIES, E_BLIMP, E_BOSS1, E_BOSS2, E_BOSS3, E_BOTNET, E_CLONE, E_FIREWALL, E_LAG, E_MEDIC, E_POPUP, E_SPAM, E_SPRINTER, E_TROLL } from './content.ts';
import { laneOf } from './levels.ts';
import type { LaneMode, Level } from './levels.ts';

export interface Group { type: number; count: number; gap: number; delay: number }
export interface Spawn { t: number; type: number }
export interface WaveInfo { counts: number[]; total: number; boss: boolean; air: boolean; lane: LaneMode; hpScale: number }

// The first wave each kind can show up in.
const UNLOCK: Array<[number, number]> = [[E_SPAM, 1], [E_LAG, 3], [E_TROLL, 4], [E_POPUP, 6], [E_FIREWALL, 8], [E_MEDIC, 9], [E_CLONE, 10], [E_BOTNET, 12], [E_SPRINTER, 13], [E_BLIMP, 16]];
const SHARES = [0.5, 0.3, 0.2];

// The first waves get a little extra so they are not a trickle of four enemies.
const EARLY_BONUS = [0, 6, 5, 4, 2];
export const budget = (w: number): number => 6 + 3.2 * w + 0.46 * w * w + (EARLY_BONUS[w] ?? 0);
export const crewMul = (crew: number): number => 1 + 0.85 * (Math.max(1, crew) - 1);

// Past the last wave the crowd stops growing and each enemy gets tougher and faster instead.
export const ENDLESS_FROM = WAVES + 5;
export const lateSpeed = (w: number): number => (w > WAVES ? Math.min(1.5, 1 + 0.012 * (w - WAVES)) : 1);
// Two players add a little health each; a third and fourth add more, because a full table out-builds the road.
export const crewHp = (crew: number): number => 1 + 0.05 * (Math.max(1, crew) - 1) + 0.3 * Math.max(0, crew - 2);
export const hpScale = (w: number, diff: number, crew = 1): number => {
  const late = w > WAVES ? (1.1 + 0.012 * (Math.max(1, crew) - 1)) ** (w - WAVES) : 1;
  return DIFFICULTIES[diff].hp * (1 + 0.03 * (Math.min(w, WAVES) - 1)) * crewHp(crew) * late;
};

const bossOf = (w: number): number => {
  if (w === 10) return E_BOSS1;
  if (w === 20) return E_BOSS2;
  if (w === 25) return E_BOSS3;
  if (w > WAVES && w % 5 === 0) return [E_BOSS1, E_BOSS2, E_BOSS3][(w / 5) % 3];
  return -1;
};

const available = (w: number): number[] => UNLOCK.filter(([, from]) => w >= from).map(([t]) => t);

export function waveGroups(w: number, crew: number): Group[] {
  const pool = available(w);
  const total = budget(Math.min(w, ENDLESS_FROM)) * crewMul(crew);
  const picks = [pool[(w * 3) % pool.length], pool[(w * 5 + 1) % pool.length], E_SPAM];
  const groups: Group[] = [];
  const boss = bossOf(w);
  const fill = boss >= 0 ? 0.6 : 1;
  const seen = new Set<number>();
  let delay = 0;
  for (let i = 0; i < 3; i++) {
    const type = picks[i];
    if (seen.has(type)) continue;
    seen.add(type);
    const e = ENEMIES[type];
    const share = SHARES[i] * (e.air && !e.boss ? 0.6 : 1);
    const count = Math.max(1, Math.round((total * fill * share) / Math.max(0.6, e.cost)));
    const gap = Math.max(0.18, Math.min(1.5, (1.1 - Math.min(w, WAVES) * 0.012) * (1.25 / Math.max(0.8, e.speed)) * (e.hp > 150 ? 1.5 : 1)) / crewMul(crew) ** 0.85);
    groups.push({ type, count, gap, delay });
    delay += count * gap * 0.55 + 1.5;
  }
  if (boss >= 0) groups.push({ type: boss, count: 1, gap: 1, delay: Math.min(delay, 8) });
  return groups;
}

export function spawnList(groups: Group[]): Spawn[] {
  const out: Spawn[] = [];
  for (const g of groups) for (let i = 0; i < g.count; i++) out.push({ t: g.delay + i * g.gap, type: g.type });
  return out.sort((a, b) => a.t - b.t);
}

export function waveInfo(lv: Level, w: number, crew: number, diff: number): WaveInfo {
  const counts = new Array<number>(ENEMIES.length).fill(0);
  for (const g of waveGroups(w, crew)) counts[g.type] += g.count;
  let total = 0;
  let boss = false;
  let air = false;
  counts.forEach((n, i) => {
    total += n;
    if (n > 0 && ENEMIES[i].boss) boss = true;
    if (n > 0 && ENEMIES[i].air) air = true;
  });
  return { counts, total, boss, air, lane: laneOf(lv, w), hpScale: hpScale(w, diff, crew) };
}

// A boss carries more health the bigger the crew; the sim and a new host after a handover must agree on it.
export const bossFactor = (type: number, crew: number): number => (ENEMIES[type].boss ? 1 + 0.35 * (crew - 1) : 1);
