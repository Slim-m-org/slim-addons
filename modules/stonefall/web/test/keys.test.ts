import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_KEYS, Input } from '../src/input.ts';

type Key = (e: unknown) => void;

function pressed(keys: typeof DEFAULT_KEYS, codes: string[], ctrl: boolean): string[] {
  const g = globalThis as unknown as { addEventListener: unknown; innerWidth?: number; document?: unknown };
  const before = g.addEventListener;
  const on: Record<string, Key> = {};
  const out: string[] = [];
  g.addEventListener = (name: string, f: Key) => { on[name] = f; };
  g.document ??= { body: { classList: { add() {} } } };
  try {
    const input = new Input({ press: (a: string, d: boolean) => { if (d) out.push(a); }, gesture() {}, blocked: () => false, menu() {}, tap: () => false, board: () => null } as never, { addEventListener() {} } as never);
    input.keys = keys;
  } finally { g.addEventListener = before; }
  for (const code of codes) on.keydown({ code, ctrlKey: ctrl, altKey: false, metaKey: false, target: null, preventDefault() {} });
  return out;
}

test('a browser shortcut does not play', () => {
  assert.deepEqual(pressed(DEFAULT_KEYS, ['ArrowLeft'], true), []);
});

test('Ctrl bound to an action plays, and so do other keys while it is held', () => {
  assert.deepEqual(pressed({ ...DEFAULT_KEYS, ccw: ['ControlLeft'] }, ['ControlLeft', 'ArrowLeft'], true), ['ccw', 'left']);
});
