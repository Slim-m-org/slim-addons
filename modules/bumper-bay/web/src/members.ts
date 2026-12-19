import type { Member } from './wire.ts';

// A short stable hash of the relay's per-person id, so a snapshot can carry it without the full 128 characters.
export function shortKey(member: string | undefined): string {
  if (!member) return '';
  let a = 0x811c9dc5;
  let b = 0x9747b28c;
  for (let i = 0; i < member.length; i++) {
    const c = member.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x85ebca6b) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

// The away seat a returning person gets back, or null when they should get a fresh one.
export function claimAway(away: Member[], present: Member[], name: string, key: string): Member | null {
  if (key) return away.find((m) => m.key === key) ?? null;
  const named = away.filter((m) => same(m.name, name));
  const taken = present.some((m) => !m.bot && same(m.name, name));
  return named.length === 1 && !taken ? named[0] : null;
}

// Two people with one name are told apart on every screen: the later seat gets a number.
export function uniqueNames(members: Member[]): Member[] {
  const seen = new Map<string, number>();
  const ordered = [...members].sort((a, b) => a.slot - b.slot);
  const names = new Map<number, string>();
  for (const m of ordered) {
    const k = m.name.trim().toLowerCase();
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    names.set(m.slot, n === 1 ? m.name : `${m.name} (${n})`);
  }
  return members.map((m) => ({ ...m, name: names.get(m.slot) ?? m.name }));
}
