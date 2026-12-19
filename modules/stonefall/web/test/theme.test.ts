import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { appTheme, isLight } from '../src/theme.ts';

test('Auto follows the theme in the address', () => {
  assert.equal(isLight('auto', 'light'), true);
  assert.equal(isLight('auto', 'dark'), false);
});

test('Auto is dark when the address has no theme or an unknown one', () => {
  assert.equal(isLight('auto', ''), false);
  assert.equal(isLight('auto', 'sepia'), false);
  assert.equal(appTheme(''), 'dark');
});

test('a chosen look wins over the address', () => {
  assert.equal(isLight('light', 'dark'), true);
  assert.equal(isLight('dark', 'light'), false);
});

test('the device preference is never read', () => {
  const src = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.ok(!/prefers-color-scheme/.test(src));
});
