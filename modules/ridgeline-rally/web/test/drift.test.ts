import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Input } from '../src/input.ts';
import { chaseYaw } from '../src/render/chaseyaw.ts';
import { newKart, stepKart, type Controls } from '../src/kart.ts';

type Listener = (e: { code?: string; target: unknown; preventDefault(): void }) => void;

function rig(): { input: Input; send(type: string, target?: unknown, code?: string): void } {
  const on = new Map<string, Listener>();
  Object.assign(globalThis, { HTMLInputElement: class {} });
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [] }, configurable: true });
  const win = { addEventListener: (t: string, f: Listener) => on.set(t, f) } as unknown as Window;
  const input = new Input({ nav() {}, action() {} }, win);
  input.menuMode = false;
  return { input, send: (type, target = {}, code) => on.get(type)!({ code, target, preventDefault() {} }) };
}

for (const code of ['Space', 'ShiftLeft', 'ShiftRight', 'KeyZ']) {
  test(`${code} drifts, so a keyboard that drops Space with the steering keys still has a way`, () => {
    const r = rig();
    r.send('keydown', {}, code);
    assert.equal(r.input.controls(0.016).drift, true);
    r.send('keyup', {}, code);
    assert.equal(r.input.controls(0.016).drift, false);
  });
}

test('holding a mouse button on the game drifts, and a click on a button does not', () => {
  const r = rig();
  r.send('mousedown', { tagName: 'BUTTON' });
  assert.equal(r.input.controls(0.016).drift, false);
  r.send('mousedown', { tagName: 'CANVAS' });
  assert.equal(r.input.controls(0.016).drift, true);
  r.send('mouseup');
  assert.equal(r.input.controls(0.016).drift, false);
  r.send('mousedown', { tagName: 'CANVAS' });
  r.send('blur');
  assert.equal(r.input.controls(0.016).drift, false, 'losing focus lets go of the drift');
});

test('the chase camera follows the way a drifting kart slides, so the kart is seen turned into the bend', () => {
  const GAS: Controls = { throttle: 1, steer: 0, drift: false };
  const g = { lat: 0, hw: 1e9, nx: 1, nz: 0, y: 0, slope: 0 };
  for (const side of [1, -1]) {
    const k = newKart();
    for (let i = 0; i < 300; i++) stepKart(k, GAS, 1 / 60, g);
    for (let i = 0; i < 40; i++) stepKart(k, { throttle: 1, steer: side, drift: true }, 1 / 60, g);
    assert.equal(k.drift, side);
    const path = Math.atan2(k.vx, k.vz);
    const slide = Math.atan2(Math.sin(path - k.yaw), Math.cos(path - k.yaw));
    const look = chaseYaw(k.yaw, k.drift) - k.yaw;
    assert.ok(slide * look > 0, `side ${side}: the kart slides ${slide.toFixed(2)} off its nose but the camera turns ${look.toFixed(2)}`);
    assert.ok(Math.abs(look) < Math.abs(slide) * 1.5, 'the camera does not swing past the path');
  }
  assert.equal(chaseYaw(1.2, 0), 1.2);
});

test('K does not drift, because Ctrl is use item and Ctrl+K belongs to the browser', () => {
  const r = rig();
  r.send('keydown', {}, 'KeyK');
  assert.equal(r.input.controls(0.016).drift, false);
});

test('a calm camera halves the drift swing and widens the view far less', async () => {
  const { wantedFov } = await import('../src/render/chaseyaw.ts');
  assert.equal(chaseYaw(0, 1, true), chaseYaw(0, 1) / 2);
  assert.equal(chaseYaw(0, -1, true), chaseYaw(0, -1) / 2);
  const full = wantedFov(1, 1, true) - 62;
  const calm = wantedFov(1, 1, true, true) - 62;
  assert.ok(full > 20 && calm < full * 0.4, `${calm} against ${full}`);
});
