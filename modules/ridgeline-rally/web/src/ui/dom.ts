export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

const NS = 'http://www.w3.org/2000/svg';

// A few line icons, drawn here so the page needs no image files. Paths follow the Lucide set.
const PATHS: Record<string, string> = {
  boost: 'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z',
  shield: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z',
  slick: 'M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z',
  flare: 'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0 M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5',
  seeker: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M22 12h-4 M6 12H2 M12 6V2 M12 22v-4 M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  mine: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',
  quake: 'M22 12h-4l-3 9L9 3l-3 9H2',
  comet: 'M13 11a4 4 0 1 0 6-6 4 4 0 0 0-6 6z M4 20l9-9 M7 20l4-4 M4 17l4-4',
  settings: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z M4 22v-7',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3 M12 17h.01',
  trophy: 'M6 9H4.5a2.5 2.5 0 0 1 0-5H6 M18 9h1.5a2.5 2.5 0 0 0 0-5H18 M4 22h16 M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22 M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22 M18 2H6v7a6 6 0 0 0 12 0z',
  crown: 'M11.56 3.27a.5.5 0 0 1 .88 0l3.1 5.9a1 1 0 0 0 1.5.3l4.1-3.55a.5.5 0 0 1 .8.5l-2.4 11.2A1 1 0 0 1 18.55 18.4H5.45a1 1 0 0 1-.99-.78L2.06 6.42a.5.5 0 0 1 .8-.5l4.1 3.55a1 1 0 0 0 1.5-.3z M5 22h14',
  play: 'M6 3l14 9-14 9z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
  back: 'M19 12H5 M12 19l-7-7 7-7',
  eye: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
};

export function icon(name: string, size = 22): SVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of (PATHS[name] ?? '').split(' M')) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d.startsWith('M') ? d : `M${d}`);
    svg.appendChild(p);
  }
  return svg;
}

export function button(label: string, cls: string, onClick: () => void, iconName?: string): HTMLButtonElement {
  const b = el('button', ['ui-btn', ...cls.split(' ').filter(Boolean).map((c) => `ui-btn--${c}`)].join(' '));
  b.type = 'button';
  if (iconName) b.appendChild(icon(iconName, 20));
  el('span', '', label, b);
  b.addEventListener('click', onClick);
  return b;
}

export interface Segment<T> { label: string; value: T }

// A row of choices where exactly one is on.
export function segmented<T>(parent: HTMLElement, options: Array<Segment<T>>, get: () => T, pick: (v: T) => void): { refresh(): void; buttons: HTMLButtonElement[] } {
  const row = el('div', 'ui-seg', '', parent);
  row.setAttribute('role', 'radiogroup');
  const buttons = options.map((o) => {
    const b = el('button', '', o.label, row);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => pick(o.value));
    return b;
  });
  const refresh = (): void => {
    options.forEach((o, i) => {
      const on = o.value === get();
      buttons[i].classList.toggle('on', on);
      buttons[i].setAttribute('aria-checked', String(on));
    });
  };
  refresh();
  return { refresh, buttons };
}

export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

export function hex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}
