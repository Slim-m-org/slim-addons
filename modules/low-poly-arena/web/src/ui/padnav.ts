import { isWhatsNewOpen } from '../../../../../web-shared/src/whatsnew.ts';

const DEAD = 0.5;
const SLIDER_STEPS = 2;

// A page that is not allowed to see controllers gets an error for asking, and then never has one.
function firstPad(): Gamepad | null {
  try {
    return navigator.getGamepads?.().find((g) => g !== null) ?? null;
  } catch {
    return null;
  }
}

// Left and right change a slider or a list that has the focus; false when it is neither.
export function nudge(node: HTMLElement | undefined, by: 1 | -1): boolean {
  const tag = node?.tagName;
  if (tag === 'SELECT') {
    const list = node as HTMLSelectElement;
    list.selectedIndex = Math.max(0, Math.min(list.options.length - 1, list.selectedIndex + by));
  } else if (tag === 'INPUT' && (node as HTMLInputElement).type === 'range') {
    const range = node as HTMLInputElement;
    if (by > 0) range.stepUp(SLIDER_STEPS);
    else range.stepDown(SLIDER_STEPS);
  } else return false;
  for (const type of ['input', 'change']) node?.dispatchEvent(new Event(type, { bubbles: true }));
  return true;
}

// Lets a controller move through the buttons of a menu: the d-pad or left stick steps, A presses, B goes back.
export function padNav(root: HTMLElement, back: () => (() => void) | null): void {
  let held = '';
  const tick = (): void => {
    window.requestAnimationFrame(tick);
    if (!root.isConnected || root.closest('.hidden') !== null || isWhatsNewOpen()) return;
    const pad = firstPad();
    if (!pad) return;
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    const down = (i: number): boolean => pad.buttons[i]?.pressed === true;
    const key = down(0) ? 'a' : down(1) ? 'b' : down(12) || y < -DEAD ? 'up' : down(13) || y > DEAD ? 'down' : down(14) || x < -DEAD ? 'left' : down(15) || x > DEAD ? 'right' : '';
    if (key === held) return;
    held = key;
    if (key === '') return;
    const items = [...root.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"]), input, select')].filter((n) => n.offsetParent !== null);
    const at = items.indexOf(document.activeElement as HTMLElement);
    if ((key === 'left' || key === 'right') && nudge(items[at], key === 'right' ? 1 : -1)) return;
    if (key === 'a') (document.activeElement as HTMLElement | null)?.click?.();
    else if (key === 'b') back()?.();
    else if (items.length > 0) items[(Math.max(0, at) + (key === 'up' || key === 'left' ? -1 : 1) + (at < 0 ? 1 : 0) + items.length) % items.length]?.focus({ preventScroll: true });
  };
  window.requestAnimationFrame(tick);
}
