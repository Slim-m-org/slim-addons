import type { HostEnt } from './host.ts';

// What a person who dropped out leaves behind, so the same person coming back finds it.
export interface Away { mb: string; name: string; kills: number; deaths: number; level: number; team: number }

const KEEP = 8;
const NAME_MAX = 16;

// The relay's member id is up to 128 characters and frames are small, so the host works with a short hash of it.
export function memberKey(member: string | undefined): string {
  if (!member) return '';
  let h = 0x811c9dc5;
  for (let i = 0; i < member.length; i++) h = Math.imul(h ^ (member.codePointAt(i) ?? 0), 0x01000193) >>> 0;
  return h.toString(36);
}

// Who sits where: each present player's member key, and the seats of players who are away.
export class Seats {
  private readonly keys = new Map<string, string>();
  away: Away[] = [];

  note(peer: string, member: string | undefined): void {
    this.keys.set(peer, memberKey(member));
  }

  setKey(peer: string, key: string): void {
    this.keys.set(peer, key);
  }

  keyOf(peer: string): string {
    return this.keys.get(peer) ?? '';
  }

  forget(peer: string): void {
    this.keys.delete(peer);
  }

  // Keeps a seat worth returning to; a player with nothing yet leaves none.
  leave(ent: HostEnt, level: number, team: number): void {
    const mb = this.keyOf(ent.peer);
    this.forget(ent.peer);
    if (ent.kills === 0 && ent.deaths === 0 && level === 0) return;
    const rec: Away = { mb, name: Array.from(ent.name).slice(0, NAME_MAX).join(''), kills: ent.kills, deaths: ent.deaths, level, team };
    this.away = [...this.away.filter((a) => !(mb !== '' && a.mb === mb)), rec].slice(-KEEP);
  }

  // The seat that is this person's. Without a member id the name decides, but only when it is unambiguous.
  claim(key: string, name: string, presentNames: string[]): Away | null {
    let at = -1;
    if (key !== '') at = this.away.findIndex((a) => a.mb === key);
    else {
      const same = this.away.filter((a) => a.name === name);
      if (same.length === 1 && !presentNames.includes(name)) at = this.away.indexOf(same[0]);
    }
    if (at < 0) return null;
    return this.away.splice(at, 1)[0];
  }

  clearAway(): void {
    this.away = [];
  }

  toWire(): Array<[string, string, number, number, number, number]> {
    return this.away.map((a) => [a.mb, a.name, a.kills, a.deaths, a.level, a.team]);
  }

  restore(away: Away[]): void {
    this.away = away.slice(-KEEP);
  }
}
