import { clamp } from '../../../../web-shared/src/util.ts';

export interface Settings { sfx: number; music: number; motion: boolean; hints: boolean }

export const DEFAULTS: Settings = { sfx: 0.7, music: 0.3, motion: true, hints: true };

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
  if (typeof o.hints === 'boolean') out.hints = o.hints;
  return out;
}
