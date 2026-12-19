import { cut } from '../../../../web-shared/src/util.ts';

// The relay's per-person key is long, so pages share a short hash of it; empty when the relay sent none.
export function memberKey(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length === 0) return '';
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (const ch of raw.slice(0, 128)) {
    const c = ch.codePointAt(0) ?? 0;
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b + c, 0x85ebca6b) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

const SUFFIX = / \(\d\)$/;

export function baseName(name: string): string {
  return name.replace(SUFFIX, '');
}

// A name no one else in the room has: a second Ada becomes "Ada (2)" on every screen.
export function uniqueName(name: string, taken: readonly string[]): string {
  if (!taken.includes(name)) return name;
  const base = cut(name, 18);
  for (let n = 2; n < 10; n++) if (!taken.includes(`${base} (${n})`)) return `${base} (${n})`;
  return name;
}
