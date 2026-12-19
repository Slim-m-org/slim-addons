import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Input } from '../src/input.ts';

type Listener = (e: { code: string; target: unknown; preventDefault(): void }) => void;

function rig(): { input: Input; key(type: 'keydown' | 'keyup', code: string): void; pad(rt: number, lt: number): void } {
  const on = new Map<string, Listener>();
  let pad: unknown = null;
  Object.assign(globalThis, { HTMLInputElement: class {} });
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
  const win = { addEventListener: (t: string, f: Listener) => on.set(t, f) } as unknown as Window;
  const input = new Input({ nav() {}, action() {} }, win);
  input.menuMode = false;
  return {
    input,
    key: (type, code) => on.get(type)!({ code, target: {}, preventDefault() {} }),
    pad: (rt, lt) => { pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: false, value: i === 7 ? rt : i === 6 ? lt : 0 })) }; },
  };
}

const idlePad = { left: false, right: false, brake: false, drift: false };

test('the on screen wheel steers by how far the finger is, not on or off', () => {
  const r = rig();
  r.input.touch = { ...idlePad, steer: 0.4, right: true };
  assert.equal(r.input.controls(0.016).steer, 0.4);
  r.input.touch = { ...idlePad, steer: -0.7, left: true };
  assert.equal(r.input.controls(0.016).steer, -0.7);
  r.input.touch = { ...idlePad, steer: 0 };
  assert.ok(Math.abs(r.input.controls(0.5).steer) < 0.001, 'let go, it is straight');
});

test('the automatic gas gives way to a held brake key or controller trigger', () => {
  const r = rig();
  r.input.touch = { ...idlePad };
  assert.equal(r.input.controls(0.016).throttle, 1, 'gas by itself');
  r.key('keydown', 'KeyS');
  assert.equal(r.input.controls(0.016).throttle, -1, 'brake key');
  r.key('keyup', 'KeyS');
  r.pad(0, 0.8);
  assert.equal(r.input.controls(0.016).throttle, -0.8, 'controller brake');
  r.pad(0.5, 0);
  assert.equal(r.input.controls(0.016).throttle, 1, 'half gas on the controller does not slow the automatic gas');
});
