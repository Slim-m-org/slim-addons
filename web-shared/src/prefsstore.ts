const SAVE_AFTER_MS = 1200;
const RETRY_MS = 5000;
const MAX_TRIES = 3;

export interface Saved<P, S> { prefs: Partial<P>; stats: Partial<S> }

export interface PrefsLink {
  load(): boolean;
  save(d: unknown): boolean;
}

// Nothing is written before the server answers `load`, so a slow answer is never overwritten with defaults.
export class PrefsStore<P extends object, S extends object> {
  prefs: P;
  stats: S;
  loaded = false;
  private dirty = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private tries = 0;
  private link: PrefsLink | null = null;

  constructor(
    protected readonly onChange: () => void,
    defaults: P,
    emptyStats: S,
    private readonly clean: (raw: unknown) => Saved<P, S>,
  ) {
    this.prefs = { ...defaults };
    this.stats = { ...emptyStats };
  }

  attach(link: PrefsLink): void {
    this.link = link;
    link.load();
  }

  onSaved(d: unknown): void {
    const got = this.clean(d);
    if (!this.loaded) {
      // Anything changed before the answer came is newer than what was saved.
      if (!this.dirty) this.prefs = { ...this.prefs, ...got.prefs };
      this.stats = { ...this.stats, ...got.stats };
      this.loaded = true;
      this.onChange();
    }
    if (this.dirty) this.queue();
  }

  set(p: Partial<P>): void {
    this.prefs = { ...this.prefs, ...p };
    this.touch();
  }

  protected touch(): void {
    this.dirty = true;
    this.tries = 0;
    this.onChange();
    this.queue();
  }

  private queue(): void {
    if (this.timer || !this.loaded) return;
    this.timer = setTimeout(() => { this.timer = null; this.flush(); }, SAVE_AFTER_MS);
  }

  flush(): void {
    if (!this.dirty || !this.loaded || !this.link) return;
    if (this.link.save({ v: 1, p: this.prefs, t: this.stats })) {
      this.dirty = false;
      this.tries = 0;
    } else if (++this.tries < MAX_TRIES) this.timer = setTimeout(() => { this.timer = null; this.flush(); }, RETRY_MS);
  }
}
