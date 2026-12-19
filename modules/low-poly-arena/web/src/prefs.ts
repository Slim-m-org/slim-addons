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
const SAVE_AFTER_MS = 1000;
const RETRY_AFTER_MS = 5000;
const MAX_RETRIES = 3;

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

export interface PrefsHost {
  // What to keep now.
  read(): Partial<Settings>;
  // Take these over the defaults.
  apply(saved: Partial<Settings>): void;
  // False when it could not be sent.
  send(value: Partial<Settings>): boolean;
}

// Keeps the player's settings on the server. Until the server answers `load` nothing is written,
// so a server without storage is left alone and a slow answer is never overwritten with defaults.
export class Prefs {
  private ready = false;
  private dirty = false;
  private retries = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly host: PrefsHost) {}

  onSaved(raw: unknown): void {
    if (this.ready) return;
    this.ready = true;
    // A change made before the answer is newer than what was saved.
    if (this.dirty) this.later(SAVE_AFTER_MS);
    else this.host.apply(cleanSettings(raw));
  }

  onStored(ok: boolean): void {
    if (ok) {
      this.retries = 0;
      return;
    }
    if (!this.ready || this.retries >= MAX_RETRIES) return;
    this.retries++;
    this.dirty = true;
    this.later(RETRY_AFTER_MS);
  }

  changed(): void {
    this.dirty = true;
    this.retries = 0;
    if (this.ready) this.later(SAVE_AFTER_MS);
  }

  // Called when the page is about to go, or is back online.
  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.ready || !this.dirty) return;
    if (this.host.send(this.host.read())) this.dirty = false;
  }

  private later(ms: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), ms);
  }
}
