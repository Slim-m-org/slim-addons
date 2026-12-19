import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const page = readFileSync(new URL('../dist/app.html', import.meta.url), 'utf8');

test('the built page carries its markup, the shared look and the store helper in one file', () => {
  assert.match(page, /<h1 class="ui-title">Reaction test<\/h1>/);
  assert.ok(!page.includes('/* code */'));
  assert.match(page, /StoreError/);
  assert.match(page, /--text-2/);
  assert.ok(!/<script[^>]*\ssrc=/.test(page));
});
