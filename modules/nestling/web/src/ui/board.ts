import { BIRDS } from '../data/index.ts';
import { ACTION_HAB, defaultPay, habBonus, welcomeCost } from '../rules/bonus.ts';
import { FOODS, HAB_NAME, HABS, SLOTS, type BirdOn } from '../rules/types.ts';
import type { PubView, SeatView } from '../view.ts';
import { foodIcon, rowScene } from './art.ts';
import { handCard, tile } from './cards.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import { ACTION_ICON } from './icons.ts';
import { previewable } from './sheets.ts';
import { boardOf, stockOf, type Env, type Mode } from './types.ts';

export interface Pick { row: number; slot: number }

export interface BoardOpts {
  seat: number;
  mine: boolean;
  mode: Mode;
  legalRows: number[];
  pickable: Set<string>;
  chosen: Map<string, number>;
  onRow(row: number): void;
  onBird(row: number, slot: number): void;
}

const ACTION_NAME = { forage: 'Forage', nest: 'Nest', study: 'Study', welcome: 'Welcome' } as const;
const ACTIONS = ['forage', 'nest', 'study', 'welcome'] as const;

function nextHint(v: PubView, b: BirdOn[][], row: number, slot: number): HTMLElement {
  const hab = HABS[row];
  const action = ACTIONS.find((k) => ACTION_HAB[k] === hab) ?? 'forage';
  const now = habBonus(action, b, v.mods);
  const more = b.map((r) => r.slice());
  more[row].push({ c: 0, eggs: 0 });
  const gain = habBonus(action, more, v.mods) - now;
  const verb = action === 'welcome' ? 'cheaper welcome' : ACTION_NAME[action];
  const box = h('span', { class: `slot next${gain > 0 ? ' gain' : ''}` });
  box.append(ACTION_ICON.plus());
  box.append(h('b', { text: gain > 0 ? `+${gain} ${verb}` : 'Next bird' }));
  if (slot >= 2) box.append(h('small', { text: 'costs 1 more food' }));
  return box;
}

export function boardEl(env: Env, v: PubView, s: SeatView, o: BoardOpts): HTMLElement {
  const wrap = h('div', { class: 'board' });
  const b = boardOf(s);
  HABS.forEach((hab, row) => {
    const action = ACTIONS.find((k) => ACTION_HAB[k] === hab) ?? 'forage';
    const n = habBonus(action, b, v.mods);
    const lab = h('span', { class: 'lab', title: `${HAB_NAME[hab]}: ${ACTION_NAME[action]} ${n > 0 ? `+${n}` : 'bonus at 3 birds'}` },
      ACTION_ICON[action](), h('span', { class: 'hn', text: HAB_NAME[hab] }), h('span', { class: `bn${n > 0 ? ' on' : ''}`, text: n > 0 ? `+${n}` : '0' }));
    const r = h('div', { class: `brow ${hab}${o.legalRows.includes(row) ? ' legal' : ''}`, attrs: { 'data-row': String(row), 'data-seat': String(o.seat) } },
      h('span', { class: 'scene', style: { backgroundImage: rowScene(hab) } }), lab);
    for (let slot = 0; slot < SLOTS; slot++) {
      const bird = s.board[row][slot];
      if (!bird) {
        r.append(slot === s.board[row].length ? nextHint(v, b, row, slot) : h('span', { class: 'slot' }));
        continue;
      }
      const t = tile(bird[0], { eggs: bird[1], row });
      t.dataset.seat = String(o.seat);
      t.dataset.row = String(row);
      t.dataset.slot = String(slot);
      const key = `${row}.${slot}`;
      if (o.pickable.has(key)) t.classList.add('pick');
      const queued = o.chosen.get(key) ?? 0;
      if (queued) {
        t.classList.add('chosen');
        t.append(h('span', { class: 'float queued', text: `+${queued}` }));
      }
      previewable(t, bird[0], HABS[row], env.cards);
      t.addEventListener('click', () => o.onBird(row, slot));
      r.append(t);
    }
    r.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      if (o.legalRows.includes(row) && (e.target === r || el.closest('.slot') || el.closest('.lab'))) o.onRow(row);
    });
    wrap.append(r);
  });
  return wrap;
}

export function pantryEl(v: PubView, tokens: Set<number>, chosen: number[], onTap: (i: number) => void): HTMLElement {
  const box = h('div', { class: 'tokens', attrs: { 'aria-label': 'Pantry' } });
  v.pantry.forEach((f, i) => {
    const t = h('button', { class: `tok${tokens.has(i) ? ' pick' : ''}${chosen.includes(i) ? ' chosen' : ''}`, attrs: { 'data-tok': String(i), 'aria-label': FOODS[f] } }, foodIcon(f, 26));
    t.addEventListener('click', () => onTap(i));
    box.append(t);
  });
  return box;
}

export function displayEl(env: Env, v: PubView, chosen: number[], active: boolean, onTap: (i: number) => void, onDeck: () => void): HTMLElement {
  const row = h('div', { class: 'display' });
  v.display.forEach((c, i) => {
    const el = handCard(c);
    el.dataset.disp = String(i);
    if (active) el.classList.add(chosen.includes(i) ? 'sel' : 'ok');
    previewable(el, c, BIRDS[c].habs[0], env.cards);
    el.addEventListener('click', () => onTap(i));
    row.append(el);
  });
  const deck = h('button', { class: `hcard${active ? ' ok' : ''}`, attrs: { 'data-deck': '1' }, on: { click: onDeck } },
    h('span', { class: 'nm', text: 'Top of the deck' }), h('span', { class: 'ui-dim', text: `${v.deckN} cards left` }),
    chosen.filter((x) => x < 0).length ? h('span', { class: 'ui-pill', text: `x${chosen.filter((x) => x < 0).length}` }) : null);
  row.append(deck);
  return row;
}

export function legalHabs(v: PubView, s: SeatView, card: number): number[] {
  const def = BIRDS[card];
  const b = boardOf(s);
  const out: number[] = [];
  for (const hab of def.habs) {
    const row = HABS.indexOf(hab);
    if (s.board[row].length >= SLOTS) continue;
    const cost = welcomeCost(def, b, v.mods, v.disc[v.seats.indexOf(s)] ?? 0, hab);
    if (defaultPay(cost, stockOf(s.food))) out.push(row);
  }
  return out;
}

