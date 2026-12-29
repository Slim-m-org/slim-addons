import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import * as C from '../src/consts.ts';
import { PrefsStore, type StoreApi } from '../src/prefs.ts';
import { createStore } from '../../../../web-shared/src/store.js';

mock.timers.enable({ apis: ['setTimeout'] });

// The server's rule (web_app_store.rs): one row for each half and key.
const rows = new Map<string, { d: unknown; ver: number }>();
function visit(): { api: StoreApi; prefs: PrefsStore } {
  const store = createStore((f: { id: number; op: string; shared?: boolean; key: string; d?: unknown; ver?: number }) => {
    const at = `${f.shared === true}/${f.key}`;
    const row = rows.get(at) ?? { d: null, ver: 0 };
    if (f.op === 'set') rows.set(at, { d: f.d, ver: row.ver + 1 });
    const now = rows.get(at) ?? row;
    queueMicrotask(() => store.receive({ t: 'store', id: f.id, ok: true, d: now.d, ver: now.ver }));
  });
  store.receive({ t: 'welcome', store: { shared: true, max_value_bytes: 2048, max_keys: 64, max_bytes: 65536 } });
  return { api: store as unknown as StoreApi, prefs: new PrefsStore(() => undefined) };
}

test('the best and the versus record are still there after a reload', async () => {
  const one = visit();
  await one.prefs.attach(one.api);
  await one.prefs.record(C.MODE_TIMED, 5000, true);
  for (let i = 0; i < 3; i++) await one.prefs.record(C.MODE_VERSUS, 0, true);
  const board = () => rows.get('true/best')!.d as { wins: number; matches: number; timed: number };
  assert.deepEqual([board().wins, board().timed], [3, 5000], 'on the board');
  const two = visit();
  await two.prefs.attach(two.api);
  console.log('own copy after the reload:', JSON.stringify(two.prefs.best), 'private row:', rows.get('false/best'));
  await two.prefs.record(C.MODE_VERSUS, 0, true);
  console.log('board after a fourth win:', JSON.stringify(board()));
  assert.equal(board().wins, 4);
});
