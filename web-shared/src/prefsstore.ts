import { createSettingsSync, type SettingsStorage } from './settingssync.ts';

export interface Saved<P, S> { prefs: Partial<P>; stats: Partial<S> }

type State<P, S> = P & { stats: S };

// Settings plus totals. A total is a change to add, so one counted before the saved copy arrived is added to it.
export class PrefsStore<P extends object, S extends object> {
  prefs: P;
  stats: S;
  private storage: SettingsStorage | null = null;
  private readonly sync;

  constructor(
    protected readonly onChange: () => void,
    defaults: P,
    emptyStats: S,
    clean: (raw: unknown) => Saved<P, S>,
    encode: (prefs: P, stats: S) => unknown = (p, t) => ({ v: 1, p, t }),
  ) {
    this.prefs = { ...defaults };
    this.stats = { ...emptyStats };
    this.sync = createSettingsSync<State<P, S>>({
      storage: {
        load: (done) => (this.storage ? this.storage.load(done) : done({ ok: false })),
        save: (value, done) => (this.storage ? this.storage.save(value, done) : done(false)),
      },
      start: { ...defaults, stats: { ...emptyStats } },
      clean: (raw) => {
        const got = clean(raw);
        return { ...got.prefs, stats: { ...emptyStats, ...got.stats } } as Partial<State<P, S>>;
      },
      encode: ({ stats, ...prefs }) => encode(prefs as unknown as P, stats),
      apply: () => {
        this.refresh();
        this.onChange();
      },
    });
  }

  get loaded(): boolean {
    return this.sync.loaded;
  }

  // Run on every connection.
  attach(storage: SettingsStorage): Promise<void> {
    this.storage = storage;
    return this.sync.connected();
  }

  set(p: Partial<P>): void {
    this.sync.change(p as Partial<State<P, S>>);
    this.refresh();
    this.onChange();
  }

  protected count(add: (stats: S) => S): void {
    this.sync.update((s: State<P, S>) => ({ ...s, stats: add(s.stats) }));
    this.refresh();
    this.onChange();
  }

  flush(): Promise<void> {
    return this.sync.flush();
  }

  private refresh(): void {
    const { stats, ...prefs } = this.sync.value;
    this.prefs = prefs as unknown as P;
    this.stats = stats;
  }
}
