import { clip } from './util.ts';

// The relay's member id is stable for one person in one game; seats keep only a short hash of it so every state frame stays small.
export function seatKey(member: string | undefined): string {
  if (!member) return '';
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < member.length; i++) {
    const c = member.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return ((b >>> 0).toString(36) + (a >>> 0).toString(36)).padStart(12, '0').slice(0, 14);
}

// Two people with one name are told apart by a number on every screen; the first to sit keeps the plain name.
export function shownNames(players: ReadonlyArray<{ id: string; name: string }>): Map<string, string> {
  const seen = new Map<string, number>();
  const out = new Map<string, string>();
  for (const p of players) {
    const n = (seen.get(p.name.toLowerCase()) ?? 0) + 1;
    seen.set(p.name.toLowerCase(), n);
    out.set(p.id, n === 1 ? p.name : `${clip(p.name, 16)} (${n})`);
  }
  return out;
}
