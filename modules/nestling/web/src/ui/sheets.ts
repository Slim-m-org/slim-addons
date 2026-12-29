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

export function settingsSheet(s: Settings, change: () => void, cue: () => void): Sheet & { refresh(): void } {
  // The saved copy arrives after the sheet is built.
  const shows: Array<() => void> = [];
  const slider = (label: string, key: 'sfx' | 'music'): HTMLElement => {
    const input = h('input', { attrs: { type: 'range', min: '0', max: '1', step: '0.05', 'aria-label': label } });
    const show = (): void => { input.value = String(s[key]); };
    show();
    shows.push(show);
    input.addEventListener('input', () => {
      s[key] = Number(input.value);
      change();
    });
    input.addEventListener('change', cue);
    return h('div', { class: 'ui-slider' }, h('span', { text: label }), input);
  };
  const toggle = (id: 'motion' | 'hints', label: string): HTMLElement => {
    const box = h('input', { attrs: { type: 'checkbox', id: `opt-${id}` } });
    const show = (): void => { box.checked = s[id]; };
    show();
    shows.push(show);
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
  return Object.assign(sh, { refresh: () => shows.forEach((show) => show()) });
}
