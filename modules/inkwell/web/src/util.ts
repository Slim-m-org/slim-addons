export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

// A lone half of an emoji makes the relay refuse the whole frame, so text is cleaned of them before it travels.
export function wellFormed(s: string): string {
  return s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
}

// Cuts to at most n UTF-16 units, as the relay and the wire checks count, never through the middle of a character.
export function clip(s: string, n: number): string {
  const clean = wellFormed(s);
  if (clean.length <= n) return clean;
  let out = '';
  for (const ch of clean) {
    if (out.length + ch.length > n) break;
    out += ch;
  }
  return out;
}

// Names come from other pages, so they are cut to something that fits a score row.
export function cleanName(raw: unknown): string {
  const s = typeof raw === 'string' ? wellFormed(raw).replace(/[\u0000-\u001f\u007f<>]/g, '').trim() : '';
  return clip(s || 'Player', 20);
}

export function shuffle<T>(items: T[], rnd: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function isFiniteInt(v: unknown, lo: number, hi: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
}

// Hue 0-359, saturation and lightness 0-100, as one 24-bit colour.
export function hslToRgb(hue: number, sat: number, light: number): number {
  const s = clamp(sat, 0, 100) / 100;
  const l = clamp(light, 0, 100) / 100;
  const k = (n: number): number => (n + (((hue % 360) + 360) % 360) / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return (f(0) << 16) | (f(8) << 8) | f(4);
}

export function rgbToHsl(rgb: number): [number, number, number] {
  const r = ((rgb >> 16) & 255) / 255;
  const g = ((rgb >> 8) & 255) / 255;
  const b = (rgb & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, Math.round(l * 100)];
  const s = d / (1 - Math.abs(2 * l - 1));
  const sector = [((g - b) / d) % 6, (b - r) / d + 2, (r - g) / d + 4][max === r ? 0 : 1 + Number(max !== g)];
  const hue = Math.round(sector * 60);
  return [(hue + 360) % 360, Math.round(s * 100), Math.round(l * 100)];
}
