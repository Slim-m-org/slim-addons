import * as C from './consts.ts';
import { cut } from '../../../../web-shared/src/util.ts';
import type { Member } from './wire.ts';

// The lowest seat number nobody holds, or -1 when the table is full.
export function freeSlot(members: readonly Member[]): number {
  for (let s = 0; s < C.MAX_PLAYERS; s++) if (!members.some((m) => m.slot === s)) return s;
  return -1;
}

export function blankMember(id: string, name: string, slot: number, bot: boolean, level: number, late: boolean): Member {
  return { id, slot, name, bot, level, wins: 0, alive: false, place: 0, score: 0, lines: 0, sent: 0, late, away: false, fin: 0, who: '' };
}

// A short stable hash of the relay's member value, so the room state stays small; '' when the relay gave none.
export function whoOf(member: string | undefined): string {
  if (!member) return '';
  let h = 2166136261;
  for (let i = 0; i < member.length; i++) h = Math.imul(h ^ member.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

const SUFFIX = /\s\(\d+\)$/;
const plainName = (n: string): string => n.replace(SUFFIX, '').toLowerCase();

// Two people with one name, or a person and a bot, get a number so every screen can tell them apart.
export function uniqueName(name: string, members: readonly Member[]): string {
  const taken = new Set(members.map((m) => m.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; n < 20; n++) {
    const tried = `${cut(name, 20)} (${n})`;
    if (!taken.has(tried.toLowerCase())) return tried;
  }
  return name;
}

// The seat a joining page gets back: matched by member (away, or gone quiet); with none, by name only when exactly one away seat has it and nobody here does.
export function returningSeat(members: readonly Member[], who: string, name: string, silent: (id: string) => boolean = () => false): Member | undefined {
  const away = members.filter((m) => !m.bot && m.away);
  if (who) return members.find((m) => !m.bot && m.who === who && (m.away || silent(m.id)));
  const key = plainName(name);
  const sameAway = away.filter((m) => m.who === '' && plainName(m.name) === key);
  const here = members.some((m) => !m.away && plainName(m.name) === key);
  return sameAway.length === 1 && !here ? sameAway[0] : undefined;
}

// How long each away player has been gone; past the grace period they are out of the round.
export class AwayClock {
  private readonly gone = new Map<string, number>();
  private readonly allowed = new Map<string, number>();

  start(id: string, grace = C.GRACE_S): void {
    this.gone.set(id, 0);
    this.allowed.set(id, grace);
  }
  running(id: string): boolean { return this.gone.has(id); }
  stop(id: string): void { this.gone.delete(id); }
  clear(): void { this.gone.clear(); }

  // Advances every clock; returns who has just passed the grace period or is still past it.
  tick(dt: number, exists: (id: string) => boolean): string[] {
    const late: string[] = [];
    for (const [id, t] of this.gone) {
      if (!exists(id)) this.gone.delete(id);
      else {
        if (t + dt > (this.allowed.get(id) ?? C.GRACE_S)) late.push(id);
        this.gone.set(id, t + dt);
      }
    }
    return late;
  }
}
