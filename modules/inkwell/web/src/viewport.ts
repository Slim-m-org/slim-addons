// With the on-screen keyboard up, some phones shrink only the visual viewport; the page follows it so the guess row stays in sight.
export function followViewport(root: HTMLElement): void {
  const vv = globalThis.visualViewport;
  if (!vv) return;
  const apply = (): void => {
    root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    root.style.setProperty('--vvtop', `${Math.round(vv.offsetTop)}px`);
  };
  apply();
  vv.addEventListener('resize', apply);
  vv.addEventListener('scroll', apply);
}
