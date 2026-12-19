import { cleanKit } from './loadout.ts';

// What each setting may be. The start screen's sliders and the saved copy both follow this.
export const RANGES = {
  sens: [0.1, 8],
  zoomSens: [0.2, 2],
  touchSens: [0.2, 3],
  fov: [70, 125],
  volume: [0, 1],
  ambience: [0, 1],
  motion: [0, 1],
} as const;

export interface Settings { sens: number; zoomSens: number; touchSens: number; fov: number; volume: number; ambience: number; motion: number; quality: number; adaptive: boolean; primary: number; secondary: number; damageNumbers: boolean }

const QUALITIES = 5;
// The server hands back whatever an older or newer page wrote, so every field is checked on its own.
export function cleanSettings(raw: unknown): Partial<Settings> {
  if (typeof raw !== 'object' || raw === null) return {};
  const o = raw as Record<string, unknown>;
  const out: Partial<Settings> = {};
  for (const key of Object.keys(RANGES) as Array<keyof typeof RANGES>) {
    const v = o[key];
    const [min, max] = RANGES[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = Math.min(max, Math.max(min, v));
  }
  const q = o.quality;
  if (typeof q === 'number' && Number.isInteger(q) && q >= 0 && q < QUALITIES) out.quality = q;
  const kit = cleanKit(o.primary, o.secondary);
  if (kit) [out.primary, out.secondary] = kit;
  if (typeof o.adaptive === 'boolean') out.adaptive = o.adaptive;
  if (typeof o.damageNumbers === 'boolean') out.damageNumbers = o.damageNumbers;
  return out;
}
