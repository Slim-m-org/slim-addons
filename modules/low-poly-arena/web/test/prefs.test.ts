import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSettings, type Settings } from '../src/prefs.ts';
import { Prefs } from '../../../../web-shared/src/prefs.ts';

function setup(t: TestContext, online = true) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const s = { now: { sens: 3 } as Partial<Settings>, sent: [] as unknown[], applied: [] as unknown[], online };
  const prefs = new Prefs<Settings>({
    read: () => ({ ...s.now }),
    apply: (saved) => { s.applied.push(saved); },
    send: (v) => { if (s.online) s.sent.push(v); return s.online; },
  }, cleanSettings);
  return { s, prefs, tick: (ms: number) => t.mock.timers.tick(ms) };
}

test('saved settings are applied once and never echoed back', (t) => {
  const { s, prefs, tick } = setup(t);
  prefs.onSaved({ sens: 1.5, quality: 3 });
  prefs.onSaved({ sens: 7 });
  tick(60000);
  assert.deepEqual(s.applied, [{ sens: 1.5, quality: 3 }]);
  assert.deepEqual(s.sent, []);
});

test('dragging a slider saves once, with the last value', (t) => {
  const { s, prefs, tick } = setup(t);
  prefs.onSaved(null);
  for (const sens of [2, 1.5, 1.2]) { s.now.sens = sens; prefs.changed(); tick(100); }
  assert.deepEqual(s.sent, []);
  tick(1000);
  tick(60000);
  assert.deepEqual(s.sent, [{ sens: 1.2 }]);
});

test('a server without storage is never written to', (t) => {
  const { s, prefs, tick } = setup(t);
  prefs.changed();
  prefs.flush();
  tick(60000);
  assert.deepEqual(s.sent, []);
});

test('a change made before the answer wins over the saved one', (t) => {
  const { s, prefs, tick } = setup(t);
  s.now.sens = 5;
  prefs.changed();
  prefs.onSaved({ sens: 1 });
  tick(1000);
  assert.deepEqual(s.applied, []);
  assert.deepEqual(s.sent, [{ sens: 5 }]);
});

test('leaving the page saves at once, and a change made offline goes out on the next chance', (t) => {
  const { s, prefs, tick } = setup(t);
  prefs.onSaved(null);
  prefs.changed();
  prefs.flush();
  assert.equal(s.sent.length, 1);
  s.online = false;
  prefs.changed();
  tick(1000);
  s.online = true;
  prefs.flush();
  prefs.flush();
  assert.equal(s.sent.length, 2);
});

test('a refused save is tried again a few times, then left', (t) => {
  const { s, prefs, tick } = setup(t);
  prefs.onSaved(null);
  prefs.changed();
  tick(1000);
  for (let i = 0; i < 10; i++) { prefs.onStored(false); tick(5000); }
  assert.equal(s.sent.length, 4);
});

test('what comes back is checked field by field', () => {
  assert.deepEqual(cleanSettings({ sens: 99, zoomSens: -1, fov: '90', volume: null, quality: 2.5, extra: 1 }), { sens: 8, zoomSens: 0.2 });
  for (const junk of [null, 5, 'x', [], { quality: 9 }, { sens: NaN }]) assert.deepEqual(cleanSettings(junk), {});
});

test('the ray traced quality level is kept, one past it is not', () => {
  assert.deepEqual(cleanSettings({ quality: 4 }), { quality: 4 });
  assert.deepEqual(cleanSettings({ quality: 5 }), {});
});

test('the adaptive resolution setting is kept, and an older save without it still loads', () => {
  assert.deepEqual(cleanSettings({ sens: 2, adaptive: false }), { sens: 2, adaptive: false });
  assert.deepEqual(cleanSettings({ sens: 2 }), { sens: 2 });
  assert.deepEqual(cleanSettings({ adaptive: 'no' }), {});
});

test('the damage numbers setting is kept, and an older save without it still loads', () => {
  assert.deepEqual(cleanSettings({ sens: 2, damageNumbers: true }), { sens: 2, damageNumbers: true });
  assert.deepEqual(cleanSettings({ sens: 2 }), { sens: 2 });
  assert.deepEqual(cleanSettings({ damageNumbers: 1 }), {});
});
