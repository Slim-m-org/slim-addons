import type { Nav } from '../input.ts';

const SELECTOR = 'button:not([disabled]), input[type=range]';

function visible(e: HTMLElement): boolean {
  const r = e.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

// Moves keyboard focus between the buttons of the open screen, by where they are on the page.
export function navigate(root: HTMLElement | null, n: Nav): void {
  if (!root) return;
  const items = [...root.querySelectorAll<HTMLElement>(SELECTOR)].filter(visible);
  if (items.length === 0) return;
  const cur = document.activeElement as HTMLElement | null;
  if (n === 'confirm') {
    if (cur && items.includes(cur) && cur instanceof HTMLButtonElement) cur.click();
    else (items.find((i) => i.classList.contains('primary')) ?? items[0]).focus();
    return;
  }
  if (n === 'back') {
    root.querySelector<HTMLElement>('[data-back]')?.click();
    return;
  }
  if (!cur || !items.includes(cur)) {
    (items.find((i) => i.classList.contains('primary')) ?? items[0]).focus();
    return;
  }
  if (cur instanceof HTMLInputElement && cur.type === 'range' && (n === 'left' || n === 'right')) {
    const step = Number(cur.step) || 0.05;
    cur.value = String(Number(cur.value) + (n === 'left' ? -step : step));
    cur.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const it of items) {
    if (it === cur) continue;
    const r = it.getBoundingClientRect();
    const dx = r.left + r.width / 2 - ax;
    const dy = r.top + r.height / 2 - ay;
    const along = n === 'up' ? -dy : n === 'down' ? dy : n === 'left' ? -dx : dx;
    if (along < 4) continue;
    const across = n === 'up' || n === 'down' ? Math.abs(dx) : Math.abs(dy);
    const score = along + across * 2.2;
    if (score < bestScore) { bestScore = score; best = it; }
  }
  best?.focus();
}
