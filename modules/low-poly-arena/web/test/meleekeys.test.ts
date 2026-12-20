import test from 'node:test';
import assert from 'node:assert/strict';

async function rig(onV: boolean, picking = false, pads: unknown[] = [], onInspect: () => void = () => undefined) {
  const listeners = new Map<string, Array<(e: unknown) => void>>();
  const target = { addEventListener: (t: string, fn: (e: unknown) => void) => { listeners.set(t, [...(listeners.get(t) ?? []), fn]); } };
  Object.assign(globalThis, { window: target, document: { ...target, pointerLockElement: null } });
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Chrome', getGamepads: () => pads }, configurable: true });
  const { Input } = await import('../src/input.ts');
  const input = new Input({ addEventListener: (t: string, fn: (e: unknown) => void) => target.addEventListener(t, fn) } as unknown as HTMLElement, { onLockChange: () => undefined, onToggleScore: () => undefined, onTogglePerf: () => undefined, onToggleStress: () => undefined, lookScale: () => 1, meleeOnV: () => onV, picking: () => picking, onInspect });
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

test('a number key picks a reward while one is on offer, and changes weapon the rest of the time', async () => {
  for (const [code, n] of [['Digit1', 1], ['Digit2', 2], ['Digit3', 3]] as const) {
    const on = await rig(false, true);
    on.key(code);
    const picked = on.input.poll(0.016);
    assert.deepEqual([picked.input.pick, picked.input.weapon, picked.streak], [n, -1, -1], `${code} only picks`);
    const off = await rig(false);
    off.key(code);
    const plain = off.input.poll(0.016);
    assert.equal(plain.input.pick, 0, `${code} picks nothing`);
    assert.ok(plain.input.weapon === n - 1 || plain.streak === 0, `${code} still does its usual work`);
  }
});

test('the arrows of a controller pick a reward while one is on offer', async () => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const pad = { id: 'xbox', connected: true, axes: [0, 0, 0, 0], buttons };
  const { input } = await rig(false, true, [pad]);
  Object.assign(input, { padHints: { update: () => undefined } });
  input.poll(0.016);
  buttons[14] = { pressed: true, value: 1 };
  const polled = input.poll(0.016);
  assert.equal(polled.input.pick, 2);
  assert.equal(polled.streak, -1);
});

test('I looks at the weapon once, not twice, since a second look puts it away', async () => {
  let looks = 0;
  const { key } = await rig(false, false, [], () => looks++);
  key('KeyI');
  assert.equal(looks, 1);
});

test('a V pressed and let go between two frames is still a press', async () => {
  const { input, key } = await rig(false);
  key('KeyV');
  key('KeyV', false);
  assert.equal(input.poll(0.016).input.use, true);
  assert.equal(input.poll(0.016).input.use, false);
});
