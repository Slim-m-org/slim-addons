import type { Act } from './game.ts';

export interface Entry { a: Act; by: number }

// A move as a short plain string, so a saved game stays far below the store's size limits.
export function encodeAct(a: Act): string {
  switch (a.t) {
    case 'k': return `k${a.s}.${a.i}`;
    case 'f': return `f${a.p.join(',')}`;
    case 'w': return `w${a.c}.${a.h}.${a.pay.join(',')}`;
    case 'n': return `n${a.e.join(',')}`;
    case 's': return `s${a.d.join(',')}`;
    case 'c': return `c${a.v}`;
    case 'x': return `x${esc(a.u)}.${esc(a.n)}`;
  }
}

const esc = (s: string): string => encodeURIComponent(s).replaceAll('.', '%2E');
const nums = (s: string): number[] => (s === '' ? [] : s.split(',').map(Number));

export function decodeAct(s: string): Act | null {
  const rest = s.slice(1);
  switch (s[0]) {
    case 'k': {
      const [a, b] = rest.split('.').map(Number);
      return { t: 'k', s: a, i: b };
    }
    case 'f': return { t: 'f', p: nums(rest) };
    case 'w': {
      const [c, h, pay] = rest.split('.');
      return { t: 'w', c: Number(c), h: Number(h), pay: nums(pay ?? '') };
    }
    case 'n': return { t: 'n', e: nums(rest) };
    case 's': return { t: 's', d: nums(rest) };
    case 'c': return { t: 'c', v: Number(rest) };
    case 'x': {
      const [u, n] = rest.split('.');
      try {
        return n === undefined ? null : { t: 'x', u: decodeURIComponent(u), n: decodeURIComponent(n) };
      } catch {
        return null;
      }
    }
    default: return null;
  }
}

export const encodeEntry = (e: Entry): string => `${e.by}${encodeAct(e.a)}`;

export function decodeEntry(s: string): Entry | null {
  const by = Number(s[0]);
  const a = decodeAct(s.slice(1));
  return a && Number.isInteger(by) ? { a, by } : null;
}

export function chunkLog(log: Entry[], size: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const e of log) {
    const s = encodeEntry(e);
    if (cur && cur.length + s.length + 1 > size) {
      out.push(cur);
      cur = '';
    }
    cur += (cur ? ';' : '') + s;
  }
  if (cur || out.length === 0) out.push(cur);
  return out;
}

export function parseLog(chunks: string[]): Entry[] | null {
  const out: Entry[] = [];
  for (const c of chunks) {
    for (const part of c === '' ? [] : c.split(';')) {
      const e = decodeEntry(part);
      if (!e) return null;
      out.push(e);
    }
  }
  return out;
}
