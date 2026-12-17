import type { PlayerInput } from './player.ts';

export interface InputHandlers {
  onLockChange(locked: boolean): void;
  onToggleScore(on: boolean): void;
  onTogglePerf(): void;
  onToggleStress(): void;
  lookScale(): number;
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
  private weapon = -1;
  private streak = -1;
  private wheel = 0;
  private jumpQueued = false;
  private zipQueued = false;
  locked = false;
  lockFailed = false;
  yawDelta = 0;
  pitchDelta = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  active = false;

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
    const chord = e.altKey || e.ctrlKey || e.metaKey;
    if (code === 'Tab') {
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
    if (!this.active) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
    if (down) {
      this.keys.add(code);
      if (code === 'Space' && !e.repeat) this.jumpQueued = true;
      if (!chord && code === 'KeyR') this.reload = true;
      if (!chord && code === 'KeyB' && !e.repeat) this.melee = true;
      if (!chord && code === 'KeyX' && !e.repeat) this.zipQueued = true;
      if (!chord && code === 'Digit1') this.weapon = 0;
      if (!chord && code === 'Digit2') this.weapon = 1;
      if (!chord && code === 'KeyQ') this.weapon = -2;
      if (!chord && !e.repeat && ['Digit3', 'Digit4', 'Digit5'].includes(code)) this.streak = Number(code.slice(5)) - 3;
    } else this.keys.delete(code);
  }

  held(code: string): boolean {
    return this.keys.has(code);
  }

  // Look deltas are applied by the caller per frame; arrow keys cover the case where pointer lock is unavailable.
  poll(dt: number): { input: PlayerInput; dyaw: number; dpitch: number; switchToggle: boolean; wheel: number; streak: number } {
    let dyaw = this.lookYaw;
    let dpitch = this.lookPitch;
    this.lookYaw = 0;
    this.lookPitch = 0;
    if (this.keys.has('ArrowLeft')) dyaw += 2.2 * dt;
    if (this.keys.has('ArrowRight')) dyaw -= 2.2 * dt;
    if (this.keys.has('ArrowUp')) dpitch += 1.6 * dt;
    if (this.keys.has('ArrowDown')) dpitch -= 1.6 * dt;
    const k = this.keys;
    const fwd = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    const side = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    const switchToggle = this.weapon === -2;
    const input: PlayerInput = {
      fwd, side,
      jump: this.jumpQueued || k.has('Space'),
      sprint: k.has('ShiftLeft') || k.has('ShiftRight'),
      crouch: k.has('ControlLeft') || k.has('KeyC'),
      fire: this.fire || k.has('KeyF'),
      reload: this.reload,
      weapon: this.weapon >= 0 ? this.weapon : -1,
      aim: this.aim || k.has('KeyE'),
      grenade: k.has('KeyG'),
      zip: this.zipQueued || k.has('KeyX'),
      use: k.has('KeyV'),
      melee: this.melee,
    };
    const wheel = this.wheel;
    this.wheel = 0;
    this.jumpQueued = false;
    this.zipQueued = false;
    this.reload = false;
    this.melee = false;
    this.weapon = -1;
    const streak = this.streak;
    this.streak = -1;
    return { input, dyaw, dpitch, switchToggle, wheel, streak };
  }
}
