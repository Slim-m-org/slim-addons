import { h } from './dom.ts';

export interface WhatsNewEntry { version: string; changes: string[] }
export interface WhatsNewData { version: string; entries: WhatsNewEntry[] }

// What the build put in the page; absent when a page is run from source.
declare const __WHATS_NEW__: WhatsNewData | null;

export const SEEN_KEY = 'whats_new_seen';
const POLL_MS = 400;
const STORE_WAIT_MS = 60000;

export type Decision = { act: 'show'; entries: WhatsNewEntry[] } | { act: 'record' } | { act: 'none' };

// `stored` is undefined when the store could not answer, null when this player has never stored a version.
export function decide(stored: unknown, data: WhatsNewData | null): Decision {
  if (stored === undefined || !data || stored === data.version) return { act: 'none' };
  if (typeof stored !== 'string') return { act: 'record' };
  const current = data.entries[0];
  if (current?.version !== data.version) return { act: 'record' };
  const at = data.entries.findIndex((e) => e.version === stored);
  return { act: 'show', entries: at < 0 ? [current] : data.entries.slice(0, at) };
}

export interface SeenStore {
  get(key: string): Promise<{ value: unknown }>;
  set(key: string, value: unknown): Promise<unknown>;
}

export interface WhatsNewHost {
  // The player's own store, or null while there is none.
  store(): SeenStore | null;
  // True on the start, lobby or menu screen, where nothing is being played.
  atMenu(): boolean;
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

export function showCard(data: WhatsNewData, entries: WhatsNewEntry[]): void {
  const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const style = h('style', { text: CSS });
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    e.stopPropagation();
  };
  const close = (): void => {
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKeyUp, true);
    scrim.remove();
    style.remove();
    before?.focus?.();
  };
  const onKeyUp = (e: KeyboardEvent): void => e.stopPropagation();
  const { scrim, button } = card(data, entries, close);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);
  document.head.append(style);
  document.body.append(scrim);
  button.focus();
}

// Waits for the store, reads the last version this player was told about, and shows the note once at a menu.
export function startWhatsNew(host: WhatsNewHost, data: WhatsNewData | null = typeof __WHATS_NEW__ === 'undefined' ? null : __WHATS_NEW__): void {
  if (!data) return;
  let waited = 0;
  let reading = false;
  let pending: WhatsNewEntry[] | null = null;
  let held: SeenStore | null = null;
  const timer = setInterval(() => void step(), POLL_MS);
  const stop = (): void => clearInterval(timer);

  const mark = (store: SeenStore): void => { store.set(SEEN_KEY, data.version).catch(() => undefined); };

  async function step(): Promise<void> {
    if (pending && held) {
      if (!host.atMenu()) return;
      stop();
      showCard(data!, pending);
      mark(held);
      return;
    }
    if (reading) return;
    const store = host.store();
    if (!store) {
      waited += POLL_MS;
      if (waited >= STORE_WAIT_MS) stop();
      return;
    }
    reading = true;
    const answer = await store.get(SEEN_KEY).then((a) => a.value ?? null, () => undefined);
    const d = decide(answer, data);
    if (d.act === 'show') {
      pending = d.entries;
      held = store;
    } else {
      stop();
      if (d.act === 'record') mark(store);
    }
    reading = false;
  }
}
