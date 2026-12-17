import { MAX_SLOTS } from './consts.ts';

// Killstreak state rides in the world frame as small integer tuples. A frame without the keys parses as empty.

// Per player: kills this life, rewards ready (bit per kind), radar time left in tenths of a second, armour points.
export interface StreakRec { slot: number; count: number; ready: number; radar: number; armor: number }
// A sentry: position in centimetres, heading in thousandths of a radian, health, and tenths of a second it has left.
export interface SentryRec { id: number; owner: number; x: number; y: number; z: number; yaw: number; hp: number; left: number }
// A supply drop: position in centimetres and tenths of a second until it lands, 0 once it has.
export interface CrateRec { id: number; x: number; y: number; z: number; fall: number }
export interface StreakFrame { ks: StreakRec[]; sy: SentryRec[]; cr: CrateRec[] }

export const KIND_COUNT = 3;
export const MAX_SENTRIES = 12;
export const MAX_CRATES = 8;
const MAX_COORD = 12000;

function int(v: unknown, lo: number, hi: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('num');
  const r = Math.round(v);
  if (r < lo || r > hi) throw new Error('range');
  return r;
}

function list(v: unknown, max: number, n: number): unknown[][] {
  if (!Array.isArray(v) || v.length > max) throw new Error('arr');
  return v.map((t) => {
    if (!Array.isArray(t) || t.length !== n) throw new Error('tuple');
    return t;
  });
}

export function parseStreakFrame(d: Record<string, unknown>): StreakFrame {
  return {
    ks: list(d.ks ?? [], MAX_SLOTS, 5).map((a) => ({ slot: int(a[0], 0, MAX_SLOTS - 1), count: int(a[1], 0, 999), ready: int(a[2], 0, 7), radar: int(a[3], 0, 600), armor: int(a[4], 0, 100) })),
    sy: list(d.sy ?? [], MAX_SENTRIES, 8).map((a) => ({
      id: int(a[0], 0, 0xffffff), owner: int(a[1], 0, MAX_SLOTS - 1), x: int(a[2], -MAX_COORD, MAX_COORD), y: int(a[3], -2000, 4000), z: int(a[4], -MAX_COORD, MAX_COORD),
      yaw: int(a[5], -4000, 4000), hp: int(a[6], 0, 1000), left: int(a[7], 0, 1000),
    })),
    cr: list(d.cr ?? [], MAX_CRATES, 5).map((a) => ({ id: int(a[0], 0, 0xffffff), x: int(a[1], -MAX_COORD, MAX_COORD), y: int(a[2], -2000, 4000), z: int(a[3], -MAX_COORD, MAX_COORD), fall: int(a[4], 0, 600) })),
  };
}

// The part of a frame these keys take, as JSON, so the host can count it against the frame budget.
export function streakJson(f: StreakFrame): string {
  const parts: string[] = [];
  if (f.ks.length) parts.push(`"ks":${JSON.stringify(f.ks.map((r) => [r.slot, r.count, r.ready, r.radar, r.armor]))}`);
  if (f.sy.length) parts.push(`"sy":${JSON.stringify(f.sy.map((r) => [r.id, r.owner, r.x, r.y, r.z, r.yaw, r.hp, r.left]))}`);
  if (f.cr.length) parts.push(`"cr":${JSON.stringify(f.cr.map((r) => [r.id, r.x, r.y, r.z, r.fall]))}`);
  return parts.join(',');
}

export const EMPTY_STREAKS: StreakFrame = { ks: [], sy: [], cr: [] };
