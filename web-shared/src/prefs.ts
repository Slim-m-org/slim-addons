const SAVE_AFTER_MS = 1000;
const RETRY_AFTER_MS = 5000;
const MAX_RETRIES = 3;

export interface PrefsHost<S> {
  read(): Partial<S>;
  apply(saved: Partial<S>): void;
  // False when it could not be sent.
  send(value: Partial<S>): boolean;
}

// Keeps the player's settings on the server. Until the server answers `load` nothing is written,
// so a server without storage is left alone and a slow answer is never overwritten with defaults.
export class Prefs<S> {
  private ready = false;
  private dirty = false;
  private retries = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly host: PrefsHost<S>, private readonly clean: (raw: unknown) => Partial<S>) {}

  onSaved(raw: unknown): void {
    if (this.ready) return;
    this.ready = true;
    if (this.dirty) this.later(SAVE_AFTER_MS);
    else this.host.apply(this.clean(raw));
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
    else if (this.retries < MAX_RETRIES) {
      this.retries++;
      this.later(RETRY_AFTER_MS);
    }
  }

  private later(ms: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), ms);
  }
}
