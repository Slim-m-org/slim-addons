import type { Parts } from './stationmesh.ts';
import { blk } from './squaredetail.ts';
import { IRON, lit, shell } from './night/kit.ts';

// A five by seven bitmap face for the few letters the shop signs need; each row is five bits, left to right.
const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14], K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31], M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  W: [17, 17, 17, 21, 21, 27, 17], Y: [17, 17, 10, 4, 4, 4, 4], '1': [4, 12, 4, 4, 4, 4, 14], '4': [2, 6, 10, 18, 31, 2, 2],
};

export const signWidth = (text: string, px: number): number => text.length * 6 * px - px;

// Lettering as lit boards: `face` is the wall's normal axis ('z' or 'x') and `dir` which way it looks; the text runs left to right as seen by someone facing it.
export function sign(p: Parts, text: string, cx: number, y: number, cz: number, face: 'x' | 'z', dir: 1 | -1, px: number, hex: number, board: number): void {
  const w = signWidth(text, px) + px * 2;
  const along = (a: number): number[] => (face === 'z' ? [cx + a * dir, 0] : [cz - a * dir, 0]);
  const put = (a0: number, a1: number, y0: number, y1: number, d0: number, d1: number, on: boolean, color: number): void => {
    const [u0] = along(a0);
    const [u1] = along(a1);
    const lo = Math.min(u0, u1);
    const hi = Math.max(u0, u1);
    const base = face === 'z' ? cz : cx;
    const near = base + dir * d0;
    const far = base + dir * d1;
    const [n0, n1] = near < far ? [near, far] : [far, near];
    if (on) {
      const glow = lit(color, 1);
      const back = `${face}${dir > 0 ? 0 : 1}` as 'z0' | 'z1' | 'x0' | 'x1';
      if (face === 'z') shell(p.glow, [lo, y0, n0, hi, y1, n1], glow, ['y0', back]);
      else shell(p.glow, [n0, y0, lo, n1, y1, hi], glow, ['y0', back]);
    } else if (face === 'z') blk(p.dull, lo, y0, n0, hi, y1, n1, color, 0.01);
    else blk(p.dull, n0, y0, lo, n1, y1, hi, color, 0.01);
  };
  put(-w / 2, w / 2, y - px * 0.8, y + px * 7.8, 0, 0.12, false, board);
  const top = y + px * 7.8;
  const bottom = y - px * 0.8;
  for (const edge of [-w / 2 - px * 0.3, w / 2]) put(edge, edge + px * 0.3, bottom - px * 0.3, top + px * 0.3, 0.1, 0.14, false, IRON);
  for (const edge of [bottom - px * 0.3, top]) put(-w / 2, w / 2, edge, edge + px * 0.3, 0.1, 0.14, false, IRON);
  for (const a of [-w / 2 + px, w / 2 - px * 2]) for (const v of [bottom + px * 0.4, top - px * 0.8]) put(a, a + px, v, v + px * 0.4, -0.06, 0, false, IRON);
  let a = -signWidth(text, px) / 2;
  for (const ch of text) {
    const rows = FONT[ch] ?? [];
    rows.forEach((bits, r) => {
      for (let c = 0; c < 5; c++) {
        if (!(bits & (16 >> c))) continue;
        let end = c;
        while (end + 1 < 5 && bits & (16 >> (end + 1))) end++;
        put(a + c * px, a + (end + 1) * px, y + (6 - r) * px, y + (7 - r) * px, 0.12, 0.2, true, hex);
        c = end;
      }
    });
    a += px * 6;
  }
}
