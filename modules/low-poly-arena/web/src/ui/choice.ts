const PENDING_MS = 1500;

export interface ChoiceItem { value: number; title: string; line?: string; color?: string }

function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

// One pick out of a few, as buttons: arrow keys move through them and Tab leaves the group, like a set of radio buttons.
export class Choice {
  readonly root = make('div', 'choice');
  private readonly buttons = new Map<number, HTMLButtonElement>();
  private value = -1;
  private enabled = true;
  // A pick the host has not confirmed yet is shown as made, so a second key press goes on from it.
  private pending: { value: number; until: number } | null = null;

  constructor(label: string, private readonly onPick: (value: number) => void, cls = '') {
    this.root.setAttribute('role', 'radiogroup');
    this.root.setAttribute('aria-label', label);
    if (cls) this.root.classList.add(cls);
    this.root.addEventListener('keydown', (e) => this.key(e));
  }

  // Replaces the options; one that is already there keeps its button.
  setItems(items: ChoiceItem[]): void {
    const key = items.map((i) => `${i.value}:${i.title}:${i.line ?? ''}:${i.color ?? ''}`).join('|');
    if (this.root.dataset.key === key) return;
    this.root.dataset.key = key;
    this.buttons.clear();
    this.root.textContent = '';
    for (const item of items) {
      const b = make('button', 'opt ui-choice');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      if (item.color) {
        const sw = make('i', 'swatch');
        sw.style.background = item.color;
        b.append(sw);
      }
      b.append(make('b', '', item.title));
      if (item.line) b.append(make('span', '', item.line));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.enabled) this.choose(item.value);
      });
      this.buttons.set(item.value, b);
      this.root.append(b);
    }
    this.mark();
  }

  private choose(value: number): void {
    this.pending = { value, until: performance.now() + PENDING_MS };
    this.value = value;
    this.mark();
    this.onPick(value);
  }

  // `sure` is for a value this page decides itself, with no host to wait for.
  setValue(told: number, enabled: boolean, sure = false): void {
    if (sure) this.pending = null;
    if (this.pending && told === this.pending.value) this.pending = null;
    const value = this.pending && performance.now() < this.pending.until ? this.pending.value : told;
    if (value === this.value && enabled === this.enabled) return;
    this.value = value;
    this.enabled = enabled;
    this.mark();
  }

  private mark(): void {
    const some = this.buttons.has(this.value);
    let first = true;
    for (const [v, b] of this.buttons) {
      const on = v === this.value;
      b.setAttribute('aria-checked', String(on));
      b.classList.toggle('on', on);
      b.disabled = !this.enabled;
      b.tabIndex = on || (!some && first) ? 0 : -1;
      first = false;
    }
  }

  private key(e: KeyboardEvent): void {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (step === 0 || !this.enabled) return;
    const order = [...this.buttons.keys()];
    const at = order.indexOf(this.value);
    const next = order[(Math.max(0, at) + step + order.length) % order.length];
    if (next === undefined) return;
    e.preventDefault();
    this.choose(next);
    this.buttons.get(next)?.focus();
  }
}
