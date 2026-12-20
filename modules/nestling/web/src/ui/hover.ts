import { h } from '../../../../../web-shared/src/dom.ts';
import { clamp } from '../../../../../web-shared/src/util.ts';
import type { Hab } from '../rules/types.ts';
import { fullCard } from './cards.ts';
import type { CardSheet } from './sheets.ts';

const HOVER_MS = 380;
const PRESS_MS = 450;
const EDGE = 8;
const GAP = 6;

interface Def { idx: number; hab: Hab }

const defs = new WeakMap<Element, Def>();
let pointer: { x: number; y: number } | null = null;
let over: HTMLElement | null = null;
let card: HTMLElement | null = null;
let shownFor: Def | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let pending = false;
let quiet = -1;
let overRect: DOMRect | null = null;
let settleTimer: ReturnType<typeof setTimeout> | undefined;
let wired = false;

export function hidePreview(): void {
  clearTimeout(timer);
  pending = false;
  card?.remove();
  card = null;
  shownFor = null;
}

const cardAt = (n: EventTarget | Element | null): HTMLElement | null => {
  const el = n instanceof Element ? n.closest<HTMLElement>('[data-bird]') : null;
  return el && defs.has(el) ? el : null;
};

// The first side of the card with room for the preview, so it never sits on the card it shows.
function spot(r: DOMRect, bw: number, bh: number): { x: number; y: number } {
  const wide = innerWidth - EDGE;
  const tall = innerHeight - EDGE;
  const across = clamp(r.left + r.width / 2 - bw / 2, EDGE, Math.max(EDGE, wide - bw));
  const along = clamp(r.top + r.height / 2 - bh / 2, EDGE, Math.max(EDGE, tall - bh));
  const sides = [
    { ok: r.bottom + GAP + bh <= tall, x: across, y: r.bottom + GAP },
    { ok: r.top - GAP - bh >= EDGE, x: across, y: r.top - GAP - bh },
    { ok: r.right + GAP + bw <= wide, x: r.right + GAP, y: along },
    { ok: r.left - GAP - bw >= EDGE, x: r.left - GAP - bw, y: along },
  ];
  const fit = sides.find((s) => s.ok);
  if (fit) return fit;
  const roomy = r.left > innerWidth - r.right ? sides[3] : sides[2];
  return { x: clamp(roomy.x, EDGE, Math.max(EDGE, wide - bw)), y: roomy.y };
}

function place(el: HTMLElement, box: HTMLElement): void {
  const p = spot(el.getBoundingClientRect(), box.offsetWidth, box.offsetHeight);
  box.style.left = `${p.x}px`;
  box.style.top = `${p.y}px`;
}

function show(el: HTMLElement): void {
  const def = defs.get(el);
  if (!def || !el.isConnected || over !== el) return;
  hidePreview();
  card = h('div', { class: 'hover-card' }, fullCard(def.idx, def.hab));
  shownFor = def;
  document.body.append(card);
  place(el, card);
}

// A bird that was just pressed stays quiet until the mouse moves on, so the card never rises over what the press opened.
function enter(el: HTMLElement | null): void {
  over = el;
  overRect = el ? el.getBoundingClientRect() : null;
  hidePreview();
  const idx = el ? defs.get(el)?.idx : undefined;
  if (idx !== quiet) quiet = -1;
  if (!el || idx === quiet) return;
  pending = true;
  timer = globalThis.setTimeout(() => show(el), HOVER_MS);
}

// After the table is drawn again the card under the mouse is a new element: keep its preview, or start one.
export function settlePreview(): void {
  if (!pointer) return;
  const el = cardAt(document.elementFromPoint(pointer.x, pointer.y));
  const def = el ? defs.get(el) : undefined;
  if (el && card && def && shownFor && def.idx === shownFor.idx && def.hab === shownFor.hab) {
    over = el;
    overRect = el.getBoundingClientRect();
    place(el, card);
  } else if (el !== over) enter(el);
}

function wire(): void {
  if (wired) return;
  wired = true;
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pointer = { x: e.clientX, y: e.clientY };
    const el = cardAt(e.target);
    if (el !== over || (el && !card && !pending)) enter(el);
  }, true);
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    hidePreview();
    const el = cardAt(e.target);
    quiet = el ? (defs.get(el)?.idx ?? -1) : -1;
  }, true);
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'mouse' && !e.relatedTarget) {
      pointer = null;
      enter(null);
    }
  }, true);
  document.addEventListener('scroll', (e) => {
    if (!over?.isConnected || !overRect) return;
    const t = e.target;
    if (t instanceof Node && t !== document && !t.contains(over)) return;
    const r = over.getBoundingClientRect();
    if (Math.abs(r.left - overRect.left) < 1 && Math.abs(r.top - overRect.top) < 1) return;
    hidePreview();
    over = null;
    clearTimeout(settleTimer);
    settleTimer = globalThis.setTimeout(settlePreview, 150);
  }, true);
  document.addEventListener('keydown', hidePreview, true);
  globalThis.addEventListener('blur', () => {
    pointer = null;
    enter(null);
  });
}

// A mouse shows the card after a pause over it; a long press opens it on touch, and the tap itself stays for the game.
export function previewable(el: HTMLElement, idx: number, hab: Hab, cards: CardSheet): void {
  wire();
  defs.set(el, { idx, hab });
  let press: ReturnType<typeof setTimeout> | undefined;
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    press = globalThis.setTimeout(() => {
      cards.show(idx, hab);
      el.dataset.pressed = '1';
    }, PRESS_MS);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointermove'] as const) {
    el.addEventListener(ev, (e) => {
      if ((e as PointerEvent).pointerType === 'mouse') return;
      if (ev === 'pointermove' && Math.abs((e as PointerEvent).movementX) + Math.abs((e as PointerEvent).movementY) < 3) return;
      clearTimeout(press);
    });
  }
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('click', (e) => {
    if (el.dataset.pressed) {
      delete el.dataset.pressed;
      e.stopImmediatePropagation();
    }
  }, true);
}
