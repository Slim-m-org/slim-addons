// SPDX-License-Identifier: MIT
export function parseHex(c: string): [number, number, number] {
  const h = c.startsWith('#') ? c.slice(1) : c;
  const full = h.length === 3 ? [...h].map((x) => x + x).join('') : h;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex(r: number, g: number, b: number): string {
  const f = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`;
}

export function mix(a: string, b: string, k: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  return toHex(ar + (br - ar) * k, ag + (bg - ag) * k, ab + (bb - ab) * k);
}

export const darken = (c: string, k: number): string => mix(c, '#14110f', k);
export const lighten = (c: string, k: number): string => mix(c, '#fffaf0', k);

export function isHex(c: string): boolean {
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c);
}
