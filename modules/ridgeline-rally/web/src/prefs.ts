export interface Settings {
  fx: number;
  music: number;
  // The engines and the wind, on top of the effects volume.
  engine: number;
  quality: number;
  shake: boolean;
  steer: number;
  color: number;
  // Show the speed in miles an hour instead of kilometres.
  mph: boolean;
}

export const DEFAULTS: Settings = { fx: 0.8, music: 0.5, engine: 0.5, quality: 2, shake: true, steer: 1, color: -1, mph: false };

export const RANGES = { fx: [0, 1], music: [0, 1], engine: [0, 1], steer: [0.5, 1.5] } as const;

// Whatever an older or newer page saved, one field at a time, so a bad value never gets in.
export function cleanSettings(raw: unknown): Partial<Settings> {
  if (typeof raw !== 'object' || raw === null) return {};
  const o = raw as Record<string, unknown>;
  const out: Partial<Settings> = {};
  for (const key of Object.keys(RANGES) as Array<keyof typeof RANGES>) {
    const v = o[key];
    const [lo, hi] = RANGES[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = Math.min(hi, Math.max(lo, v));
  }
  if (typeof o.quality === 'number' && Number.isInteger(o.quality) && o.quality >= 0 && o.quality <= 3) out.quality = o.quality;
  if (typeof o.color === 'number' && Number.isInteger(o.color) && o.color >= -1 && o.color <= 7) out.color = o.color;
  if (typeof o.shake === 'boolean') out.shake = o.shake;
  if (typeof o.mph === 'boolean') out.mph = o.mph;
  return out;
}
