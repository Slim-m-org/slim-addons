import { BRUSH_WIDTHS, DEFAULT_WIDTH, PALETTE } from './consts.ts';
import { clamp } from '../../../../web-shared/src/util.ts';

export interface Settings { sfx: number; music: number; motion: boolean; color: number; width: number; custom: number }

export const DEFAULTS: Settings = { sfx: 0.8, music: 0.35, motion: true, color: PALETTE[0], width: DEFAULT_WIDTH, custom: 0xff7a1a };

// The server hands back whatever an older or newer page wrote, so every field is checked on its own.
export function cleanSettings(raw: unknown): Partial<Settings> {
  if (typeof raw !== 'object' || raw === null) return {};
  const o = raw as Record<string, unknown>;
  const out: Partial<Settings> = {};
  for (const k of ['sfx', 'music'] as const) {
    const v = o[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = clamp(v, 0, 1);
  }
  if (typeof o.motion === 'boolean') out.motion = o.motion;
  // Pages before the palette grew saved a small index into the old twelve colours.
  if (typeof o.color === 'number' && Number.isInteger(o.color) && o.color >= 0 && o.color <= 0xffffff) out.color = o.color < PALETTE.length ? PALETTE[o.color] : o.color;
  if (typeof o.custom === 'number' && Number.isInteger(o.custom) && o.custom >= 0 && o.custom <= 0xffffff) out.custom = o.custom;
  if (typeof o.width === 'number' && Number.isInteger(o.width) && o.width >= 0 && o.width < BRUSH_WIDTHS.length) out.width = o.width;
  return out;
}
