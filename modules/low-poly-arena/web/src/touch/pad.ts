import { arcSpots, mainSpot } from '../../../../../web-shared/src/padlayout.ts';
import { installPadStyle, padButton, type PadButton } from '../../../../../web-shared/src/padview.ts';
import { TOUCH_CSS } from './css.ts';
import { TouchMode } from './mode.ts';
import { bindReleases } from './release.ts';
import { TouchState, type ButtonName, type Target, type TouchFrame } from './state.ts';

export interface TouchPadHost {
  // The mouse was used.
  onMouse(): void;
  // The pad came up or went away; not set until the menu is dressed.
  onMode?: (on: boolean) => void;
  // Opens the menu.
  onMenu(): void;
  // Radians of turn for one pixel of drag, as the owner's sensitivity and zoom see it.
  lookRadians(): number;
  // 1 normally, less while an enemy is under the crosshair.
  slow(): number;
}

export interface TouchResult { frame: TouchFrame; dyaw: number; dpitch: number }

// What a thumb wants in a fight is nearest to Fire; the rest is one arc further out.
const NEAR = arcSpots(0, 4);
const FAR = arcSpots(1, 4);
const BUTTONS: ReadonlyArray<PadButton & { id: ButtonName }> = [
  { id: 'fire', label: 'Fire', icon: 'crosshair', spot: mainSpot() },
  { id: 'jump', label: 'Jump', icon: 'jump', spot: NEAR[0] },
  { id: 'crouch', label: 'Crouch', icon: 'crouch', spot: NEAR[1] },
  { id: 'aim', label: 'Aim', icon: 'aim', spot: NEAR[2] },
  { id: 'reload', label: 'Reload', icon: 'reload', spot: NEAR[3] },
  { id: 'use', label: 'Use', icon: 'use', spot: FAR[0] },
  { id: 'melee', label: 'Melee', icon: 'melee', spot: FAR[1] },
  { id: 'grenade', label: 'Grenade', icon: 'grenade', spot: FAR[2] },
  { id: 'swap', label: 'Swap', icon: 'swap', spot: FAR[3] },
];

// Pixels of drag to radians, on top of the owner's sensitivity.
const DRAG_GAIN = 2.5;

function div(cls: string, text = ''): HTMLElement {
  const e = document.createElement('div');
  e.className = cls;
  if (text) e.textContent = text;
  return e;
}

// Reads a tap on something the game draws itself: a streak chip, the buy prompt, the zipline hint.
export function targetOf(el: Element | null): Target | null {
  const at = (sel: string): Element | null => el?.closest(sel) ?? null;
  const chip = at('#streaks .chip');
  if (chip?.parentElement) return { zone: 'streak', n: Array.prototype.indexOf.call(chip.parentElement.children, chip) };
  if (at('.svt-prompt') ?? at('.svt-ready') ?? at('.bz-prompt')) return { zone: 'button', button: 'use' };
  if (at('#zipHint')) return { zone: 'button', button: 'zip' };
  return null;
}

// The on-screen controls: a floating stick, a look area, buttons and a menu button. They show on a phone, and on a laptop
// only after a real touch, so a mouse and keys always keep working.
export class TouchPad {
  readonly mode: TouchMode;
  readonly root = div('');
  private readonly state = new TouchState();
  private readonly look = div('tlook');
  private readonly zone = div('tstick');
  private readonly ghost = div('tghost sp-rest');
  private readonly ring = div('tring sp-stick');
  private readonly knob = div('tknob sp-knob');
  private readonly lit = new Map<number, HTMLElement>();
  // Kept so the browser keeps telling us when the main pointer changes.
  private readonly coarse: MediaQueryList | null;
  private playing = false;
  private alive = true;

  constructor(private readonly host: TouchPadHost) {
    installPadStyle();
    const style = document.createElement('style');
    style.textContent = TOUCH_CSS;
    document.head.appendChild(style);
    this.coarse = window.matchMedia?.('(pointer: coarse)') ?? null;
    this.mode = new TouchMode(this.coarse?.matches ?? false, (on) => this.modeChanged(on));
    this.coarse?.addEventListener('change', (e) => this.mode.coarse(e.matches));
    this.root.id = 'touch';
    this.root.classList.add('hidden');
    this.ring.hidden = true;
    this.ring.appendChild(this.knob);
    this.ghost.appendChild(div('sp-knob'));
    const btns = div('tbtns');
    btns.dataset.slot = 'touchbuttons';
    for (const spec of BUTTONS) {
      const b = padButton(spec);
      b.classList.add('tbtn');
      b.dataset.btn = spec.id;
      btns.appendChild(b);
    }
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'ui-btn tmenu';
    menu.id = 'touchmenu';
    menu.dataset.slot = 'touchmenu';
    menu.textContent = 'Menu';
    this.root.append(this.look, this.zone, this.ghost, this.ring, btns, menu);
    this.listen(menu);
    this.modeChanged(this.mode.on);
  }

  private listen(menu: HTMLElement): void {
    window.addEventListener('pointerdown', (e) => this.down(e, menu), true);
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    bindReleases(window, document, () => this.releaseAll());
    window.addEventListener('keydown', () => this.mode.key(), true);
    // The menu opens as the finger lands, so the click that follows its lift would press whatever the menu put there.
    menu.addEventListener('touchend', (e) => {
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    window.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  private modeChanged(on: boolean): void {
    document.documentElement.classList.toggle('touch', on);
    if (!on) this.releaseAll();
    this.host.onMode?.(on);
    this.refresh();
  }

  private refresh(): void {
    this.root.classList.toggle('hidden', !(this.mode.on && this.playing));
  }

  // Called each frame: whether a match is on screen and the player can act.
  setPlaying(playing: boolean, alive: boolean): void {
    if (playing !== this.playing || alive !== this.alive) {
      this.playing = playing;
      this.alive = alive;
      this.state.gate(playing, alive);
      if (!playing || !alive) this.releaseAll();
      this.refresh();
    }
  }

  private classify(e: PointerEvent, menu: HTMLElement): 'menu' | Target | null {
    const el = e.target instanceof Element ? e.target : null;
    if (el && menu.contains(el)) return 'menu';
    const tapped = targetOf(el);
    if (tapped) return tapped;
    const btn = el?.closest<HTMLElement>('[data-btn]');
    if (btn) return { zone: 'button', button: btn.dataset.btn as ButtonName };
    if (el === this.zone) return { zone: 'stick' };
    if (el === this.look) return { zone: 'look' };
    return null;
  }

  private down(e: PointerEvent, menu: HTMLElement): void {
    this.mode.pointer(e.pointerType);
    if (e.pointerType === 'mouse') this.host.onMouse();
    if (e.pointerType !== 'touch' || !this.mode.on || !this.playing) return;
    const target = this.classify(e, menu);
    if (target === null) return;
    e.preventDefault();
    if (target === 'menu') {
      this.releaseAll();
      this.host.onMenu();
      return;
    }
    if (!this.alive || !this.state.press(e.pointerId, target, e.clientX, e.clientY, performance.now())) return;
    const el = (e.target as Element).closest<HTMLElement>('[data-btn]');
    if (el) {
      el.classList.add('on');
      this.lit.set(e.pointerId, el);
    }
    if (target.zone === 'stick') this.showStick();
  }

  private move(e: PointerEvent): void {
    this.mode.pointer(e.pointerType);
    if (e.pointerType === 'mouse') this.host.onMouse();
    if (e.pointerType !== 'touch') return;
    this.state.drag(e.pointerId, e.clientX, e.clientY);
    this.showStick();
  }

  private up(e: PointerEvent): void {
    this.state.release(e.pointerId);
    this.lit.get(e.pointerId)?.classList.remove('on');
    this.lit.delete(e.pointerId);
    this.showStick();
  }

  releaseAll(): void {
    this.state.releaseAll();
    for (const el of this.lit.values()) el.classList.remove('on');
    this.lit.clear();
    this.showStick();
  }

  private showStick(): void {
    const v = this.state.stickView();
    this.ring.hidden = v === null;
    this.ghost.hidden = v !== null;
    if (!v) return;
    this.ring.style.left = `${v.x}px`;
    this.ring.style.top = `${v.y}px`;
    this.knob.style.transform = `translate(${v.dx}px,${v.dy}px)`;
  }

  // The controls for this frame, or null while the pad is not in use.
  poll(): TouchResult | null {
    if (!this.mode.on || !this.playing) return null;
    const frame = this.state.frame(performance.now());
    const k = this.host.lookRadians() * DRAG_GAIN * (frame.lookX !== 0 || frame.lookY !== 0 ? this.host.slow() : 1);
    return { frame, dyaw: -frame.lookX * k, dpitch: -frame.lookY * k };
  }
}
