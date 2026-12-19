import assert from 'node:assert/strict';
import test from 'node:test';
import { collageCols } from '../src/ui/gallery.ts';
import { themeOf } from '../src/theme.ts';

test('the page follows the theme the app puts in the address', () => {
  assert.equal(themeOf('#theme=light'), 'light');
  assert.equal(themeOf('#a=1&theme=light'), 'light');
  assert.equal(themeOf('#theme=dark'), 'dark');
  assert.equal(themeOf(''), 'dark');
  assert.equal(themeOf('#theme=pink'), 'dark');
});

test('a collage puts few pictures large and many in four columns', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9, 10, 36].map(collageCols), [1, 2, 2, 2, 3, 3, 4, 4]);
});
