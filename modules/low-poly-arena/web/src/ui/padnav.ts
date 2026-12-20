const DEAD = 0.5;

// A page that is not allowed to see controllers gets an error for asking, and then never has one.
function firstPad(): Gamepad | null {
  try {
    return navigator.getGamepads?.().find((g) => g !== null) ?? null;
  } catch {
    return null;
  }
}

// Lets a controller move through the buttons of a menu: the d-pad or left stick steps, A presses, B goes back.
export function padNav(root: HTMLElement, back: () => (() => void) | null): void {
  let held = '';
  const tick = (): void => {
    window.requestAnimationFrame(tick);
    if (!root.isConnected || root.closest('.hidden') !== null) return;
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
    if (key === 'a') (document.activeElement as HTMLElement | null)?.click?.();
    else if (key === 'b') back()?.();
    else if (items.length > 0) items[(Math.max(0, at) + (key === 'up' || key === 'left' ? -1 : 1) + (at < 0 ? 1 : 0) + items.length) % items.length]?.focus({ preventScroll: true });
  };
  window.requestAnimationFrame(tick);
}
