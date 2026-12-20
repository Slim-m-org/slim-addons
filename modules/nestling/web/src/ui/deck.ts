import { BIRDS } from '../data/index.ts';
import { HAB_NAME, HABS, type Hab } from '../rules/types.ts';
import type { PubView } from '../view.ts';
import { costChips, effectText, fullCard, handCard } from './cards.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import { sheet, type CardSheet, type Sheet } from './sheets.ts';
import { withFoodIcons } from './art.ts';

// Birds whose name, kind or rules mention every word typed, in the chosen habitat; an empty search lists them all.
export function findBirds(query: string, hab: Hab | ''): number[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const out: number[] = [];
  BIRDS.forEach((b, i) => {
    if (hab && !b.habs.includes(hab)) return;
    const hay = `${b.name} ${b.latin} ${b.fam} ${effectText(b)}`.toLowerCase();
    if (words.every((w) => hay.includes(w))) out.push(i);
  });
  return out;
}

// The deck as the table may know it: how many are left, what is face up, what was thrown away, and every bird there is.
// The order of the deck and other people's hands are never part of it.
export class DeckSheet {
  private readonly s: Sheet = sheet('Deck', true);
  private view: PubView | null = null;
  private query = '';
  private hab: Hab | '' = '';
  private readonly list = h('div', { class: 'birdlist' });
  private readonly top = h('div', { class: 'decktop' });

  constructor(private readonly cards: CardSheet) {
    const find = h('input', { class: 'ui-input', attrs: { type: 'search', placeholder: 'Search birds', 'aria-label': 'Search birds' } });
    find.addEventListener('input', () => {
      this.query = find.value;
      this.fill();
    });
    const habs = h('div', { class: 'habfilter', attrs: { role: 'group', 'aria-label': 'Habitat' } });
    for (const x of ['', ...HABS] as const) {
      const b = h('button', { class: 'ui-btn ui-btn--sm', attrs: { 'aria-pressed': String(x === this.hab) }, text: x ? HAB_NAME[x] : 'All' });
      b.addEventListener('click', () => {
        this.hab = x;
        for (const o of habs.children) o.setAttribute('aria-pressed', String(o === b));
        this.fill();
      });
      habs.append(b);
    }
    new MutationObserver(() => this.focusMoved()).observe(this.s.modal, { attributes: true, attributeFilter: ['class'] });
    this.s.body.append(this.top, h('h3', { class: 'decklab', text: 'Every bird' }), find, habs, this.list);
  }

  private opener: Element | null = null;
  private was = false;

  // Focus goes into the sheet when it opens and back to where it came from when it closes.
  private focusMoved(): void {
    const on = this.isOpen;
    if (on === this.was) return;
    this.was = on;
    if (on) {
      this.opener = document.activeElement;
      const box = this.s.modal.querySelector<HTMLElement>('.ui-sheet');
      box?.setAttribute('tabindex', '-1');
      box?.focus();
      return;
    }
    const back = this.opener?.isConnected ? this.opener : document.querySelector('.deckbtn');
    (back as HTMLElement | null)?.focus();
    this.opener = null;
  }

  get el(): HTMLElement {
    return this.s.modal;
  }

  get isOpen(): boolean {
    return this.s.modal.classList.contains('on');
  }

  close(): void {
    this.s.close();
  }

  open(v: PubView | null): void {
    this.refresh(v);
    this.s.open();
  }

  refresh(v: PubView | null): void {
    this.view = v;
    this.head();
    this.fill();
  }

  private head(): void {
    const v = this.view;
    if (!v) {
      this.top.replaceChildren(h('p', { class: 'ui-dim', text: 'No game is on yet.' }));
      return;
    }
    const gone = v.discard;
    const compact = matchMedia('(max-width:719px)').matches;
    const faceUp = h('div', { class: `faceup${compact ? ' compact' : ''}` }, ...v.display.map((c) => {
      if (!compact) return fullCard(c, BIRDS[c].habs[0]);
      const el = handCard(c);
      el.addEventListener('click', () => this.cards.show(c, BIRDS[c].habs[0]));
      return el;
    }));
    this.top.replaceChildren(
      h('p', { class: 'deckcount' }, h('b', { text: `${v.deckN} ${v.deckN === 1 ? 'card' : 'cards'} left in the deck.` }),
        gone ? ` ${gone.length} ${gone.length === 1 ? 'card is' : 'cards are'} in the discard pile; it is shuffled back in when the deck runs out.` : ''),
      h('h3', { class: 'decklab', text: 'Face up' }),
      v.display.length ? faceUp : h('p', { class: 'ui-dim', text: 'Nothing is face up.' }),
      ...(gone ? [h('h3', { class: 'decklab', text: 'Discarded' }),
        gone.length ? h('p', { class: 'gone' }, ...gone.map((c) => this.chip(c))) : h('p', { class: 'ui-dim', text: 'Nothing has been discarded.' })] : []));
  }

  private chip(c: number): HTMLElement {
    return h('button', { class: 'ui-pill ui-pill--muted gonebird', text: BIRDS[c].name, on: { click: () => this.cards.show(c, BIRDS[c].habs[0]) } });
  }

  private fill(): void {
    const found = findBirds(this.query, this.hab);
    if (found.length === 0) {
      this.list.replaceChildren(h('p', { class: 'ui-dim', text: 'No bird matches.' }));
      return;
    }
    this.list.replaceChildren(...found.map((i) => {
      const b = BIRDS[i];
      return h('button', { class: 'birdrow', attrs: { 'data-bird-row': b.id }, on: { click: () => this.cards.show(i, b.habs[0]) } },
        h('span', { class: 'brn' }, h('b', { text: b.name }), h('span', { class: 'brp', text: `${b.pts}` })),
        h('span', { class: 'brh' }, ...b.habs.map((x) => h('span', { class: `ui-pill hbp ${x}`, text: HAB_NAME[x] })), costChips(b.cost)),
        h('span', { class: 'brx ui-dim' }, ...withFoodIcons(effectText(b))));
    }));
  }
}
