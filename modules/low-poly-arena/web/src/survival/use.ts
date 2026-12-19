import { areaAt, areaOpen, BOARDS, DOORS, OPENINGS, STATIONS, USE_RANGE, OPENING_REACH, doorGap } from './layout.ts';

// What the use key would do for somebody standing at a spot. The host decides with it and every page shows the same prompt from it.
export interface UseState { boards: number[]; doors: number; downed: Array<{ slot: number; x: number; z: number }> }

export type UseTarget =
  | { kind: 'revive'; slot: number }
  | { kind: 'door'; id: number }
  | { kind: 'station'; id: number }
  | { kind: 'board'; id: number };

export const REVIVE_RANGE = 1.9;

export function pickUse(x: number, z: number, y: number, st: UseState): UseTarget | null {
  let best: UseTarget | null = null;
  let score = Infinity;
  const consider = (t: UseTarget, dist: number, limit: number, bias: number): void => {
    if (dist > limit || dist + bias >= score) return;
    score = dist + bias;
    best = t;
  };
  for (const d of st.downed) consider({ kind: 'revive', slot: d.slot }, Math.hypot(d.x - x, d.z - z), REVIVE_RANGE, -2);
  // Any part of a gate's width buys it, from either side; the leaf that is opened by another is bought through its owner.
  for (const d of DOORS) {
    const owner = d.auto === true ? DOORS.find((o) => o.with?.includes(d.id)) : d;
    if (!owner || (st.doors & (1 << owner.id)) !== 0) continue;
    const g = doorGap(d);
    consider({ kind: 'door', id: owner.id }, Math.hypot(x - Math.max(g.x0, Math.min(x, g.x1)), z - Math.max(g.z0, Math.min(z, g.z1))), USE_RANGE + 0.3, -0.3);
  }
  // A wall is thinner than the use range, so a station behind a shut gate must not be bought through it.
  for (const s of STATIONS) if (Math.abs(s.y - y) < 1.4 && areaOpen(areaAt(s.x, s.z), st.doors)) consider({ kind: 'station', id: s.id }, Math.hypot(s.x - x, s.z - z), USE_RANGE, -0.3);
  for (const o of OPENINGS) if (st.boards[o.id] < BOARDS) consider({ kind: 'board', id: o.id }, Math.hypot(o.x - x, o.z - z), OPENING_REACH, 0);
  return best;
}
