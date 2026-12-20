// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Keyboard, mouse and touch, turned into the engine's key presses and mouse turning.

import { KEY, doomKey, keepsFromBrowser } from './keys.js';

const MOUSE_BASE = 3;
const TOUCH_TURN = 4.5;
const STICK_DEAD = 0.28;
const STICK_RUN = 0.9;

/** Which engine keys a stick position holds down. */
export function stickKeys(x, y) {
  const held = new Set();
  const length = Math.hypot(x, y);
  if (length < STICK_DEAD) return held;
  if (y < -STICK_DEAD) held.add(KEY.UP);
  if (y > STICK_DEAD) held.add(KEY.DOWN);
  if (x < -STICK_DEAD) held.add(KEY.STRAFE_L);
  if (x > STICK_DEAD) held.add(KEY.STRAFE_R);
  if (length > STICK_RUN) held.add(KEY.RSHIFT);
  return held;
}

/** The sideways movement an event stands for: its coalesced events summed, as some web views report the movement only in those. */
export function movementOf(e) {
  const parts = e.getCoalescedEvents?.() ?? [];
  if (!parts.length) return e.movementX;
  let sum = 0;
  for (const part of parts) sum += part.movementX;
  return sum;
}

/** Whole mouse steps to send for a movement, keeping the fraction for the next one so slow movement is not lost. */
export function turnSteps(carry, dx, scale) {
  const total = carry + dx * scale;
  const whole = Math.trunc(total);
  return { whole, carry: total - whole };
}

/**
 * `game` has `send(down, code)`, `turn(steps)`, `weapon(dir)`, and `playing()` which says whether keys should reach the engine.
 * `ui` has `pause()` and `locked(bool)`.
 */
export function createInput({ doc = document, win = window, canvas, stage, game, ui }) {
  const held = new Map();
  const stick = { id: null, keys: new Set(), x: 0, y: 0 };
  const buttons = new Map();
  let sens = 1;
  let carry = 0;
  let wasLocked = false;
  let look = null;

  const press = (code) => {
    held.set(code, (held.get(code) ?? 0) + 1);
    if (held.get(code) === 1) game.send(true, code);
  };
  const release = (code) => {
    const n = (held.get(code) ?? 0) - 1;
    if (n > 0) held.set(code, n);
    else {
      held.delete(code);
      game.send(false, code);
    }
  };
  const releaseAll = () => {
    for (const code of held.keys()) game.send(false, code);
    held.clear();
    stick.keys.clear();
    stick.id = null;
    buttons.clear();
    look = null;
  };

  const turn = (dx, scale) => {
    const step = turnSteps(carry, dx, scale);
    carry = step.carry;
    if (step.whole) game.turn(step.whole);
  };

  const keyCodes = new Map();
  const onKey = (down) => (e) => {
    if (!game.playing()) return;
    if (e.code === 'Escape') {
      if (down && !e.repeat) ui.pause();
      e.preventDefault();
      return;
    }
    const code = doomKey(e.code, e.key);
    if (!code) return;
    if (keepsFromBrowser(e.code)) e.preventDefault();
    if (down) {
      if (keyCodes.has(e.code)) {
        if (code === KEY.ENTER || code === KEY.BACKSPACE) game.send(true, code);
        return;
      }
      keyCodes.set(e.code, code);
      press(code);
    } else if (keyCodes.has(e.code)) {
      release(keyCodes.get(e.code));
      keyCodes.delete(e.code);
    }
  };

  doc.addEventListener('keydown', onKey(true));
  doc.addEventListener('keyup', onKey(false));
  win.addEventListener('blur', () => {
    keyCodes.clear();
    releaseAll();
  });

  doc.addEventListener('pointerlockchange', () => {
    const locked = doc.pointerLockElement === canvas;
    if (wasLocked && !locked) ui.pause();
    wasLocked = locked;
    ui.locked(locked);
  });
  doc.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && doc.pointerLockElement === canvas && game.playing()) turn(movementOf(e), MOUSE_BASE * sens);
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.pointerType === 'touch' || !game.playing()) return;
    if (doc.pointerLockElement !== canvas) {
      canvas.requestPointerLock?.();
      return;
    }
    if (e.button === 0) press(KEY.FIRE);
    else if (e.button === 2) press(KEY.USE);
  });
  doc.addEventListener('mouseup', (e) => {
    if (doc.pointerLockElement !== canvas) return;
    if (e.button === 0) release(KEY.FIRE);
    else if (e.button === 2) release(KEY.USE);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    if (!game.playing()) return;
    e.preventDefault();
    game.weapon(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  const syncStick = () => {
    const next = stickKeys(stick.x, stick.y);
    for (const code of stick.keys) if (!next.has(code)) release(code);
    for (const code of next) if (!stick.keys.has(code)) press(code);
    stick.keys = next;
  };

  /** A round stick: `pad` is its box and `knob` the part that moves. */
  const bindStick = (pad, knob) => {
    const move = (e) => {
      const r = pad.getBoundingClientRect();
      const radius = r.width / 2;
      let x = (e.clientX - (r.left + radius)) / radius;
      let y = (e.clientY - (r.top + radius)) / radius;
      const length = Math.hypot(x, y);
      if (length > 1) {
        x /= length;
        y /= length;
      }
      stick.x = x;
      stick.y = y;
      knob.style.transform = `translate(${x * radius * 0.55}px, ${y * radius * 0.55}px)`;
      syncStick();
    };
    pad.addEventListener('pointerdown', (e) => {
      if (stick.id !== null) return;
      stick.id = e.pointerId;
      pad.setPointerCapture(e.pointerId);
      move(e);
      e.preventDefault();
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId === stick.id) move(e);
    });
    const end = (e) => {
      if (e.pointerId !== stick.id) return;
      stick.id = null;
      stick.x = 0;
      stick.y = 0;
      knob.style.transform = '';
      syncStick();
    };
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
  };

  /** A button that holds an engine key while it is held, or runs `tap` when pressed. */
  const bindButton = (el, { code = 0, tap = null }) => {
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      buttons.set(e.pointerId, el);
      el.classList.add('down');
      if (code) press(code);
      else tap?.();
      e.preventDefault();
    });
    const end = (e) => {
      if (!buttons.delete(e.pointerId)) return;
      el.classList.remove('down');
      if (code) release(code);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };

  /** Dragging across `area` turns the player. */
  const bindLook = (area) => {
    area.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || look || e.target.closest('[data-hold],[data-tap],.pad')) return;
      look = { id: e.pointerId, x: e.clientX };
      area.setPointerCapture(e.pointerId);
    });
    area.addEventListener('pointermove', (e) => {
      if (!look || e.pointerId !== look.id) return;
      turn(e.clientX - look.x, TOUCH_TURN * sens);
      look.x = e.clientX;
    });
    const end = (e) => {
      if (look && e.pointerId === look.id) look = null;
    };
    area.addEventListener('pointerup', end);
    area.addEventListener('pointercancel', end);
  };

  return {
    bindStick,
    bindButton,
    bindLook,
    releaseAll() {
      keyCodes.clear();
      releaseAll();
    },
    setSensitivity(v) {
      sens = v;
    },
    lock() {
      canvas.requestPointerLock?.();
    },
    unlock() {
      if (doc.pointerLockElement === canvas) doc.exitPointerLock();
      wasLocked = false;
    },
  };
}
