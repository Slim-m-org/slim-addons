import { PRIVATE } from '../data/season.ts';
import { validPay } from '../rules/bonus.ts';
import { tierText } from '../rules/score.ts';
import { FOOD_NAME, FOODS, type Cost } from '../rules/types.ts';
import type { PendView, PrivView } from '../view.ts';
import { foodIcon } from './art.ts';
import { BIRDS } from '../data/index.ts';
import { artOf, costChips } from './cards.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import { stockOf } from './types.ts';

export const btn = (text: string, on: () => void, primary = false, extra = ''): HTMLButtonElement =>
  h('button', { class: `ui-btn${primary ? ' ui-btn--primary' : ''}${extra ? ` ${extra}` : ''}`, text, on: { click: on } });

export function keepEl(priv: PrivView, rounds: number, keep: (i: number) => void): HTMLElement {
  const box = h('div', { class: 'prompt' }, h('b', { text: 'Choose your private goal. Only you can see it until the end.' }));
  const row = h('div', { class: 'btns' });
  priv.opts.forEach((id, i) => {
    const g = PRIVATE.find((p) => p.id === id);
    const b = h('button', { class: 'ui-choice', attrs: { 'data-keep': String(i) }, on: { click: () => keep(i) } },
      h('b', { text: g?.name ?? id }), h('small', { text: g?.text ?? '' }),
      h('small', { text: g ? tierText(g, rounds) : '' }));
    row.append(b);
  });
  box.append(row);
  return box;
}

// The payment for a welcomed bird, in one row: the bird, what it costs, and a stepper for each food that can pay.
export function payEl(cost: Cost, pay: number[], food: number[], bird: number, set: (p: number[]) => void, confirm: () => void, cancel: () => void): HTMLElement {
  const ok = validPay(cost, pay, stockOf(food));
  const steps = h('div', { class: 'pay' });
  FOODS.forEach((f, i) => {
    const matters = (cost[f] ?? 0) > 0 || ((cost.a ?? 0) > 0 && food[i] > 0) || pay[i] > 0;
    if (!matters) return;
    const set1 = (d: number): void => set(pay.map((n, k) => (k === i ? Math.max(0, Math.min(food[i], n + d)) : n)));
    steps.append(h('span', { class: 'stepper', attrs: { 'data-food': f } },
      h('button', { text: '-', attrs: { 'aria-label': `less ${f}` }, on: { click: () => set1(-1) } }), foodIcon(i, 20), h('b', { text: String(pay[i]) }),
      h('button', { text: '+', attrs: { 'aria-label': `more ${f}` }, on: { click: () => set1(1) } })));
  });
  const confirmBtn = btn('Welcome it', confirm, true, 'ui-btn--sm');
  confirmBtn.disabled = !ok;
  confirmBtn.dataset.go = 'welcome';
  const d = BIRDS[bird];
  const who = h('span', { class: 'payfor' }, artOf(bird, d.habs[0], 56, 36), h('span', { class: 'meta' }, h('b', { text: d.name }), costChips(cost, true)));
  return h('div', { class: 'prompt paying' }, who, steps, h('span', { class: 'ui-dim payhint', text: ok ? '' : 'Match the price.' }),
    h('div', { class: 'btns' }, confirmBtn, btn('Cancel', cancel, false, 'ui-btn--sm')));
}

export function foodChoiceEl(p: PendView, pick: (i: number) => void): HTMLElement {
  const row = h('div', { class: 'btns' });
  for (const i of p.opts) row.append(h('button', { class: 'ui-btn', attrs: { 'data-food': String(i) }, on: { click: () => pick(i) } }, foodIcon(i, 20), FOOD_NAME[FOODS[i]]));
  return h('div', { class: 'prompt' }, h('b', { text: p.pay ? 'Which food do you pay?' : 'Which food do you take?' }), h('span', { class: 'ui-muted', text: p.text }), row);
}

export function yesNoEl(p: PendView, answer: (yes: boolean) => void): HTMLElement {
  return h('div', { class: 'prompt' }, h('b', { text: 'Do you want to?' }), h('span', { class: 'ui-muted', text: p.text }),
    h('div', { class: 'btns' }, btn('Yes', () => answer(true), true), btn('No thanks', () => answer(false))));
}

export function hintEl(text: string, skip?: { label: string; on: () => void }): HTMLElement {
  return h('div', { class: 'prompt' }, h('b', { text }), skip ? h('div', { class: 'btns' }, btn(skip.label, skip.on)) : null);
}
