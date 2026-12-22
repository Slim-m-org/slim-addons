import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutRows, rowsThatFit, SMALL_CSS, under } from '../src/ui/smallstyles.ts';

test('a page state goes in front of every selector, and a list inside :is() stays whole', () => {
  assert.equal(under('html.touch', '#a,#b:is(.c,.d) i{top:0}\n#e{left:0}'), 'html.touch #a,html.touch #b:is(.c,.d) i{top:0}\nhtml.touch #e{left:0}');
});

test('a big window lists everybody and a small pane only what it has room for', () => {
  assert.equal(rowsThatFit(1280, 720, 46, 2), Infinity);
  const plain = rowsThatFit(360, 240, 0, 0);
  assert.ok(plain >= 8 && plain * 17 + 17 + 26 <= 240, String(plain));
  assert.ok(rowsThatFit(360, 240, 46, 2) < plain);
  assert.equal(rowsThatFit(360, 100, 200, 2), 1);
});

test('your own row is never cut from the list', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ me: i === 10, i }));
  assert.deepEqual(cutRows(rows, 4).map((r) => r.i), [0, 1, 2, 10]);
  assert.deepEqual(cutRows(rows.slice(0, 3), 4).map((r) => r.i), [0, 1, 2]);
});

test('no text in the small pane is set under 10 px, and nothing is shrunk by scaling', () => {
  const sizes = [...SMALL_CSS.matchAll(/font-size:([\d.]+)px/g)].map((m) => Number(m[1]));
  assert.ok(sizes.length > 30);
  assert.ok(Math.min(...sizes) >= 10);
  assert.ok(!/scale\(|zoom:/.test(SMALL_CSS));
});
