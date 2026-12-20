const LINES: ReadonlyArray<[string, string]> = [
  ['Move', 'Hold the left thumb anywhere on the left side and push. Push to the edge to sprint.'],
  ['Look', 'Drag the right thumb anywhere. Dragging from Fire turns the view while you shoot.'],
  ['Buttons', 'Fire, Aim, Jump, Crouch (run, then Crouch to slide), Reload, Swap, Melee, Grenade (hold, let go to throw) and Use.'],
  ['Use', 'Tap the line that says what you can do, or the Use button. Hold it to mend boards or help somebody up. Tap a streak chip to spend it.'],
  ['Menu', 'The Menu button in the top right corner pauses and opens this screen.'],
];

// How to play with a thumb; shown only where the touch pad is.
export function touchHelp(): HTMLElement {
  const box = document.createElement('div');
  box.className = 'touchhelp';
  for (const [head, text] of LINES) {
    const p = document.createElement('p');
    const b = document.createElement('b');
    b.textContent = `${head}: `;
    p.append(b, text);
    box.appendChild(p);
  }
  return box;
}

// A heading is a button only while the pad is up; with a mouse every section is open and the heading is just a heading.
function dress(h3: HTMLElement, section: HTMLElement, touch: boolean): void {
  if (touch) {
    h3.tabIndex = 0;
    h3.setAttribute('role', 'button');
    h3.setAttribute('aria-expanded', String(!section.classList.contains('shut')));
  } else for (const a of ['tabindex', 'role', 'aria-expanded']) h3.removeAttribute(a);
}

// Every titled section of the start screen can be folded, so a phone does not scroll through all of them. Call the result when the pad comes or goes.
export function foldSections(card: HTMLElement, touch: () => boolean): () => void {
  const folds = new Map<HTMLElement, HTMLElement>();
  const run = (): void => {
    for (const s of card.querySelectorAll<HTMLElement>('.pick:not(.fold):not(details)')) {
      const h3 = s.firstElementChild;
      if (!(h3 instanceof HTMLElement) || h3.tagName !== 'H3') continue;
      s.classList.add('fold', 'shut');
      folds.set(h3, s);
      dress(h3, s, touch());
      h3.addEventListener('click', () => {
        if (!touch()) return;
        s.classList.toggle('shut');
        dress(h3, s, true);
      });
    }
  };
  run();
  new MutationObserver(run).observe(card, { childList: true, subtree: true });
  return () => folds.forEach((s, h3) => dress(h3, s, touch()));
}
