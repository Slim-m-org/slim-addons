import type { Input } from '../input.ts';
import type { Ui } from '../ui/ui.ts';
import { foldSections, touchHelp } from './menu.ts';
import { TouchPad, type TouchPadHost } from './pad.ts';

export interface TouchWiring {
  ui: Ui;
  input: Input;
  // Radians for one count of the mouse at the owner's sensitivity and zoom.
  lookScale(): number;
  touchSens(): number;
  menu(): void;
  mouse(): void;
}

// Puts the touch pad under the HUD, hands it to the input, and dresses the menu for thumbs.
export function attachTouch(w: TouchWiring): TouchPad {
  const host: TouchPadHost = {
    onMenu: w.menu,
    onMouse: w.mouse,
    lookRadians: () => w.lookScale() * w.touchSens(),
    slow: () => (w.input.pad.assist ? 1 - 0.5 * w.input.pad.friction() : 1),
  };
  const pad = new TouchPad(host);
  const root = w.ui.root;
  root.insertBefore(pad.root, root.children[2] ?? null);
  w.input.touch = pad;
  const panel = root.querySelector<HTMLElement>('#keysPanel');
  panel?.insertBefore(touchHelp(), panel.querySelector('.keys'));
  const card = root.querySelector<HTMLElement>('#card');
  if (card) host.onMode = foldSections(card, () => pad.mode.on);
  return pad;
}
