import { clamp } from '../../../../web-shared/src/util.ts';

export interface InputHooks {
  onDash(): void;
  onUse(): void;
  onHop(): void;
  // Any first touch or key, to wake the audio.
  onGesture(): void;
  modalOpen(): boolean;
  // A plain tap or click on the pond, for someone who is out.
  onTap(x: number, y: number): void;
  // Q, Space or a controller button while out: back the next boat afloat.
  onStep(): void;
}

const STICK_R = 62;
const DEAD = 0.16;

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

// Keyboard, controller and touch, folded into one steering vector and two button presses.
export class Input {
  touch = false;
  // Set while the player is out, so a touch is a tap on a boat and not a stick.
  spectating = false;
  private down = new Set<string>();
  private stick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private padDash = false;
  private padUse = false;
  private padHop = false;
  private override: [number, number] | null = null;

  constructor(private readonly hooks: InputHooks, private readonly host: HTMLElement) {
    if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && globalThis.innerWidth < 700) || globalThis.innerWidth < 500) {
      this.touch = true;
      document.body.classList.add('touch');
    }
    globalThis.addEventListener('keydown', (e) => this.key(e, true));
    globalThis.addEventListener('keyup', (e) => this.key(e, false));
    globalThis.addEventListener('blur', () => { this.down.clear(); this.stick = null; });
    host.addEventListener('pointerdown', (e) => this.pointerDown(e));
    globalThis.addEventListener('pointermove', (e) => this.pointerMove(e));
    globalThis.addEventListener('pointerup', (e) => this.pointerUp(e));
    globalThis.addEventListener('pointercancel', (e) => this.pointerUp(e));
  }

  // Tests and bots drive the boat through this instead of the keys.
  force(v: [number, number] | null): void { this.override = v; }

  private key(e: KeyboardEvent, on: boolean): void {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (on) this.hooks.onGesture();
    if (this.hooks.modalOpen()) return;
    if (t?.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return;
    if (KEYS[e.code]) {
      if (on) this.down.add(e.code);
      else this.down.delete(e.code);
      e.preventDefault();
      return;
    }
    if (!on || e.repeat) return;
    if (e.code === 'KeyQ') this.hooks.onStep();
    else if (e.code === 'Space') {
      e.preventDefault();
      if (this.spectating) this.hooks.onStep();
      else this.hooks.onDash();
    } else if (e.code === 'KeyE' || e.code === 'KeyF') this.hooks.onUse();
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.hooks.onHop();
  }

  private pointerDown(e: PointerEvent): void {
    this.hooks.onGesture();
    const onUi = !!(e.target as HTMLElement).closest('button, .panel, .ui-overlay, .ui-sheet');
    if (this.spectating && !onUi && !this.hooks.modalOpen() && (e.pointerType === 'touch' || e.button === 0)) this.hooks.onTap(e.clientX, e.clientY);
    if (e.pointerType !== 'touch') return;
    this.touch = true;
    document.body.classList.add('touch');
    if (onUi) return;
    if (this.stick || e.clientX > globalThis.innerWidth * 0.62) return;
    this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
    this.paintStick();
  }

  private pointerMove(e: PointerEvent): void {
    if (!this.stick || e.pointerId !== this.stick.id) return;
    this.stick.x = e.clientX;
    this.stick.y = e.clientY;
    this.paintStick();
  }

  private pointerUp(e: PointerEvent): void {
    if (!this.stick || e.pointerId !== this.stick.id) return;
    this.stick = null;
    this.paintStick();
  }

  private paintStick(): void {
    const base = document.getElementById('stick');
    const knob = document.getElementById('knob');
    if (!base || !knob) return;
    const s = this.stick;
    base.style.display = s ? 'block' : 'none';
    if (!s) return;
    base.style.left = `${s.ox - STICK_R}px`;
    base.style.top = `${s.oy - STICK_R}px`;
    const dx = clamp(s.x - s.ox, -STICK_R, STICK_R);
    const dy = clamp(s.y - s.oy, -STICK_R, STICK_R);
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  move(): [number, number] {
    if (this.override) return this.override;
    let x = 0;
    let y = 0;
    for (const k of this.down) { x += KEYS[k][0]; y += KEYS[k][1]; }
    if (this.stick) {
      const dx = this.stick.x - this.stick.ox;
      const dy = this.stick.y - this.stick.oy;
      const len = Math.hypot(dx, dy);
      if (len > 8) { x += (dx / Math.max(len, STICK_R)) * Math.min(1, len / STICK_R); y += (dy / Math.max(len, STICK_R)) * Math.min(1, len / STICK_R); }
    }
    const pad = this.readPad();
    x += pad[0];
    y += pad[1];
    const l = Math.hypot(x, y);
    return l > 1 ? [x / l, y / l] : [x, y];
  }

  private readPad(): [number, number] {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      let x = p.axes[0] ?? 0;
      let y = p.axes[1] ?? 0;
      if (Math.hypot(x, y) < DEAD) { x = 0; y = 0; }
      if (p.buttons[14]?.pressed) x -= 1;
      if (p.buttons[15]?.pressed) x += 1;
      if (p.buttons[12]?.pressed) y -= 1;
      if (p.buttons[13]?.pressed) y += 1;
      const dash = !!(p.buttons[0]?.pressed || p.buttons[7]?.pressed || p.buttons[5]?.pressed);
      const use = !!(p.buttons[2]?.pressed || p.buttons[4]?.pressed);
      const hop = !!(p.buttons[1]?.pressed || p.buttons[6]?.pressed || p.buttons[3]?.pressed);
      if (dash && !this.padDash && !this.hooks.modalOpen()) { if (this.spectating) this.hooks.onStep(); else this.hooks.onDash(); }
      if (use && !this.padUse && !this.hooks.modalOpen()) this.hooks.onUse();
      if (hop && !this.padHop && !this.hooks.modalOpen()) this.hooks.onHop();
      this.padDash = dash;
      this.padUse = use;
      this.padHop = hop;
      if (x !== 0 || y !== 0 || dash || use || hop) this.hooks.onGesture();
      return [x, y];
    }
    return [0, 0];
  }
}
