// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULTS } from '../src/prefs.js';
import { createPrefsSync } from '../src/prefsync.js';

/** A relay with a saved value that tests can make slow, silent or full. */
function rig({ held = { v: 1, volume: 0.3, skill: 5, level: 4, reached: 6 } } = {}) {
  const state = { held, answers: true, saves: [], accept: true };
  const relay = {
    loadState: async () => (state.answers ? { ok: true, d: state.held } : { ok: false }),
    async save(d) {
      if (!state.accept) return false;
      state.saves.push(d);
      state.held = d;
      return true;
    },
  };
  const timers = [];
  const clock = {
    set: (fn, ms) => timers.push({ fn, ms }) && timers.length,
    clear: () => {},
  };
  const sync = createPrefsSync({ relay, apply: () => {}, timers: clock });
  const fire = async () => {
    const due = timers.splice(0);
    for (const t of due) await t.fn();
    await new Promise((r) => setImmediate(r));
  };
  return { state, sync, fire, timers };
}

test('the saved settings are adopted when nothing was changed here', async () => {
  const { sync } = rig();
  await sync.connected();
  assert.equal(sync.prefs.volume, 0.3);
  assert.equal(sync.prefs.skill, 5);
});

test('a change made while offline survives the reconnect and is saved, next to the rest of what was saved', async () => {
  const { sync, state, fire } = rig({ held: { v: 1, volume: 0.3, skill: 5, level: 4, reached: 6 } });
  sync.change({ volume: 0.9 });
  await sync.connected();
  assert.equal(sync.prefs.volume, 0.9, 'the change made here wins');
  assert.equal(sync.prefs.skill, 5, 'what was not touched comes from the server');
  await fire();
  assert.equal(state.saves.at(-1).volume, 0.9);
  assert.equal(state.saves.at(-1).skill, 5);
});

test('progress is never pulled back by an offline page that knew less', async () => {
  const { sync } = rig({ held: { v: 1, reached: 7 } });
  sync.change({ reached: 3 });
  await sync.connected();
  assert.equal(sync.prefs.reached, 7);
});

test('a load that gets no answer is not taken for nothing saved: defaults are never written over the real settings', async () => {
  const { sync, state, fire, timers } = rig();
  state.answers = false;
  await sync.connected();
  assert.equal(sync.loaded, false);
  sync.change({ sens: 2 });
  await fire();
  assert.deepEqual(state.saves, [], 'nothing is written while the saved value is unknown');
  assert.ok(timers.length >= 1, 'it tries again');
  state.answers = true;
  await fire();
  assert.equal(sync.loaded, true);
  assert.equal(sync.prefs.volume, 0.3);
  await fire();
  assert.equal(state.saves.at(-1).sens, 2);
  assert.equal(state.saves.at(-1).volume, 0.3);
});

test('a relay with nothing saved is an answer: the first change saves the defaults with it', async () => {
  const { sync, state, fire } = rig({ held: null });
  await sync.connected();
  assert.equal(sync.loaded, true);
  assert.deepEqual(sync.prefs, DEFAULTS);
  sync.change({ muted: true });
  await fire();
  assert.equal(state.saves.at(-1).muted, true);
});

test('a save the server refuses is tried again, and a change made during it is not lost', async () => {
  const { sync, state, fire } = rig({ held: null });
  await sync.connected();
  state.accept = false;
  sync.change({ volume: 0.5 });
  await fire();
  assert.equal(sync.pending, true);
  state.accept = true;
  sync.change({ sfx: 0.4 });
  await fire();
  await fire();
  assert.equal(sync.pending, false);
  assert.equal(state.saves.at(-1).volume, 0.5);
  assert.equal(state.saves.at(-1).sfx, 0.4);
});

test('the default timers work as a browser runs them, where setTimeout refuses any receiver but the window', async () => {
  const real = globalThis.setTimeout;
  const strict = function (fn, ms) {
    if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
    return real(fn, ms);
  };
  globalThis.setTimeout = strict;
  try {
    const relay = { loadState: async () => ({ ok: true, d: null }), save: async () => true };
    const sync = createPrefsSync({ relay, apply: () => {} });
    sync.change({ volume: 0.4 });
    await sync.connected();
  } finally {
    globalThis.setTimeout = real;
  }
});
