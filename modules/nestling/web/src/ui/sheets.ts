import { paintScene } from './art.ts';
import { fullCard } from './cards.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import type { Hab } from '../rules/types.ts';
import type { Settings } from '../prefs.ts';
import { leaveButton } from '../../../../../web-shared/src/leavebutton.ts';

export interface Sheet { modal: HTMLElement; body: HTMLElement; open(): void; close(): void; title(text: string): void }

export function sheet(title: string, wide = false, ...kids: Array<Node | string>): Sheet {
  const modal = h('div', { class: 'ui-overlay', attrs: { role: 'dialog', 'aria-label': title } });
  const body = h('div', { class: 'sheet-body' }, ...kids);
  const close = (): void => modal.classList.remove('on');
  const head = h('h2', { text: title });
  const box = h('div', { class: `ui-sheet${wide ? ' wide' : ''}` }, head, body,
    h('div', { style: { textAlign: 'right', marginTop: '14px' } }, h('button', { class: 'ui-btn ui-btn--primary', text: 'Done', on: { click: close } })));
  modal.append(box);
  modal.addEventListener('pointerdown', (e) => e.target === modal && close());
  return { modal, body, close, open: () => modal.classList.add('on'), title: (t) => { head.textContent = t; modal.setAttribute('aria-label', t); } };
}

export interface Motion { on(): boolean }

// The enlarged card: its bird moves gently, unless animations are off.
export class CardSheet {
  private readonly s = sheet('Bird');
  private raf = 0;
  constructor(private readonly motion: Motion) {
    const stop = (): void => cancelAnimationFrame(this.raf);
    new MutationObserver(() => !this.s.modal.classList.contains('on') && stop()).observe(this.s.modal, { attributes: true });
  }

  get el(): HTMLElement {
    return this.s.modal;
  }

  show(idx: number, hab: Hab): void {
    const card = fullCard(idx, hab);
    this.s.body.replaceChildren(card);
    this.s.modal.querySelector('h2')?.remove();
    this.s.open();
    cancelAnimationFrame(this.raf);
    const canvas = card.querySelector<HTMLCanvasElement>('canvas.art');
    if (!canvas || !this.motion.on()) return;
    const start = performance.now();
    const loop = (): void => {
      if (!this.s.modal.classList.contains('on')) return;
      paintScene(canvas, idx, hab, 280, 190, (performance.now() - start) / 1000);
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }
}

const HOVER_MS = 380;
const PRESS_MS = 450;

// Hover shows the card on a mouse, a long press opens it on touch; the tap itself stays for the game.
export function previewable(el: HTMLElement, idx: number, hab: Hab, cards: CardSheet): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hover: HTMLElement | null = null;
  const clear = (): void => {
    clearTimeout(timer);
    hover?.remove();
    hover = null;
  };
  const arm = (): void => {
    clearTimeout(timer);
    timer = globalThis.setTimeout(() => {
      for (const old of document.querySelectorAll('.hover-card')) old.remove();
      hover = h('div', { class: 'hover-card' }, fullCard(idx, hab));
      document.body.append(hover);
      const r = el.getBoundingClientRect();
      const box = hover.getBoundingClientRect();
      const left = Math.min(innerWidth - box.width - 8, Math.max(8, r.left + r.width / 2 - box.width / 2));
      const below = r.bottom + box.height + 8 < innerHeight;
      hover.style.left = `${left}px`;
      hover.style.top = `${Math.max(8, below ? r.bottom + 6 : r.top - box.height - 6)}px`;
    }, HOVER_MS);
  };
  el.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') arm();
  });
  el.addEventListener('pointerleave', clear);
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return clear();
    timer = globalThis.setTimeout(() => {
      cards.show(idx, hab);
      el.dataset.pressed = '1';
    }, PRESS_MS);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointermove'] as const) {
    el.addEventListener(ev, (e) => {
      const moved = ev === 'pointermove' ? (e as PointerEvent) : null;
      if (moved?.pointerType === 'mouse') {
        if (!hover) arm();
        return;
      }
      if (moved && Math.abs(moved.movementX) + Math.abs(moved.movementY) < 3) return;
      clearTimeout(timer);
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

export function settingsSheet(s: Settings, change: () => void, cue: () => void): Sheet {
  const slider = (label: string, key: 'sfx' | 'music'): HTMLElement => {
    const input = h('input', { attrs: { type: 'range', min: '0', max: '1', step: '0.05', 'aria-label': label } });
    input.value = String(s[key]);
    input.addEventListener('input', () => {
      s[key] = Number(input.value);
      change();
    });
    input.addEventListener('change', cue);
    return h('div', { class: 'ui-slider' }, h('span', { text: label }), input);
  };
  const toggle = (id: 'motion' | 'hints', label: string): HTMLElement => {
    const box = h('input', { attrs: { type: 'checkbox', id: `opt-${id}` } });
    box.checked = s[id];
    box.addEventListener('change', () => {
      s[id] = box.checked;
      change();
    });
    return h('label', { class: 'ui-toggle', attrs: { for: `opt-${id}` } }, box, h('span', { text: label }));
  };
  const sh = sheet('Settings', false, slider('Effects', 'sfx'), slider('Music', 'music'), toggle('motion', 'Animations'), toggle('hints', 'Show which moves are possible'),
    h('p', { class: 'ui-muted', text: 'Settings are saved on this server.' }));
  const foot = sh.modal.querySelector<HTMLElement>('.ui-sheet > div:last-child');
  if (foot) {
    foot.style.display = 'flex';
    foot.style.justifyContent = 'space-between';
    foot.prepend(leaveButton());
  }
  return sh;
}
