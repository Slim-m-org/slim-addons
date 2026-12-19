import { h } from '../../../../../web-shared/src/dom.ts';

const HUES = [8, 28, 46, 96, 150, 176, 204, 228, 262, 292, 330, 352];

export function hueOf(id: string): number {
  let n = 0;
  for (const c of id) n = (n * 31 + (c.codePointAt(0) ?? 0)) >>> 0;
  return HUES[n % HUES.length];
}

export function avatar(id: string, name: string, size = 36): HTMLElement {
  const hue = hueOf(id);
  const a = h('span', { class: 'ui-avatar', text: (name.trim()[0] ?? '?').toUpperCase() });
  a.style.setProperty('--hue', String(hue));
  a.style.width = a.style.height = `${size}px`;
  a.style.fontSize = `${Math.round(size * 0.46)}px`;
  return a;
}
