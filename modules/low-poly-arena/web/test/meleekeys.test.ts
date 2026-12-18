import test from 'node:test';
import assert from 'node:assert/strict';

async function rig(onV: boolean) {
  const listeners = new Map<string, Array<(e: unknown) => void>>();
  const target = { addEventListener: (t: string, fn: (e: unknown) => void) => { listeners.set(t, [...(listeners.get(t) ?? []), fn]); } };
  Object.assign(globalThis, { window: target, document: { ...target, pointerLockElement: null } });
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Chrome', getGamepads: () => [] }, configurable: true });
  const { Input } = await import('../src/input.ts');
  const input = new Input({ addEventListener: (t: string, fn: (e: unknown) => void) => target.addEventListener(t, fn) } as unknown as HTMLElement, { onLockChange: () => undefined, onToggleScore: () => undefined, onTogglePerf: () => undefined, onToggleStress: () => undefined, lookScale: () => 1, meleeOnV: () => onV });
  input.active = true;
  const key = (code: string, down = true): void => { for (const fn of listeners.get(down ? 'keydown' : 'keyup') ?? []) fn({ code, repeat: false, preventDefault: () => undefined, altKey: false, ctrlKey: false, metaKey: false }); };
  return { input, key };
}

test('V, F and B all start a melee swing when V is not the use key', async () => {
  for (const code of ['KeyV', 'KeyF', 'KeyB']) {
    const { input, key } = await rig(true);
    key(code);
    const polled = input.poll(0.016).input;
    assert.equal(polled.melee, true, code);
    assert.equal(polled.use, false, code);
    assert.equal(polled.fire, false, `${code} is not the trigger`);
  }
});

test('where V is the use key it stays that and F still swings', async () => {
  const v = await rig(false);
  v.key('KeyV');
  const polled = v.input.poll(0.016).input;
  assert.equal(polled.use, true);
  assert.equal(polled.melee, false);
  const f = await rig(false);
  f.key('KeyF');
  assert.equal(f.input.poll(0.016).input.melee, true);
});
