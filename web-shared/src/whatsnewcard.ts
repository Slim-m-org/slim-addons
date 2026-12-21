import { h } from './dom.ts';
import type { WhatsNewData, WhatsNewEntry } from './whatsnew.ts';

export interface CardHooks {
  // The player closed it: Got it, Escape, a tap outside or a controller button.
  onDismiss(): void;
  // However it closed.
  onClosed(): void;
}

export interface Card { close(): void }

const A_BUTTON = 0;
const START_BUTTON = 9;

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

function build(data: WhatsNewData, entries: WhatsNewEntry[], close: () => void): { scrim: HTMLElement; button: HTMLButtonElement } {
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

// A page that is not allowed to see controllers gets an error for asking.
function padDown(): boolean {
  try {
    return (navigator.getGamepads?.() ?? []).some((g) => g?.buttons[A_BUTTON]?.pressed || g?.buttons[START_BUTTON]?.pressed);
  } catch {
    return false;
  }
}

export interface PadEnv {
  // False where the page has no controller API at all.
  available(): boolean;
  down(): boolean;
  frame(next: () => void): void;
}

const realPads: PadEnv = {
  available: () => typeof navigator.getGamepads === 'function',
  down: padDown,
  frame: (next) => { requestAnimationFrame(next); },
};

// True while the note is up and until the controller button that closed it is let go, so games polling a pad ignore that press.
let held = 0;
export function isWhatsNewOpen(): boolean {
  return held > 0;
}

// A press dismisses only after the buttons were up once, so one already held when the card opens does nothing.
export function watchPad(env: PadEnv, dismiss: () => void): { closed(): void } {
  held++;
  let open = true;
  let armed = !env.down();
  const live = env.available();
  const tick = (): void => {
    const down = env.down();
    if (open && down && armed) dismiss();
    if (!down) armed = true;
    if (open || down) env.frame(tick);
    else held--;
  };
  if (live) env.frame(tick);
  return { closed: () => { open = false; if (!live) held--; } };
}

// Sets `inert` only where this card did, on what is there now and on what the game adds while it is open.
function trap(scrim: HTMLElement): () => void {
  const mine = new Set<Element>();
  const take = (el: Element): void => {
    if (el === scrim || el.hasAttribute('inert')) return;
    el.setAttribute('inert', '');
    mine.add(el);
  };
  for (const el of Array.from(document.body.children)) take(el);
  const watch = new MutationObserver((records) => {
    for (const r of records) for (const n of Array.from(r.addedNodes)) if (n instanceof Element) take(n);
  });
  watch.observe(document.body, { childList: true });
  return () => {
    watch.disconnect();
    for (const el of mine) el.removeAttribute('inert');
  };
}

export function showCard(data: WhatsNewData, entries: WhatsNewEntry[], hooks: CardHooks, pads: PadEnv = realPads): Card {
  const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const style = h('style', { text: CSS });
  let open = true;
  const dismiss = (): void => {
    if (!open) return;
    hooks.onDismiss();
    close();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') { e.preventDefault(); dismiss(); }
    e.stopPropagation();
  };
  const onKeyUp = (e: KeyboardEvent): void => e.stopPropagation();
  const close = (): void => {
    if (!open) return;
    open = false;
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKeyUp, true);
    watch.closed();
    release();
    scrim.remove();
    style.remove();
    before?.focus?.();
    hooks.onClosed();
  };
  const watch = watchPad(pads, dismiss);
  const { scrim, button } = build(data, entries, dismiss);
  const release = trap(scrim);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);
  document.head.append(style);
  document.body.append(scrim);
  button.focus();
  return { close };
}
