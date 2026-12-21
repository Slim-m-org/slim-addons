import { ITEMS, owned, refusal, type Item, type Kit5 } from './shop.ts';
import { DEFEND } from './rules.ts';
import { money } from './view.ts';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const GROUPS: Array<[string, (i: Item) => boolean]> = [
  ['Sidearms', (i) => i.kind === 'sec'],
  ['Guns', (i) => i.kind === 'prim'],
  ['Gear', (i) => i.kind !== 'sec' && i.kind !== 'prim'],
];

// The buy menu: every item with its key and price, what is owned, and what cannot be bought and why.
export class BuyMenu {
  readonly root = el('div', 'bz-buy panel');
  private readonly cash = el('b');
  private readonly left = el('span');
  private readonly buttons: HTMLButtonElement[] = [];
  readonly close = el('button', 'ui-btn ui-btn--sm', 'Close');

  constructor(onBuy: (item: number) => void) {
    const head = el('header');
    head.append(el('h2', '', 'Buy'), this.cash, this.left);
    const grid = el('div', 'bz-grid');
    for (const [title, fits] of GROUPS) {
      grid.append(el('h3', '', title));
      ITEMS.forEach((item, i) => {
        if (!fits(item)) return;
        const b = el('button', 'bz-item');
        b.type = 'button';
        b.dataset.item = String(i);
        const name = el('span', 'name');
        name.append(el('kbd', '', item.key), item.name);
        b.append(name, el('span', 'price', money(item.price)));
        b.addEventListener('click', () => onBuy(i));
        grid.append(b);
        this.buttons[i] = b;
      });
    }
    this.close.type = 'button';
    const foot = el('footer');
    foot.append(this.close);
    this.root.append(head, grid, foot);
    this.root.hidden = true;
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  show(on: boolean): void {
    this.root.hidden = !on;
  }

  update(kit: Kit5, side: number, secsLeft: number): void {
    const cash = money(kit.money);
    if (this.cash.textContent !== cash) this.cash.textContent = cash;
    const left = `Closes in ${secsLeft}s`;
    if (this.left.textContent !== left) this.left.textContent = left;
    ITEMS.forEach((item, i) => {
      const b = this.buttons[i];
      if (!b) return;
      b.hidden = item.side === DEFEND && side !== DEFEND;
      const why = refusal(kit, item, side);
      const own = owned(kit, item);
      b.disabled = why !== '';
      b.classList.toggle('own', own);
      const price = b.querySelector('.price') as HTMLElement;
      const text = own ? 'Owned' : why || money(item.price);
      if (price.textContent !== text) price.textContent = text;
    });
  }

  // The item for a key pressed while the menu is open, or -1.
  static itemForKey(key: string): number {
    return ITEMS.findIndex((i) => i.key === key);
  }
}
