import { isWhatsNewOpen, showCard, type Card, type CardHooks } from './whatsnewcard.ts';

export { isWhatsNewOpen };

export interface WhatsNewEntry { version: string; changes: string[] }
export interface WhatsNewData { version: string; entries: WhatsNewEntry[] }

// What the build put in the page; absent when a page is run from source.
declare const __WHATS_NEW__: WhatsNewData | null;

export const SEEN_KEY = 'whats_new_seen';
const POLL_MS = 400;
const STORE_WAIT_MS = 60000;
const GIVE_UP_MS = 300000;
const READ_MS = 4000;

export type Decision = { act: 'show'; entries: WhatsNewEntry[] } | { act: 'record' } | { act: 'none' };

// Numeric major.minor.patch, or null when the text is not one; a suffix such as -beta is ignored.
export function parseVersion(text: unknown): [number, number, number] | null {
  const m = typeof text === 'string' ? /^(\d+)\.(\d+)\.(\d+)/.exec(text) : null;
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

// Negative when a is older than b, null when either is not a version.
export function compareVersions(a: unknown, b: unknown): number | null {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return null;
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

// `stored` is undefined when the store could not answer, null when this player has never stored a version.
export function decide(stored: unknown, data: WhatsNewData | null): Decision {
  if (stored === undefined || !data || stored === data.version) return { act: 'none' };
  const behind = compareVersions(stored, data.version);
  if (behind === null) return { act: 'record' };
  if (behind >= 0) return { act: 'none' };
  const current = data.entries[0];
  if (current?.version !== data.version) return { act: 'record' };
  const newer = data.entries.filter((e) => (compareVersions(e.version, stored) ?? -1) > 0 && (compareVersions(e.version, data.version) ?? 1) <= 0);
  return { act: 'show', entries: newer.length > 0 ? newer : [current] };
}

// What the marker becomes: only ever a newer version.
export function nextMarker(old: unknown, version: string): unknown {
  return (compareVersions(old, version) ?? -1) < 0 ? version : old;
}

export interface SeenStore {
  get(key: string): Promise<{ value: unknown }>;
  // Reads, calls `change(old)` and writes what it returns only if nothing wrote in between, as the store helper's does.
  update(key: string, change: (old: unknown) => unknown): Promise<unknown>;
}

export interface WhatsNewHost {
  // The player's own store, or null while there is none.
  store(): SeenStore | null;
  // True on the start screen, where nothing is being played.
  atMenu(): boolean;
}

// What the controller needs from the page, so a test can stand in for it.
export interface WhatsNewEnv {
  every(step: () => void, ms: number): () => void;
  visible(): boolean;
  present(data: WhatsNewData, entries: WhatsNewEntry[], hooks: CardHooks): Card;
}

const realEnv: WhatsNewEnv = {
  every: (step, ms) => {
    const timer = setInterval(step, ms);
    return () => clearInterval(timer);
  },
  visible: () => document.visibilityState === 'visible',
  present: showCard,
};

// Waits for the store, reads the last version this player was told about, and shows the note at the start screen.
// It counts as told once the player dismisses it or has had it open for READ_MS; a note that play pushed away sooner shows again at the next menu.
// The timer stops on every way out: nothing to show, told, or no store or menu for too long.
export function startWhatsNew(host: WhatsNewHost, data: WhatsNewData | null = typeof __WHATS_NEW__ === 'undefined' ? null : __WHATS_NEW__, env: WhatsNewEnv = realEnv): void {
  if (!data) return;
  let waited = 0;
  let elapsed = 0;
  let busy = false;
  let pending = false;
  let told = false;
  let card: Card | null = null;
  let seenMs = 0;
  let held: SeenStore | null = null;
  let cancel: (() => void) | null = null;
  const stop = (): void => {
    cancel?.();
    cancel = null;
    busy = true;
  };

  const mark = (store: SeenStore): void => {
    if (told) return;
    told = true;
    store.update(SEEN_KEY, (old) => nextMarker(old, data.version)).catch(() => undefined);
  };

  async function offer(store: SeenStore): Promise<void> {
    // The value is read again right before showing, in case another window has already told this player.
    const fresh = await store.get(SEEN_KEY).then((a) => a.value ?? null, () => undefined);
    const d = decide(fresh, data);
    if (d.act !== 'show') return stop();
    if (!host.atMenu() || !env.visible()) return;
    held = store;
    seenMs = 0;
    card = env.present(data!, d.entries, {
      onDismiss: () => mark(store),
      onClosed: () => {
        card = null;
        if (told) stop();
      },
    });
  }

  async function step(): Promise<void> {
    if (busy) return;
    elapsed += POLL_MS;
    // A note that is still owed keeps polling, however long the match ran.
    if (!card && !pending && elapsed >= GIVE_UP_MS) return stop();
    if (card) {
      // Only time with the tab showing counts as reading it.
      if (env.visible()) seenMs += POLL_MS;
      if (held && seenMs >= READ_MS) mark(held);
      if (!host.atMenu()) card.close();
      return;
    }
    busy = true;
    try {
      const store = host.store();
      if (!pending) {
        if (!store) {
          waited += POLL_MS;
          if (waited >= STORE_WAIT_MS) stop();
          return;
        }
        const first = decide(await store.get(SEEN_KEY).then((a) => a.value ?? null, () => undefined), data);
        if (first.act === 'show') pending = true;
        else {
          stop();
          if (first.act === 'record') mark(store);
          return;
        }
      }
      if (store && host.atMenu() && env.visible()) await offer(store);
    } finally {
      if (cancel) busy = false;
    }
  }

  cancel = env.every(() => void step(), POLL_MS);
}
