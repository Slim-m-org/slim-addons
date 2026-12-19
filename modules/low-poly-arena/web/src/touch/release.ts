// Everything that must let go of every finger at once: the browser cancelling the touches, the window losing focus, the page hiding.
export function bindReleases(win: EventTarget, doc: EventTarget & { hidden: boolean }, release: () => void): void {
  win.addEventListener('pointercancel', release);
  win.addEventListener('blur', release);
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) release();
  });
}
