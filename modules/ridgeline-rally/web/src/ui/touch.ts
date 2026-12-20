import { arcSpots, mainSpot } from '../../../../../web-shared/src/padlayout.ts';
import { installPadStyle, padButton } from '../../../../../web-shared/src/padview.ts';
import { stripSteer, WheelFinger } from '../touchsteer.ts';
import { el } from './dom.ts';

export interface TouchState { left: boolean; right: boolean; brake: boolean; drift: boolean; steer: number }

const SIDE = 64;
const [BRAKE_AT, ITEM_AT] = arcSpots(0, 2, SIDE);
const [RESET_AT] = arcSpots(1, 1, 44);

// On screen controls for a phone: a wheel strip to steer on the left, drift and brake on the right, and the item box among them. The gas is always on.
export class TouchPad {
  readonly state: TouchState = { left: false, right: false, brake: false, drift: false, steer: 0 };
  private thumb: HTMLElement | null = null;
  private readonly finger = new WheelFinger();
  readonly root: HTMLElement;
  used = false;
  onReset: () => void = () => {};

  constructor(parent: HTMLElement) {
    this.root = el('div', 'touchpad', '', parent);
    const steer = el('div', 'tp-steer', '', this.root);
    this.wheel(steer);
    installPadStyle();
    parent.style.setProperty('--item-x', ITEM_AT.right.toFixed(1));
    parent.style.setProperty('--item-y', ITEM_AT.bottom.toFixed(1));
    const brake = padButton({ id: 'brake', label: 'Brake', icon: 'brake', spot: BRAKE_AT });
    brake.classList.add('tp-b');
    const drift = padButton({ id: 'drift', label: 'Drift', icon: 'drift', spot: mainSpot() });
    drift.classList.add('tp-d');
    const rst = padButton({ id: 'reset', label: 'Reset', icon: 'road', spot: RESET_AT });
    rst.classList.add('tp-x');
    rst.setAttribute('aria-label', 'Reset to the road');
    this.root.append(brake, drift, rst);
    this.hold(brake, 'brake');
    this.hold(drift, 'drift');
    rst.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.used = true;
      this.onReset();
    });
  }

  private wheel(parent: HTMLElement): void {
    const strip = el('div', 'tp-wheel', '', parent);
    strip.setAttribute('role', 'slider');
    strip.setAttribute('aria-label', 'Steer');
    el('i', 'tp-mid', '', strip);
    const thumb = el('i', 'tp-thumb', '', strip);
    this.thumb = thumb;
    const aim = (e: PointerEvent): void => {
      const q = strip.getBoundingClientRect();
      this.setSteer(stripSteer(e.clientX, q.left, q.width), strip);
    };
    strip.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!this.finger.take(e.pointerId)) return;
      this.used = true;
      strip.setPointerCapture(e.pointerId);
      strip.classList.add('down');
      aim(e);
    });
    strip.addEventListener('pointermove', (e) => {
      if (this.finger.owns(e.pointerId)) aim(e);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      strip.addEventListener(ev, (e) => {
        if (!this.finger.release((e as PointerEvent).pointerId)) return;
        strip.classList.remove('down');
        this.setSteer(0, strip);
      });
    }
  }

  private setSteer(v: number, strip: HTMLElement): void {
    this.state.steer = v;
    this.state.left = v < -0.2;
    this.state.right = v > 0.2;
    this.thumb?.style.setProperty('--x', String(v));
    strip.setAttribute('aria-valuenow', v.toFixed(2));
  }

  private hold(b: HTMLButtonElement, key: 'brake' | 'drift'): void {
    const set = (on: boolean): void => {
      this.state[key] = on;
      b.classList.toggle('on', on);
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
    this.state.steer = 0;
    this.finger.drop();
    this.root.querySelector('.tp-wheel')?.classList.remove('down');
    this.thumb?.style.setProperty('--x', '0');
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
