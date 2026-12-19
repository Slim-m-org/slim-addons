import assert from 'node:assert/strict';
import { test } from 'node:test';
import { themeOf } from '../src/theme.ts';

test('the theme follows the page address and defaults to dark', () => {
  assert.equal(themeOf('t=x&theme=light'), 'light');
  assert.equal(themeOf('theme=dark&t=x'), 'dark');
  assert.equal(themeOf('t=x'), 'dark');
  assert.equal(themeOf(''), 'dark');
  assert.equal(themeOf('theme=LIGHT'), 'dark');
});
