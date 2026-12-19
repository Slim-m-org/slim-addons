import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readParams } from '../src/params.ts';

function read(hash: string): ReturnType<typeof readParams> {
  const g = globalThis as Record<string, unknown>;
  g.location = { hash, pathname: '/', search: '' };
  g.history = { replaceState: () => undefined };
  return readParams();
}

test('the app asks for the light theme in the page address and the game follows it', () => {
  assert.equal(read('#t=abc&s=ws://x/y&theme=light').theme, 'light');
});

test('anything else, or nothing, is the dark theme', () => {
  assert.equal(read('#t=abc&theme=dark').theme, 'dark');
  assert.equal(read('#t=abc').theme, 'dark');
  assert.equal(read('#theme=purple').theme, 'dark');
});
