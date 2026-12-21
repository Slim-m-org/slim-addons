import { DEFAULT_SENS, Gamepad, PadHints } from './gamepad.ts';
import type { PlayerInput } from './player.ts';
import { applyTouch } from './touch/merge.ts';
import type { TouchPad } from './touch/pad.ts';
import { DEG_PER_COUNT } from './view.ts';

// The two weapon slots the number keys pick; what sits in them is the loadout's business.
const SLOT_PRIMARY = 0;
const SLOT_SECONDARY = 1;

export interface InputHandlers {
  onLockChange(locked: boolean): void;
  onToggleScore(on: boolean): void;
  onTogglePerf(): void;
  onToggleStress(): void;
  onInspect?(): void;
  lookScale(): number;
  // V is the use key where there is something to use; elsewhere it is the main melee key.
  meleeOnV(): boolean;
  // True while a reward is on offer: the number keys and the pad's arrows choose it instead of a weapon.
  picking(): boolean;
}

// WebKit keeps only the last movement of each frame on the event itself, so a 1000 Hz mouse loses most of its travel; the
// coalesced samples have all of it. Chromium already adds them up.
export function dropsCoalescedMovement(userAgent: string): boolean {
  return userAgent.includes('AppleWebKit') && !userAgent.includes('Chrome');
}

// Keyboard and mouse state; the game reads it once per frame.
export class Input {
  private readonly keys = new Set<string>();
  private fire = false;
  private reload = false;
  private melee = false;
  private aim = false;
  private slot = -1;
  private streak = -1;
  private pick = 0;
  private wheel = 0;
  private jumpQueued = false;
  private useQueued = false;
  private zipQueued = false;
  locked = false;
  lockFailed = false;
  yawDelta = 0;
  pitchDelta = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  active = false;
  readonly pad = new Gamepad();
  touch: TouchPad | null = null;
  private padHints: PadHints | null = null;
  private padScore = false;

  constructor(private readonly el: HTMLElement, private readonly h: InputHandlers) {
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
      if (!this.locked) this.releaseAll();
      h.onLockChange(this.locked);
    });
    document.addEventListener('pointerlockerror', () => {
      this.lockFailed = true;
      h.onLockChange(false);
    });
    this.pad.lookScale = () => h.lookScale() / ((DEG_PER_COUNT * Math.PI * DEFAULT_SENS) / 180);
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
    window.addEventListener('blur', () => this.releaseAll());
    el.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) this.fire = true;
      if (e.button === 2) this.aim = true;
      if (e.button === 1) {
        e.preventDefault();
        this.melee = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.fire = false;
      if (e.button === 2) this.aim = false;
    });
    const coalesces = dropsCoalescedMovement(navigator.userAgent);
    window.addEventListener(coalesces ? 'pointermove' : 'mousemove', (e) => {
      if (!this.locked) return;
      const samples = coalesces ? (e as PointerEvent).getCoalescedEvents?.() ?? [] : [];
      for (const m of samples.length > 0 ? samples : [e as MouseEvent]) this.look(m);
    });
    window.addEventListener('wheel', (e) => {
      if (this.locked) this.wheel = e.deltaY > 0 ? 1 : -1;
    }, { passive: true });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private look(m: MouseEvent): void {
    this.pad.keyboardUsed();
    if (Math.abs(m.movementX) > 600 || Math.abs(m.movementY) > 600) return;
    const s = this.h.lookScale();
    this.lookYaw -= m.movementX * s;
    this.lookPitch -= m.movementY * s;
  }

  requestLock(): void {
    this.lockFailed = false;
    try {
      const p = (this.el.requestPointerLock() as unknown) as Promise<void> | undefined;
      p?.catch?.(() => {
        this.lockFailed = true;
        this.h.onLockChange(false);
      });
    } catch {
      this.lockFailed = true;
      this.h.onLockChange(false);
    }
  }

  private releaseAll(): void {
    this.keys.clear();
    this.fire = false;
    this.aim = false;
    this.h.onToggleScore(false);
  }

  private key(e: KeyboardEvent, down: boolean): void {
    const code = e.code;
    if (down) this.pad.keyboardUsed();
    const chord = e.altKey || e.ctrlKey || e.metaKey;
    // On the start screen Tab moves between the buttons.
    if (code === 'Tab' && this.active) {
      if (down && chord) return;
      e.preventDefault();
      this.h.onToggleScore(down);
      return;
    }
    if (code === 'F3' && down && !e.repeat && !chord) {
      e.preventDefault();
      this.h.onTogglePerf();
      return;
    }
    if (code === 'F4' && down && !e.repeat && !chord) {
      e.preventDefault();
      this.h.onToggleStress();
      return;
    }
    if (code === 'KeyI' && down && !e.repeat && !chord && this.active) this.h.onInspect?.();
    if (!this.active) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
    if (down) {
      this.keys.add(code);
      if (code === 'Space' && !e.repeat) this.jumpQueued = true;
      if (code === 'KeyV' && !e.repeat && !chord) this.useQueued = true;
      if (!chord && code === 'KeyR') this.reload = true;
      if (!chord && !e.repeat && (code === 'KeyB' || code === 'KeyF' || (code === 'KeyV' && this.h.meleeOnV()))) this.melee = true;
      if (!chord && code === 'KeyX' && !e.repeat) this.zipQueued = true;
      const picks = this.h.picking() && ['Digit1', 'Digit2', 'Digit3'].includes(code);
      if (!chord && !e.repeat && picks) this.pick = Number(code.slice(5));
      if (!chord && code === 'Digit1' && !picks) this.slot = SLOT_PRIMARY;
      if (!chord && code === 'Digit2' && !picks) this.slot = SLOT_SECONDARY;
      if (!chord && code === 'KeyQ') this.slot = -2;
      if (!chord && !e.repeat && !picks && ['Digit3', 'Digit4', 'Digit5'].includes(code)) this.streak = Number(code.slice(5)) - 3;
    } else this.keys.delete(code);
  }

  held(code: string): boolean {
    return this.keys.has(code);
  }

  // Look deltas are applied by the caller per frame; arrow keys cover the case where pointer lock is unavailable.
  poll(dt: number): { input: PlayerInput; dyaw: number; dpitch: number; switchToggle: boolean; wheel: number; streak: number; watchStep: number; watchView: boolean } {
    let dyaw = this.lookYaw;
    let dpitch = this.lookPitch;
    this.lookYaw = 0;
    this.lookPitch = 0;
    if (this.keys.has('ArrowLeft')) dyaw += 2.2 * dt;
    if (this.keys.has('ArrowRight')) dyaw -= 2.2 * dt;
    if (this.keys.has('ArrowUp')) dpitch += 1.6 * dt;
    if (this.keys.has('ArrowDown')) dpitch -= 1.6 * dt;
    const k = this.keys;
    const g = this.pad.poll(dt);
    const touched = this.touch?.poll() ?? null;
    if (touched) {
      dyaw += touched.dyaw;
      dpitch += touched.dpitch;
    }
    dyaw += g.dyaw;
    dpitch += g.dpitch;
    if (g.score !== this.padScore) {
      this.padScore = g.score;
      this.h.onToggleScore(g.score);
    }
    const hint = this.pad.hint(!this.active);
    if (hint || this.padHints) (this.padHints ??= new PadHints(document.body)).update(hint);
    const fwd = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0) || g.fwd;
    const side = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) || g.side;
    const padPick = g.streak >= 0 && this.h.picking();
    if (padPick) this.pick = g.streak + 1;
    const switchToggle = this.slot === -2 || g.switchToggle || (touched?.frame.swap ?? false);
    const input: PlayerInput = {
      fwd, side,
      jump: this.jumpQueued || k.has('Space') || g.jump,
      sprint: k.has('ShiftLeft') || k.has('ShiftRight') || g.sprint,
      crouch: k.has('ControlLeft') || k.has('KeyC') || g.crouch,
      fire: this.fire || g.fire,
      reload: this.reload || g.reload,
      weapon: this.slot >= 0 ? this.slot : -1,
      aim: this.aim || k.has('KeyE') || g.aim,
      grenade: k.has('KeyG') || g.grenade,
      zip: this.zipQueued || k.has('KeyX') || g.zip,
      use: ((k.has('KeyV') || this.useQueued) && !this.h.meleeOnV()) || g.use,
      melee: this.melee || g.melee,
      pick: this.pick,
    };
    if (touched) applyTouch(input, touched.frame);
    if (g.inspect) this.h.onInspect?.();
    const watchStep = this.watchEdges(k, input.fire, g.grenade, g.zip, this.slot === -2);
    const watchView = k.has('KeyV') && !this.prevV;
    this.prevV = k.has('KeyV');
    const wheel = this.wheel;
    this.wheel = 0;
    this.jumpQueued = false;
    this.useQueued = false;
    this.zipQueued = false;
    this.reload = false;
    this.melee = false;
    this.pick = 0;
    this.slot = -1;
    const tapped = touched && !this.h.picking() ? touched.frame.streak : -1;
    const streak = this.streak >= 0 ? this.streak : tapped >= 0 ? tapped : padPick ? -1 : g.streak;
    this.streak = -1;
    return { input, dyaw, dpitch, switchToggle, wheel, streak, watchStep, watchView };
  }

  private prevE = false;
  private prevFire = false;
  private prevLb = false;
  private prevV = false;

  // Whom to watch while out: a click, E or the right bumper steps on, Q or the left bumper steps back.
  private watchEdges(k: Set<string>, fire: boolean, lb: boolean, rb: boolean, q: boolean): number {
    const e = k.has('KeyE');
    const next = (e && !this.prevE) || (fire && !this.prevFire) || rb;
    const back = q || (lb && !this.prevLb);
    this.prevE = e;
    this.prevFire = fire;
    this.prevLb = lb;
    return (next ? 1 : 0) - (back ? 1 : 0);
  }
}
