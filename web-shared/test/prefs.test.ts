import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Prefs } from '../src/prefs.ts';
import { PrefsStore } from '../src/prefsstore.ts';

interface Settings { sfx: number; hints: boolean }
const clean = (raw: unknown): Partial<Settings> => (typeof raw === 'object' && raw !== null ? (raw as Partial<Settings>) : {});

function prefsRig(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const applied: Array<Partial<Settings>> = [];
  const sent: Array<Partial<Settings>> = [];
  let online = true;
  const now: Settings = { sfx: 0.5, hints: true };
  const prefs = new Prefs<Settings>({
    read: () => ({ ...now }),
    apply: (s) => { applied.push(s); },
    send: (v) => { if (online) sent.push(v); return online; },
  }, clean);
  return { prefs, applied, sent, now, tick: (ms: number) => t.mock.timers.tick(ms), setOnline: (v: boolean) => { online = v; } };
}

// Read through a call, or the type checker remembers the count from the line before.
const count = (xs: unknown[]): number => xs.length;

test('saved settings are applied once and never echoed back', (t) => {
  const r = prefsRig(t);
  r.prefs.onSaved({ sfx: 0.9 });
  r.prefs.onSaved({ sfx: 0.1 });
  r.tick(60000);
  assert.ok(count(r.applied) === 1 && r.applied[0].sfx === 0.9);
  assert.ok(count(r.sent) === 0);
});

test('nothing is written before the server has answered, and a change made first wins', (t) => {
  const r = prefsRig(t);
  r.prefs.changed();
  r.tick(60000);
  assert.ok(count(r.sent) === 0);
  r.prefs.onSaved({ sfx: 0.9 });
  assert.ok(count(r.applied) === 0);
  r.tick(1000);
  assert.ok(count(r.sent) === 1);
});

test('a change is sent after a second, and a refused store is retried three times', (t) => {
  const r = prefsRig(t);
  r.prefs.onSaved({});
  r.prefs.changed();
  r.tick(999);
  assert.ok(count(r.sent) === 0);
  r.tick(1);
  assert.ok(count(r.sent) === 1);
  for (let i = 0; i < 5; i++) {
    r.prefs.onStored(false);
    r.tick(5000);
  }
  assert.ok(count(r.sent) === 4);
  r.prefs.onStored(true);
  r.prefs.changed();
  r.tick(1000);
  assert.ok(count(r.sent) === 5);
});

test('a send that could not go leaves the change waiting', (t) => {
  const r = prefsRig(t);
  r.prefs.onSaved({});
  r.setOnline(false);
  r.prefs.changed();
  r.tick(1000);
  r.setOnline(true);
  r.prefs.flush();
  assert.ok(count(r.sent) === 1);
});

test('a send that could not go is tried again without another change', (t) => {
  const r = prefsRig(t);
  r.prefs.onSaved({});
  r.setOnline(false);
  r.prefs.changed();
  r.tick(1000);
  assert.ok(count(r.sent) === 0);
  r.setOnline(true);
  r.tick(5000);
  assert.ok(count(r.sent) === 1);
});

test('a send that keeps failing gives up after three tries', (t) => {
  const r = prefsRig(t);
  r.prefs.onSaved({});
  r.setOnline(false);
  r.prefs.changed();
  r.tick(1000);
  for (let i = 0; i < 5; i++) r.tick(5000);
  r.setOnline(true);
  r.tick(60000);
  assert.ok(count(r.sent) === 0);
});

interface P { sfx: number }
interface S { games: number }

function storeRig(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const saved: unknown[] = [];
  let loads = 0;
  let ok = true;
  let changes = 0;
  const store = new PrefsStore<P, S>(() => changes++, { sfx: 1 }, { games: 0 }, (raw) => {
    const o = (raw ?? {}) as { p?: Partial<P>; t?: Partial<S> };
    return { prefs: o.p ?? {}, stats: o.t ?? {} };
  });
  store.attach({ load: () => { loads++; return true; }, save: (d) => { if (ok) saved.push(d); return ok; } });
  return { store, saved, loads: () => loads, changes: () => changes, setOk: (v: boolean) => { ok = v; }, tick: (ms: number) => t.mock.timers.tick(ms) };
}

test('the store asks for the saved copy, merges it, and does not write before it', (t) => {
  const r = storeRig(t);
  assert.ok(r.loads() === 1);
  r.store.set({ sfx: 0.2 });
  r.tick(10000);
  assert.ok(count(r.saved) === 0);
  r.store.onSaved({ p: { sfx: 0.9 }, t: { games: 4 } });
  assert.ok(r.store.prefs.sfx === 0.2 && r.store.stats.games === 4 && r.store.loaded);
  r.tick(1200);
  assert.deepEqual(r.saved, [{ v: 1, p: { sfx: 0.2 }, t: { games: 4 } }]);
});

test('the store retries a refused save twice more and then stops', (t) => {
  const r = storeRig(t);
  r.store.onSaved({});
  r.setOk(false);
  r.store.set({ sfx: 0.3 });
  r.tick(1200);
  r.tick(5000);
  r.tick(5000);
  r.tick(5000);
  r.setOk(true);
  r.tick(60000);
  assert.ok(count(r.saved) === 0);
  r.store.set({ sfx: 0.4 });
  r.tick(1200);
  assert.ok(count(r.saved) === 1);
});

test('a new change after the store gave up is retried again', (t) => {
  const r = storeRig(t);
  r.store.onSaved({});
  r.setOk(false);
  r.store.set({ sfx: 0.3 });
  r.tick(1200);
  for (let i = 0; i < 4; i++) r.tick(5000);
  r.store.set({ sfx: 0.4 });
  r.tick(1200);
  r.setOk(true);
  r.tick(5000);
  assert.ok(count(r.saved) === 1);
});
