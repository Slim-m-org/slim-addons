// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Keeps the person's settings in step with the relay's saved value, without ever replacing what is saved with guesses.

import { DEFAULTS, readPrefs } from './prefs.js';

const FLUSH_MS = 800;
const RETRY_MS = 3000;

/** `relay` needs loadState() and save(); `apply` is told whenever the settings change under the page. */
export function createPrefsSync({ relay, apply, timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) } }) {
  let prefs = { ...DEFAULTS };
  let loaded = false;
  let connecting = false;
  let flushing = false;
  /** @type {any} */
  let flushTimer = 0;
  /** @type {any} */
  let retryTimer = 0;
  const touched = new Set();

  // Progress only moves forward, so a page that was offline must not pull it back.
  const merged = (server) => {
    const out = readPrefs(server);
    for (const key of touched) out[key] = key === 'reached' ? Math.max(out.reached, prefs.reached) : prefs[key];
    return out;
  };

  function later(ms) {
    timers.clear(flushTimer);
    flushTimer = timers.set(flush, ms);
  }

  async function flush() {
    if (!loaded || flushing || touched.size === 0) return;
    flushing = true;
    const sent = prefs;
    const ok = await relay.save(sent);
    flushing = false;
    if (ok) for (const key of [...touched]) if (prefs[key] === sent[key]) touched.delete(key);
    if (touched.size) later(ok ? FLUSH_MS : RETRY_MS);
  }

  const api = {
    get prefs() {
      return prefs;
    },
    get loaded() {
      return loaded;
    },
    get pending() {
      return touched.size > 0;
    },
    change(next) {
      for (const key of Object.keys(next)) if (prefs[key] !== next[key]) touched.add(key);
      prefs = { ...prefs, ...next };
      apply(prefs);
      later(FLUSH_MS);
    },
    /** To run on every connection: reads what the relay holds and joins it with what was changed here since. */
    async connected() {
      if (connecting) return;
      connecting = true;
      timers.clear(retryTimer);
      const answer = await relay.loadState();
      connecting = false;
      if (!answer.ok) {
        // An answer that never came says nothing about what is saved, so nothing is written over it.
        retryTimer = timers.set(api.connected, RETRY_MS);
        return;
      }
      prefs = answer.d ? merged(answer.d) : prefs;
      loaded = true;
      apply(prefs);
      if (touched.size) later(0);
    },
  };
  return api;
}
