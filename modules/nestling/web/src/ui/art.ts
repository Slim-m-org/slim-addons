import { drawBird, drawHabitat, drawResource, LOOKS, type HabitatKind, type ResourceKind } from '../art/index.ts';
import { BIRDS } from '../data/index.ts';
import { HABS, type Hab } from '../rules/types.ts';

const KIND: Record<Hab, HabitatKind> = { canopy: 'forest', reeds: 'wetland', heath: 'grassland', crag: 'mountain' };
const SEA = new Set(['alcidae', 'sulidae', 'laridae', 'phalacrocoracidae', 'procellariidae', 'haematopodidae']);
const FOODS: ResourceKind[] = ['seed', 'berry', 'grub', 'fish'];

export function sceneKind(idx: number, hab: Hab): HabitatKind {
  return hab === 'crag' && SEA.has(BIRDS[idx].fam) ? 'coast' : KIND[hab];
}

export const habOf = (idx: number, row = -1): Hab => (row >= 0 ? HABS[row] : BIRDS[idx].habs[0]);

const still = new Map<string, HTMLCanvasElement>();

function sized(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

// Paints the bird on its habitat. A time makes it move; without one it is a still picture.
export function paintScene(canvas: HTMLCanvasElement, idx: number, hab: Hab, w: number, h: number, t?: number): void {
  const ctx = sized(canvas, w, h);
  const look = LOOKS[BIRDS[idx].id];
  if (!ctx || !look) return;
  drawHabitat(ctx, sceneKind(idx, hab), 0, 0, w, h, t);
  drawBird(ctx, look, w * 0.5, h * 0.6, Math.min(w, h) * 0.92, t);
}

export function sceneCanvas(idx: number, hab: Hab, w: number, h: number): HTMLCanvasElement {
  const key = `${idx}.${hab}.${w}.${h}`;
  let src = still.get(key);
  if (!src) {
    src = document.createElement('canvas');
    paintScene(src, idx, hab, w, h);
    still.set(key, src);
  }
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  c.getContext('2d')?.drawImage(src, 0, 0);
  return c;
}

const icons = new Map<string, string>();

export function foodIcon(food: number, size = 18): HTMLImageElement {
  const key = `${food}.${size}`;
  let url = icons.get(key);
  if (!url) {
    const c = document.createElement('canvas');
    const ctx = sized(c, size, size);
    if (ctx) drawResource(ctx, FOODS[food], size / 2, size / 2, size);
    url = c.toDataURL();
    icons.set(key, url);
  }
  const img = document.createElement('img');
  img.src = url;
  img.width = size;
  img.height = size;
  img.alt = ['seed', 'berry', 'grub', 'fish'][food];
  img.className = 'fi';
  return img;
}

const scenes = new Map<string, string>();

// A quiet habitat picture to sit behind a board row.
export function rowScene(hab: Hab): string {
  let url = scenes.get(hab);
  if (!url) {
    const c = document.createElement('canvas');
    const ctx = sized(c, 480, 120);
    if (ctx) drawHabitat(ctx, KIND[hab], 0, 0, 480, 120);
    url = `url(${c.toDataURL()})`;
    scenes.set(hab, url);
  }
  return url;
}

const FOOD_WORD = /\b(seeds?|berr(?:y|ies)|grubs?|fish)\b/gi;

// Writes a sentence with each food word turned into its picture, so a bird can be read at a glance.
export function withFoodIcons(text: string): Array<Node | string> {
  const out: Array<Node | string> = [];
  let last = 0;
  for (const m of text.matchAll(FOOD_WORD)) {
    out.push(text.slice(last, m.index));
    const w = m[0].toLowerCase();
    out.push(foodIcon(['seed', 'berr', 'grub', 'fish'].findIndex((p) => w.startsWith(p)), 13));
    last = (m.index ?? 0) + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}
