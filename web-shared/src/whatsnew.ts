import { h } from './dom.ts';

export interface WhatsNewEntry { version: string; changes: string[] }
export interface WhatsNewData { version: string; entries: WhatsNewEntry[] }

// What the build put in the page; absent when a page is run from source.
declare const __WHATS_NEW__: WhatsNewData | null;

export const SEEN_KEY = 'whats_new_seen';
const POLL_MS = 400;
const STORE_WAIT_MS = 60000;
const GIVE_UP_MS = 300000;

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

export interface Card { close(): void }

// What the controller needs from the page, so a test can stand in for it.
export interface WhatsNewEnv {
  every(step: () => void, ms: number): () => void;
  present(data: WhatsNewData, entries: WhatsNewEntry[], onClosed: () => void): Card;
}

const CSS = `
.wn-scrim{position:fixed;inset:0;z-index:1000000;display:flex;align-items:center;justify-content:center;padding:12px;background:var(--scrim,rgba(8,10,12,.72))}
.wn-card{display:flex;flex-direction:column;gap:12px;width:min(420px,100%);max-height:100%;padding:16px;border:1px solid var(--border,#2e333a);border-radius:10px;background:var(--surface-raised,#1f2226);color:var(--text,#ecedef);font:400 14px/1.4 var(--font,system-ui,sans-serif);text-transform:none;letter-spacing:normal;text-align:left}
.wn-title{margin:0;color:inherit;font:600 20px/1.25 var(--font,system-ui,sans-serif);text-transform:none;letter-spacing:normal}
.wn-body{min-height:0;overflow-y:auto;overscroll-behavior:contain}
.wn-version{margin:12px 0 4px;font-size:12px;font-weight:500;color:var(--text-2,#a7aeb6)}
.wn-version:first-child{margin-top:0}
.wn-list{margin:0;padding-left:18px}
.wn-list li{margin:0 0 6px}
.wn-btn{align-self:flex-end;flex:none;min-height:40px;padding:0 20px;border:1px solid var(--accent,#58b4d8);border-radius:6px;background:var(--accent,#58b4d8);color:var(--accent-on,#070e12);font:600 14px/1 var(--font,system-ui,sans-serif);text-transform:none;letter-spacing:normal;cursor:pointer}
.wn-btn:hover{filter:brightness(1.1)}
.wn-btn:focus-visible{outline:2px solid var(--text,#ecedef);outline-offset:2px}
`;

function card(data: WhatsNewData, entries: WhatsNewEntry[], close: () => void): { scrim: HTMLElement; button: HTMLButtonElement } {
  const body = h('div', { class: 'wn-body' });
  for (const e of entries) {
    if (entries.length > 1) body.append(h('p', { class: 'wn-version', text: e.version }));
    body.append(h('ul', { class: 'wn-list' }, ...e.changes.map((c) => h('li', { text: c }))));
  }
  const button = h('button', { class: 'wn-btn', text: 'Got it', on: { click: close } });
  const title = h('h2', { class: 'wn-title', text: `What's new in ${data.version}`, attrs: { id: 'wn-title' } });
  const box = h('div', { class: 'wn-card', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'wn-title' } }, title, body, button);
  const scrim = h('div', { class: 'wn-scrim', on: { click: (e) => { if (e.target === scrim) close(); } } }, box);
  // The game listens on the window, so a tap or key meant for the note must not reach it.
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel', 'contextmenu'] as const) scrim.addEventListener(type, (e) => e.stopPropagation());
  return { scrim, button };
}

export function showCard(data: WhatsNewData, entries: WhatsNewEntry[], onClosed: () => void = () => undefined): Card {
  const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const style = h('style', { text: CSS });
  // Inert keeps Tab and a stray Enter away from the game's own buttons; only what this changed is put back.
  const inerted: HTMLElement[] = [];
  let open = true;
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    e.stopPropagation();
  };
  const onKeyUp = (e: KeyboardEvent): void => e.stopPropagation();
  const close = (): void => {
    if (!open) return;
    open = false;
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKeyUp, true);
    scrim.remove();
    style.remove();
    for (const el of inerted) el.inert = false;
    before?.focus?.();
    onClosed();
  };
  const { scrim, button } = card(data, entries, close);
  for (const el of Array.from(document.body.children)) {
    if (el instanceof HTMLElement && !el.inert) {
      el.inert = true;
      inerted.push(el);
    }
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);
  document.head.append(style);
  document.body.append(scrim);
  button.focus();
  return { close };
}

const realEnv: WhatsNewEnv = {
  every: (step, ms) => {
    const timer = setInterval(step, ms);
    return () => clearInterval(timer);
  },
  present: showCard,
};

// Waits for the store, reads the last version this player was told about, and shows the note once at the start screen.
// The timer stops on every way out: nothing to show, the card closed, play began, or the store never answered.
export function startWhatsNew(host: WhatsNewHost, data: WhatsNewData | null = typeof __WHATS_NEW__ === 'undefined' ? null : __WHATS_NEW__, env: WhatsNewEnv = realEnv): void {
  if (!data) return;
  let waited = 0;
  let elapsed = 0;
  let busy = false;
  let sawMenu = false;
  let pending = false;
  let card: Card | null = null;
  let cancel: (() => void) | null = null;
  const stop = (): void => {
    cancel?.();
    cancel = null;
    busy = true;
  };

  const mark = (store: SeenStore): void => { store.update(SEEN_KEY, (old) => nextMarker(old, data.version)).catch(() => undefined); };

  async function offer(store: SeenStore): Promise<void> {
    // The value is read again right before showing, in case another window has already told this player.
    const fresh = await store.get(SEEN_KEY).then((a) => a.value ?? null, () => undefined);
    const d = decide(fresh, data);
    if (d.act !== 'show') return stop();
    if (!host.atMenu()) return;
    mark(store);
    card = env.present(data!, d.entries, stop);
  }

  async function step(): Promise<void> {
    if (busy) return;
    elapsed += POLL_MS;
    if (!card && elapsed >= GIVE_UP_MS) return stop();
    if (card) {
      if (!host.atMenu()) {
        card.close();
        stop();
      }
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
      const menu = host.atMenu();
      sawMenu ||= menu;
      if (!menu) {
        if (sawMenu) stop();
        return;
      }
      if (store) await offer(store);
    } finally {
      if (cancel) busy = false;
    }
  }

  cancel = env.every(() => void step(), POLL_MS);
}
