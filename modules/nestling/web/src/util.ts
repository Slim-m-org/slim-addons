import { cut, plural } from '../../../../web-shared/src/util.ts';

// Names come from other pages, so they are cut to something that fits a score row.
export function cleanName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim() : '';
  return cut(s || 'Player', 20).trim() || 'Player';
}

export const points = (n: number): string => plural(n, 'point');

export function tableId(rnd: () => number): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(rnd() * 31)];
  return s;
}
