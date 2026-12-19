import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseParams } from '../src/params.ts';

test('the theme comes from the page address and defaults to dark', () => {
  assert.equal(parseParams('#t=a&s=wss://x&theme=light').theme, 'light');
  assert.equal(parseParams('#t=a&s=wss://x&theme=dark').theme, 'dark');
  assert.equal(parseParams('#t=a&s=wss://x').theme, 'dark');
  assert.equal(parseParams('#theme=neon').theme, 'dark');
});

test('a socket that is not ws or wss is dropped', () => {
  assert.equal(parseParams('#s=javascript:alert(1)').socket, '');
  assert.equal(parseParams('#s=ws://h/p').socket, 'ws://h/p');
});
