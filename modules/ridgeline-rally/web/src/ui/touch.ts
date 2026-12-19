import { el } from './dom.ts';

export interface TouchState { left: boolean; right: boolean; brake: boolean; drift: boolean }

// On screen buttons for a phone: steer on the left, drift and brake on the right; the item box is tapped. The gas is always on.
export class TouchPad {
  readonly state: TouchState = { left: false, right: false, brake: false, drift: false };
  readonly root: HTMLElement;
  used = false;
  onReset: () => void = () => {};

  constructor(parent: HTMLElement) {
    this.root = el('div', 'touchpad', '', parent);
    const steer = el('div', 'tp-steer', '', this.root);
    this.hold(el('button', 'tp tp-l', '<', steer), 'left', 'Steer left');
    this.hold(el('button', 'tp tp-r', '>', steer), 'right', 'Steer right');
    const acts = el('div', 'tp-acts', '', this.root);
    this.hold(el('button', 'tp tp-b', 'Brake', acts), 'brake', 'Brake');
    this.hold(el('button', 'tp tp-d', 'Drift', acts), 'drift', 'Drift');
    const rst = el('button', 'tp tp-x', 'Reset', acts);
    rst.type = 'button';
    rst.setAttribute('aria-label', 'Reset to the road');
    rst.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.used = true;
      this.onReset();
    });
  }

  private hold(b: HTMLButtonElement, key: keyof TouchState, label: string): void {
    b.type = 'button';
    b.setAttribute('aria-label', label);
    const set = (on: boolean): void => {
      this.state[key] = on;
      b.classList.toggle('down', on);
    };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.used = true;
      b.setPointerCapture(e.pointerId);
      set(true);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => set(false));
  }

  show(on: boolean): void {
    this.root.classList.toggle('on', on);
  }

  reset(): void {
    this.state.left = this.state.right = this.state.brake = this.state.drift = false;
  }
}

// A phone or tablet, where a finger is the main way in; a laptop with a touch screen is not one.
export function touchFirst(): boolean {
  try {
    return window.matchMedia('(pointer:coarse)').matches;
  } catch {
    return false;
  }
}

export function isTouchDevice(): boolean {
  try {
    return window.matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
  } catch {
    return false;
  }
}
