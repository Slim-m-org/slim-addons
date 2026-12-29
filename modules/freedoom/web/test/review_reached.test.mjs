import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSettingsSync } from '../../../../web-shared/src/settingssync.ts';
import { DEFAULTS, readPrefs } from '../src/prefs.js';

test('progress is never pulled back by an offline page that knew less', async () => {
  // The patch main.js makes when a level starts.
  assert.match(readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), /changePrefs\(\{ level: map, reached: Math\.max\(sync\.value\.reached, map\) \}\)/);
  assert.match(readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), /onlyUp: \['reached'\]/);
  const sync = createSettingsSync({
    storage: { load: (done) => done({ ok: true, value: { ...DEFAULTS, level: 7, reached: 7 } }), save: (_, done) => done(true) },
    start: DEFAULTS, clean: readPrefs, onlyUp: ['reached'],
  });
  sync.change({ level: 2, reached: Math.max(sync.value.reached, 2) });
  await sync.connected();
  assert.equal(sync.value.reached, 7);
  await sync.flush();
});
