import { clamp } from './util.ts';

export interface Settings { sfx: number; music: number; motion: boolean; hints: boolean }

export const DEFAULTS: Settings = { sfx: 0.7, music: 0.3, motion: true, hints: true };

const SAVE_AFTER_MS = 1000;
const RETRY_AFTER_MS = 5000;
const MAX_RETRIES = 3;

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

export interface PrefsHost {
  read(): Partial<Settings>;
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
