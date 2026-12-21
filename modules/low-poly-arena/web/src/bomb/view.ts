import { TEAM_DEFS } from '../teamdefs.ts';
import { siteIn, type BombLayout } from './layout.ts';
import { QUARRY_LAYOUT } from './map.ts';
import { PH_BUY, PH_LIVE, PH_OVER, PH_PLANTED, PH_WAIT, type BombFrame } from './pack.ts';
import { ATTACK, BUY_AFTER_MS, BUY_RADIUS, DEFEND, DEFUSE_REACH, END_BLAST, END_DEFUSE, END_TIME, END_WIPE, isOvertime, sideOf } from './rules.ts';
import type { Kit5 } from './shop.ts';

// What a page works out from the host's frame: nothing here is trusted by the host, it only decides what to show.
export const kitIn = (f: BombFrame, slot: number): Kit5 | null => f.k.find((r) => r.slot === slot)?.kit ?? null;

export const sideIn = (f: BombFrame, team: number): number => (team < 0 ? -1 : sideOf(team, f.r));

export const SIDE_NAMES = ['Attack', 'Defend'];

// Seconds left to buy for somebody of this side standing here, or 0 when the window is shut.
export function buyLeft(f: BombFrame, side: number, x: number, z: number, clockMs: number, layout: BombLayout = QUARRY_LAYOUT): number {
  if (side < 0) return 0;
  if (f.ph === PH_BUY) return Math.ceil((clockMs + BUY_AFTER_MS) / 1000);
  const c = layout.centres[side];
  const liveMs = f.lv * 100;
  if (f.ph !== PH_LIVE || liveMs >= BUY_AFTER_MS || Math.hypot(x - c.x, z - c.z) >= BUY_RADIUS) return 0;
  return Math.ceil((BUY_AFTER_MS - liveMs) / 1000);
}

// What the use key does for this player here: plant the charge they carry on a site, or defuse the one at their feet.
export function useAction(f: BombFrame, slot: number, side: number, at: { x: number; y: number; z: number }, layout: BombLayout = QUARRY_LAYOUT): 'plant' | 'defuse' | null {
  if (f.ph === PH_LIVE && side === ATTACK && f.car === slot && siteIn(layout, at.x, at.z, at.y) >= 0) return 'plant';
  const p = f.pl;
  if (f.ph === PH_PLANTED && side === DEFEND && p && Math.hypot(at.x - p[1] / 100, at.z - p[3] / 100) < DEFUSE_REACH && Math.abs(at.y - p[2] / 100) < 1.5) return 'defuse';
  return null;
}

// The small line under the clock.
export function phaseLine(f: BombFrame, layout: BombLayout = QUARRY_LAYOUT): string {
  const round = isOvertime(f.r) ? `Overtime round ${f.r}` : `Round ${f.r}`;
  if (f.ph === PH_WAIT) return 'Waiting for players on both sides';
  if (f.ph === PH_BUY) return `${round}  -  buy time`;
  if (f.ph === PH_PLANTED && f.pl) return `Charge planted at ${layout.sites[f.pl[0]]?.name ?? 'a site'}`;
  if (f.ph === PH_OVER) return round;
  return round;
}

const REASONS: Record<number, [string, string]> = {
  [END_WIPE]: ['Attackers eliminated', 'Defenders eliminated'],
  [END_BLAST]: ['The charge went off', 'The charge went off'],
  [END_DEFUSE]: ['The charge was defused', 'The charge was defused'],
  [END_TIME]: ['Time ran out', 'Time ran out'],
};

// The headline and the reason after a round, from who won and why.
export function endLines(f: BombFrame): { title: string; why: string; team: number } | null {
  if (!f.end) return null;
  const [team, why] = f.end;
  const won = sideIn(f, team);
  const lines = REASONS[why] ?? REASONS[END_WIPE];
  return { title: `${TEAM_DEFS[team].name} team wins the round`, why: why === END_WIPE ? lines[won === ATTACK ? 1 : 0] : lines[0], team };
}

// Whose work on the charge it is, from this player's seat.
export const workKind = (worker: number, me: number, allied: boolean): 'mine' | 'team' | 'foe' => (worker === me ? 'mine' : allied ? 'team' : 'foe');

export const historyOf = (f: BombFrame): Array<{ team: number; why: number }> => f.h.map((v) => ({ team: v >> 2, why: v & 3 }));

// A short mark for each way a round ends, so the strip does not lean on colour alone.
export const WHY_MARKS = ['E', 'C', 'D', 'T'];

export { money } from './rules.ts';
