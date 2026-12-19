import { HABS } from '../rules/types.ts';
import type { PubView } from '../view.ts';
import { foodIcon } from './art.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import { liveScore } from './info.ts';
import { ACTION_ICON } from './icons.ts';

const FOOD_NAME = ['seed', 'berry', 'grub', 'fish'];

// What you hold, always on screen: each food with its count, your hand and your score.
export function mineEl(v: PubView, me: number, handN: number, asked = ''): HTMLElement {
  const s = v.seats[me];
  const box = h('div', { class: 'mine' });
  if (!s) return box.appendChild(h('span', { class: 'ui-dim', text: 'You are watching this table.' })).parentElement as HTMLElement;
  const foods = h('span', { class: 'foods', attrs: { 'aria-label': 'Your food' } });
  s.food.forEach((n, i) => foods.append(h('span', { class: `fcount${n === 0 ? ' zero' : ''}`, title: `${n} ${FOOD_NAME[i]}` }, foodIcon(i, 20), h('b', { text: String(n) }))));
  const shown = asked && s.name !== asked ? h('span', { class: 'ui-dim', attrs: { 'data-as': '1' }, text: `You are ${s.name}` }) : null;
  box.append(...(shown ? [shown] : []), foods,
    h('span', { class: 'mstat', title: 'Cards in your hand' }, ACTION_ICON.card(), h('b', { text: String(handN) })),
    h('span', { class: 'mstat total', title: 'Your points so far' }, 'Score ', h('b', { text: String(liveScore(v, me)) })));
  return box;
}

// One chip per other player: who is up, how they are doing, and a little picture of their valley.
export function oppsEl(v: PubView, me: number, view: number, pick: (i: number) => void): HTMLElement {
  const strip = h('div', { class: 'opps' });
  v.seats.forEach((s, i) => {
    if (i === me) return;
    const mini = h('span', { class: 'mini' });
    HABS.forEach((hab, row) => {
      for (let k = 0; k < 4; k++) mini.append(h('i', { class: `${hab}${s.board[row][k] ? ' f' : ''}` }));
    });
    const turn = v.pend?.seat === i;
    strip.append(h('button', { class: `opp${turn ? ' active' : ''}${view === i ? ' viewing' : ''}`, attrs: { 'data-opp': String(i), 'aria-label': `${s.name}, look at their valley` }, on: { click: () => pick(i) } },
      h('span', { class: 'nm' }, h('span', { class: 'who', text: s.name }), s.bot ? h('span', { class: 'ui-pill ui-pill--muted', text: 'bot' }) : null, s.away ? h('span', { class: 'away', text: 'away' }) : null),
      h('span', { class: 'meta' }, h('b', { text: `${liveScore(v, i)} pts` }), h('span', { text: `${s.handN} cards` }), h('span', { text: `${s.food.reduce((a, b) => a + b, 0)} food` })),
      mini));
  });
  return strip;
}

// On a phone the strip of other players is scrolled to whoever is playing.
export function scrollToActive(strip: HTMLElement | null): void {
  const chip = strip?.querySelector<HTMLElement>('.opp.active');
  if (!strip || !chip || strip.scrollWidth <= strip.clientWidth) return;
  strip.scrollLeft = chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2;
}
