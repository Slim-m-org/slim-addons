// The app says which theme it is in with #theme=light or dark, and may change it while the page is open.
export function themeOf(hash: string): 'light' | 'dark' {
  return new URLSearchParams(hash.replace(/^#/, '')).get('theme') === 'light' ? 'light' : 'dark';
}

// The address is cleared at start to hide the ticket, so the first theme comes from what was read before that.
export function followTheme(doc: Document, first: 'light' | 'dark', hash: () => string): void {
  const apply = (t: 'light' | 'dark'): void => {
    doc.documentElement.classList.toggle('light', t === 'light');
    doc.documentElement.style.colorScheme = t;
    doc.querySelector('meta[name="color-scheme"]')?.setAttribute('content', t);
  };
  apply(first);
  doc.defaultView?.addEventListener('hashchange', () => apply(themeOf(hash())));
}
