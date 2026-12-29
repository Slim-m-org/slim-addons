// Keeps a game's settings in step with what the relay holds. See README.md, "Saved settings".

const SAVE_AFTER_MS = 1000;
const RETRY_MS = 3000;
const RETRY_CAP_MS = 30000;
const ANSWER_MS = 10000;
const TELL_AFTER = 3;
const SHOWN_MS = 6000;

export const NOT_SAVED = 'Your settings could not be saved. The game will keep trying.';

// Where the saved value lives. `done` is called once, at once or later; `ok: false` means the saved value is unknown.
export interface Loaded { ok: boolean; value?: unknown }
export interface SettingsStorage {
  load(done: (answer: Loaded) => void): unknown;
  save(value: unknown, done: (ok: boolean) => void): unknown;
}
export interface KeyStore {
  get(key: string): Promise<{ value: unknown }>;
  set(key: string, value: unknown): Promise<unknown>;
}

export interface SettingsOptions<S> {
  storage: SettingsStorage;
  start?: S;
  // For a page that edits its own settings object and then calls `changed()`.
  read?: () => Partial<S>;
  clean: (saved: unknown) => Partial<S>;
  encode?: (settings: S) => unknown;
  apply?: (settings: S) => void;
  refused?: () => void;
  // Numbers that only move forward, such as the furthest level reached.
  onlyUp?: Array<keyof S>;
}

// The server sends an object's keys back in its own order.
const sorted = (_: string, v: unknown): unknown =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v;
const canon = (v: unknown): string | undefined => JSON.stringify(v, sorted);
const same = (a: unknown, b: unknown): boolean => canon(a) === canon(b);
const defined = (o: object): object => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const backoff = (failed: number): number => Math.min(RETRY_CAP_MS, RETRY_MS * 2 ** failed);

// An answer that never comes counts as a failure, and one that comes too late counts for nothing.
function within<T>(call: (finish: (answer: T) => void) => void, lost: T, done: (answer: T) => void): void {
  let over = false;
  const finish = (answer: T): void => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    done(answer);
  };
  const timer = setTimeout(() => finish(lost), ANSWER_MS);
  call(finish);
}

function sayNotSaved(): void {
  if (typeof document === 'undefined') return;
  const el = document.createElement('div');
  el.className = 'ui-notice ui-notice--bad';
  el.setAttribute('role', 'status');
  el.textContent = NOT_SAVED;
  el.style.cssText = 'position:fixed;left:50%;top:calc(8px + env(safe-area-inset-top));transform:translateX(-50%);z-index:60;pointer-events:none;width:max-content;max-width:90vw';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), SHOWN_MS);
}

export function netStorage(net: () => SettingsStorage | null): SettingsStorage {
  return {
    load(done) {
      const n = net();
      if (n) n.load(done);
      else done({ ok: false });
    },
    save(value, done) {
      const n = net();
      if (n) n.save(value, done);
      else done(false);
    },
  };
}

export function keyStorage(store: () => KeyStore | null, key: string): SettingsStorage {
  return {
    load(done) {
      const kv = store();
      if (!kv) done({ ok: false });
      else kv.get(key).then((got) => done({ ok: true, value: got.value }), () => done({ ok: false }));
    },
    save(value, done) {
      const kv = store();
      if (!kv) done(false);
      else kv.set(key, value).then(() => done(true), () => done(false));
    },
  };
}

// Nothing is written until the saved value has been read. A change made before that is replayed on
// top of what arrives, so only what was changed here wins.
export function createSettingsSync<S extends object>({ storage, start, read, clean, encode = (s) => s, apply = () => undefined, refused = sayNotSaved, onlyUp = [] }: SettingsOptions<S>) {
  let base = { ...(start ?? read?.()) } as S;
  let current = base;
  let queue: Array<{ id: number; change: (s: S) => S }> = [];
  let lastId = 0;
  let sentId = 0;
  let keptId = 0;
  let inFlight = 0;
  // Saves nothing has confirmed; one whose answer was lost shows up in a later load.
  let unsure: Array<{ upTo: number; text: string | undefined }> = [];
  let loaded = false;
  let reading: Array<(ok: boolean) => void> | null = null;
  let loadFailures = 0;
  let saveFailures = 0;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let loadTimer: ReturnType<typeof setTimeout> | undefined;

  function later(ms: number, send: () => unknown = readThenSend): void {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(send, ms);
  }

  function update(change: (s: S) => S): void {
    queue.push({ id: ++lastId, change });
    current = change(current);
    later(SAVE_AFTER_MS);
  }

  function patched(s: S, moved: Array<[string, unknown]>): S {
    const next = { ...s } as Record<string, unknown>;
    for (const [key, value] of moved) next[key] = onlyUp.includes(key as keyof S) ? Math.max(next[key] as number, value as number) : value;
    return next as S;
  }

  function change(patch: Partial<S>): void {
    const moved = Object.entries(patch).filter(([key, value]) => !same(current[key as keyof S], value));
    if (moved.length) update((s) => patched(s, moved));
  }

  function keep(upTo: number): void {
    keptId = upTo;
    queue = queue.filter((q) => q.id > upTo);
    unsure = unsure.filter((u) => u.upTo > upTo);
  }

  // What was saved replaces what is known here, and what is still unsaved goes on top.
  function take(value: unknown): void {
    if (value !== null && value !== undefined) {
      const arrivedAs = canon(value);
      const landed = Math.max(keptId, ...unsure.filter((u) => u.text === arrivedAs).map((u) => u.upTo));
      if (landed > keptId) keep(landed);
      base = { ...base, ...defined(clean(value)) };
    }
    const before = current;
    current = queue.reduce((s, q) => q.change(s), base);
    const first = !loaded;
    loaded = true;
    if (first || !same(before, current)) apply(defined(current) as S);
  }

  // One read at a time; whoever asks meanwhile gets the same answer.
  function fetch(then: (ok: boolean) => void): void {
    if (reading) {
      reading.push(then);
      return;
    }
    reading = [then];
    within<Loaded>((done) => storage.load(done), { ok: false }, (answer) => {
      const waiting = reading ?? [];
      reading = null;
      if (answer.ok) take(answer.value);
      for (const tell of waiting) tell(answer.ok);
    });
  }

  // To run on every connection.
  function connected(): Promise<void> {
    clearTimeout(loadTimer);
    return new Promise<void>((resolve) => {
      fetch((ok) => {
        if (!ok) loadTimer = setTimeout(connected, backoff(loadFailures++));
        else {
          loadFailures = 0;
          if (queue.length) later(0, flush);
        }
        resolve();
      });
    });
  }

  function failed(): void {
    if (++saveFailures === TELL_AFTER) refused();
    later(backoff(saveFailures - 1));
  }

  // Another window may have saved since, so the changes are laid on a fresh read before writing.
  function readThenSend(): void {
    if (!loaded || lastId <= keptId) return;
    fetch((ok) => {
      if (ok) void flush();
      else failed();
    });
  }

  function settle(upTo: number, sent: S, ok: boolean): void {
    inFlight--;
    if (ok) {
      if (upTo > keptId) {
        base = sent;
        keep(upTo);
      }
      saveFailures = 0;
      if (queue.length && !inFlight) later(SAVE_AFTER_MS);
    } else if (upTo > keptId) {
      sentId = keptId;
      failed();
    }
  }

  // Sends what has not been sent yet without waiting, for a page that is about to be hidden.
  function flush(): Promise<void> {
    clearTimeout(saveTimer);
    const upTo = lastId;
    if (!loaded || upTo <= keptId || (inFlight && upTo <= sentId)) return Promise.resolve();
    sentId = upTo;
    inFlight++;
    const sent = current;
    const value = encode(sent);
    const text = canon(value);
    if (!unsure.some((u) => u.upTo === upTo && u.text === text)) unsure.push({ upTo, text });
    return new Promise<void>((resolve) => {
      within<boolean>((done) => storage.save(value, done), false, (ok) => {
        settle(upTo, sent, ok);
        resolve();
      });
    });
  }

  return {
    get value() {
      return current;
    },
    get loaded() {
      return loaded;
    },
    get pending() {
      return queue.length > 0;
    },
    change,
    update,
    changed() {
      if (read) change(read());
    },
    connected,
    flush,
  };
}
