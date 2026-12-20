// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// What the start screen knows about the person's saved progress, kept current as levels are reached.

const TOAST_GAP_MS = 30000;
const SETTLE_MS = 10000;

/**
 * `ready` resolves once the stored progress has been read on the first connection, or the connection is given up.
 * @param {{ saves: any, ready?: Promise<any>, now?: () => number }} deps
 */
export function createProgress({ saves, ready = Promise.resolve(), now = () => Date.now() }) {
  let entry = null;
  let manual = null;
  let generation = 0;
  let known = false;
  /** @type {Promise<any>} */
  let refreshing = Promise.resolve();

  const api = {
    get entry() {
      return entry;
    },
    get manual() {
      return manual;
    },
    /** Whether the stored progress has been read at least once, so `entry` can be trusted. */
    get known() {
      return known;
    },
    /** Reads both again. An answer that arrives after a newer entry was written does not replace it, and a read that failed changes nothing. */
    refresh() {
      const mine = ++generation;
      refreshing = (async () => {
        const [start, save] = await Promise.all([saves.readStart(), saves.describeManual()]);
        if (!start?.unknown) known = true;
        if (mine !== generation) return { start, save };
        if (!start?.unknown) entry = start && !start.incompatible ? start : null;
        if (!save?.unknown) manual = save && !save.incompatible ? save : null;
        return { start, save };
      })();
      return refreshing;
    },
    /** Resolves when the first read after connecting is over, or the connection was given up, or `ms` ran out. Play waits for this before it decides. */
    async settled(ms = SETTLE_MS) {
      let timer = 0;
      const cap = new Promise((resolve) => {
        timer = Number(setTimeout(resolve, ms));
      });
      await Promise.race([ready.then(() => refreshing).catch(() => {}), cap]);
      clearTimeout(timer);
    },
    /** The entry the server has just taken is the progress now, whatever an older read still says. */
    adopt(written) {
      generation++;
      entry = { ...written, at: now() };
    },
    adoptManual(label) {
      generation++;
      manual = { label, at: now() };
    },
    clearManual() {
      generation++;
      manual = null;
    },
  };
  return api;
}

/** Tells about a failed autosave at once, then at most every half minute. */
export function createFailureNotice({ toast, now = () => performance.now() }) {
  let last = -Infinity;
  return (result) => {
    if (result.ok || result.superseded || now() - last < TOAST_GAP_MS) return false;
    last = now();
    toast(`Your progress was not kept: ${result.reason}`);
    return true;
  };
}

/** What to tell when the connection to the server is gone for good: on the start screen, or over the game. */
export function announceEnd({ mode, say, toast }, sentence) {
  say(sentence);
  if (mode !== 'start') toast(sentence);
}
