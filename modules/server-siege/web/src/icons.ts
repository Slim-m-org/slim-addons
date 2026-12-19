import { drawEnemy } from './draw-enemies.ts';
import { drawTower } from './draw-towers.ts';
import { pen } from './draw-kit.ts';
import { ENEMIES } from './content.ts';

const svg = (body: string): string => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const ICON = {
  help: svg('<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.6-3 4.4"/><path d="M12 17.8h.01"/>'),
  gear: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  sound: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
  mute: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/>'),
  play: svg('<path d="M7 4.5v15l12-7.5z"/>'),
  fast: svg('<path d="m4 5 8 7-8 7z"/><path d="m13 5 8 7-8 7z"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2A6.5 6.5 0 0 1 21.5 20"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  heart: svg('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>'),
  coin: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5c0-1 1-1.6 2.5-1.6s2.500.8 2.500 1.800c0 2.400-5 1.300-5 3.800 0 1 1.100 1.800 2.500 1.800s2.500-.6 2.500-1.600"/>'),
  skull: svg('<path d="M12 3a8 8 0 0 0-8 8c0 2.500 1.200 4.200 3 5.200V20h10v-3.800c1.800-1 3-2.700 3-5.200a8 8 0 0 0-8-8z"/><circle cx="9" cy="11" r="1.500"/><circle cx="15" cy="11" r="1.500"/>'),
  wing: svg('<path d="M3 15c4 1 8-1 10-6 1 3 4 5 8 5-2 3-6 5-10 5-3 0-6-1-8-4z"/>'),
  door: svg('<path d="M6 3h12v18H6z"/><path d="M14 12h.01"/>'),
  send: svg('<path d="m4 12 16-8-6 16-3-6z"/>'),
  sell: svg('<path d="M4 8h16l-1.500 12h-13z"/><path d="M8 8a4 4 0 0 1 8 0"/>'),
  up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
};

const cache = new Map<string, string>();

function paint(key: string, size: number, fn: (c: CanvasRenderingContext2D) => void): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const c = cv.getContext('2d')!;
  c.translate(size / 2, size * 0.54);
  c.scale(size * 0.82, size * 0.82);
  pen(c);
  fn(c);
  const url = cv.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

export const towerIcon = (kind: number, size = 96): string => paint(`t${kind}:${size}`, size, (c) => drawTower(c, kind, { a: 0, b: 0, t: 0.5, act: 0, color: '#fff' }));
export const enemyIcon = (type: number, size = 72): string => paint(`e${type}:${size}`, size, (c) => { c.scale(0.9 / Math.max(0.7, ENEMIES[type].size * 2.2), 0.9 / Math.max(0.7, ENEMIES[type].size * 2.2)); drawEnemy(c, type, 0.3, 0, ENEMIES[type].size); });
