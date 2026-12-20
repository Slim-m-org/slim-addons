import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanCareer, emptyCareer, Stats, type CareerStore } from '../src/career.ts';

function fakeStore() {
  const priv: Record<string, unknown> = {};
  const shared: Record<string, { ms: number }> = {};
  const store: CareerStore = {
    async update(k, f) {
      priv[k] = JSON.parse(JSON.stringify(f(priv[k] ?? null)));
      return { value: priv[k] };
    },
    shared: {
      async set(k, v) { shared[k] = v as { ms: number }; },
      async list({ key }) { return key && shared[key] ? [{ key, value: shared[key], name: 'Ann', mine: true }] : []; },
    },
  };
  return { priv, shared, store };
}

// What a page from before the fast times does when it opens: it reads `career` and writes back only the fields it knows.
async function openedByAnOlderPage(priv: Record<string, unknown>, store: CareerStore): Promise<void> {
  await store.update('career', (old) => {
    const o = (old ?? {}) as Record<string, unknown>;
    const { fast: _gone, ...known } = o;
    return { ...emptyCareer(), ...known, fast: undefined };
  });
  void priv;
}

test('an older page being opened does not wipe the fast records or let a slower lap replace the shared one', async () => {
  const { priv, shared, store } = fakeStore();
  const a = new Stats(() => store);
  await a.load();
  a.lap(0, 45000, true);
  await a.flush(1e6, true);
  assert.equal(shared['fast/0']?.ms, 45000);
  await openedByAnOlderPage(priv, store);
  const b = new Stats(() => store);
  await b.load();
  assert.equal(b.total.fast[0], 45000, 'the private record survived');
  b.lap(0, 60000, true);
  assert.equal(b.newBest, -1, 'a slower lap is not shown as a best');
  await b.flush(1e6, true);
  assert.equal(shared['fast/0']?.ms, 45000, 'the shared record is still the faster one');
  assert.equal(cleanCareer(priv.career).fast[0], -1, 'the career key carries no fast times for an older page to drop');
});
