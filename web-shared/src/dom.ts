type Child = Node | string | null | undefined | false;
type Props = {
  class?: string;
  text?: string;
  title?: string;
  style?: Partial<CSSStyleDeclaration>;
  on?: Partial<{ [K in keyof HTMLElementEventMap]: (e: HTMLElementEventMap[K]) => void }>;
  attrs?: Record<string, string>;
};

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.text !== undefined) el.textContent = props.text;
  if (props.title) el.title = props.title;
  if (props.style) Object.assign(el.style, props.style);
  if (props.attrs) for (const [k, v] of Object.entries(props.attrs)) el.setAttribute(k, v);
  if (props.on) for (const [k, fn] of Object.entries(props.on)) el.addEventListener(k, fn as EventListener);
  for (const k of kids) if (k) el.append(k);
  return el;
}

export function svg(markup: string, cls = ''): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = `ui-icon ${cls}`;
  wrap.innerHTML = markup;
  return wrap;
}

export function setText(el: HTMLElement, s: string): void {
  if (el.textContent !== s) el.textContent = s;
}

export function toggle(el: HTMLElement, cls: string, on: boolean): void {
  if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
}

// Makes the list under `parent` match `keys`, building a row only for a key it has not seen.
export function syncList<T extends HTMLElement>(parent: HTMLElement, rows: Map<string, T>, keys: string[], make: (key: string) => T): void {
  for (const [k, el] of rows) {
    if (!keys.includes(k)) {
      el.remove();
      rows.delete(k);
    }
  }
  keys.forEach((k, i) => {
    let el = rows.get(k);
    if (!el) {
      el = make(k);
      rows.set(k, el);
    }
    if (parent.children[i] !== el) parent.insertBefore(el, parent.children[i] ?? null);
  });
}
