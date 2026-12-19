import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Input } from '../src/input.ts';

test('a key that presses a focused button does not also act on the map', () => {
  const g = globalThis as unknown as { addEventListener: unknown };
  const before = g.addEventListener;
  let down: ((e: unknown) => void) | undefined;
  g.addEventListener = (name: string, f: (e: unknown) => void) => { if (name === 'keydown') down = f; };
  const keys: string[] = [];
  try {
    new Input({ tap() {}, hover() {}, leave() {}, key: (c: string) => keys.push(c), gesture() {}, blocked: () => false } as never, { addEventListener() {} } as never);
  } finally { g.addEventListener = before; }
  for (const code of ['Enter', 'Space', 'NumpadEnter']) down!({ code, target: { tagName: 'BUTTON' }, preventDefault() {} });
  assert.deepEqual(keys, []);
});
