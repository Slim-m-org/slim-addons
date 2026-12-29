import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createStore } from '../../../../web-shared/src/store.js';
import { createSettingsSync, keyStorage, type KeyStore } from '../../../../web-shared/src/settingssync.ts';
import { cleanSettings, DEFAULTS, type Settings } from '../src/prefs.ts';

const SAVED: Settings = { fx: 0.2, music: 0, engine: 0.1, quality: 0, shake: false, steer: 1.4, color: 3, mph: true };

// The game's own store helper and settings, against a store that answers like the server's.
function visit(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let held: unknown = SAVED;
  const store = createStore((f: { id: number; op: string; key: string; d?: unknown }) => {
    if (f.op === 'set') held = f.d;
    queueMicrotask(() => store.receive({ t: 'store', id: f.id, ok: true, d: held, ver: 1 }));
  });
  const live: Settings = { ...DEFAULTS };
  const prefs = createSettingsSync<Settings>({
    storage: keyStorage(() => (store.limits ? (store as unknown as KeyStore) : null), 'prefs'),
    read: () => live,
    clean: cleanSettings,
    apply: (s) => Object.assign(live, s),
  });
  return {
    welcome: () => { store.receive({ t: 'welcome', store: { max_value_bytes: 16384 } }); return prefs.connected(); },
    louder: () => { live.fx = 0.9; prefs.changed(); },
    wait: async () => { t.mock.timers.tick(1000); await new Promise((r) => setImmediate(r)); },
    held: () => cleanSettings(held),
  };
}

test('control: a change made after the saved copy arrived keeps the other settings', async (t) => {
  const v = visit(t);
  await v.welcome();
  v.louder();
  await v.wait();
  assert.deepEqual(v.held(), { ...SAVED, fx: 0.9 });
});

test('a change made before the saved copy arrived keeps the other settings', async (t) => {
  const v = visit(t);
  v.louder();
  await v.welcome();
  await v.wait();
  assert.deepEqual(v.held(), { ...SAVED, fx: 0.9 });
});
