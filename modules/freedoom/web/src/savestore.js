// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Keeps what a person saved in the relay's per-person store: a small level-start entry, and one save of their own cut into pieces.
// Every write of this page goes through one queue, one request at a time.

import { DATA_ID, ENGINE_SAVE_VERSION, META_KEY, PIECE_BYTES, START_KEY, isPieceKey, packSave, pieceKey, tokenOf, unpackSave } from './saves.js';

const RETRIES = 3;
const RETRY_MS = 1300;
const VALUE_BYTES = 2048;
// What one piece takes from the store's byte budget: its text, quotes and key.
const PIECE_COST = Math.ceil(PIECE_BYTES / 3) * 4 + 2 + 14;
const RESERVE = 2400;
const MAX_PIECES = 200;
// A piece no meta names is only taken for a leftover after this page has seen it unnamed this long, by its own clock.
const STRAY_AFTER_MS = 60000;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (n) => 'abcdefghijklmnopqrstuvwxyz0123456789'[n % 36]).join('');
const sameGame = (meta) => meta?.eng === ENGINE_SAVE_VERSION && meta?.data === DATA_ID;
const kb = (n) => `${Math.max(1, Math.round(n / 1024))} KB`;
const transient = (error) => error === 'busy' || error === 'offline';
const depth = (e) => e.episode * 100 + e.map;
const metaToken = (d) => (d?.v === 2 && typeof d.token === 'string' ? d.token : null);

export const MISMATCH = 'This save was made with a different version of the game, so it cannot be loaded.';
export const OFFLINE = 'Not connected to the server right now.';
export const NO_STORE = 'This server does not keep saved games.';
const LATER = 'The server did not answer, so your progress was not kept yet.';

export function createSaveStore(relay, { retryMs = RETRY_MS, pause = wait, clock = () => Date.now() } = {}) {
  let queue = Promise.resolve();
  /** The level start the page wants kept, until the server has taken it or a newer one replaces it. */
  let wanted = null;
  /** The connection (welcome) on which the stored entry was last read. */
  let readOn = null;
  /** True while the running game began without knowing what is stored, so a stored entry that is further stays. */
  let guarded = false;
  /** Tokens known to be leftovers: ones this page replaced or gave up on. */
  const garbage = new Set();
  /** When this page first saw each unnamed token, by its own clock. */
  const firstSeen = new Map();

  /** Runs `job` after every earlier write of this page; the queue never stops on an error. */
  function enqueue(job) {
    const run = queue.then(job).catch(() => ({ ok: false, reason: 'The save did not work. Try again.' }));
    queue = run.then(() => {});
    return run;
  }

  async function read(key) {
    let last = { error: 'offline' };
    for (let i = 0; i < RETRIES; i++) {
      last = await relay.storeRead(key);
      if (!last.error || !transient(last.error)) return last;
      await pause(retryMs);
    }
    return last;
  }

  async function write(key, value, ver) {
    let last = { ok: false, error: 'offline' };
    for (let i = 0; i < RETRIES; i++) {
      last = await relay.storeWrite(key, value, ver);
      if (last.ok || !transient(last.error)) return last;
      await pause(retryMs);
    }
    return last;
  }

  async function remove(key) {
    for (let i = 0; i < RETRIES; i++) {
      if (await relay.storeDelete(key)) return true;
      await pause(retryMs);
    }
    return false;
  }

  /** The keys of the store, or null when the server stays silent. */
  async function keys() {
    for (let i = 0; i < RETRIES; i++) {
      const found = await relay.storeKeys();
      if (found) return found;
      await pause(retryMs);
    }
    return null;
  }

  const limits = () => relay.storeLimits ?? {};
  const budget = () => limits().max_bytes ?? 65536;
  const connection = () => relay.epoch ?? 0;

  /** Deletes the pieces that no meta names and that are known leftovers or have stayed unnamed for a minute. */
  async function sweepStrays() {
    const meta = await read(META_KEY);
    const listed = await keys();
    if (meta.error || !listed) return;
    const named = metaToken(meta.d);
    const byToken = new Map();
    for (const key of listed) if (isPieceKey(key)) byToken.set(tokenOf(key), [...(byToken.get(tokenOf(key)) ?? []), key]);
    for (const name of [...firstSeen.keys()]) if (!byToken.has(name) || name === named) firstSeen.delete(name);
    for (const [name, own] of byToken) {
      if (name === named) continue;
      if (!firstSeen.has(name)) firstSeen.set(name, clock());
      if (!garbage.has(name) && clock() - firstSeen.get(name) < STRAY_AFTER_MS) continue;
      let all = true;
      for (const key of own) all = (await remove(key)) && all;
      if (all) {
        firstSeen.delete(name);
        garbage.delete(name);
      }
    }
  }

  /** Makes sure every piece of the save is in the store, writing back the ones a sweep took. */
  async function piecesComplete(mine, packed) {
    for (let round = 0; round < 3; round++) {
      const listed = await keys();
      if (!listed) return false;
      const there = new Set(listed);
      const missing = packed.pieces.map((_, i) => i).filter((i) => !there.has(pieceKey(mine, i)));
      if (!missing.length) return true;
      for (const i of missing) if (!(await write(pieceKey(mine, i), packed.pieces[i])).ok) return false;
    }
    return false;
  }

  async function giveUp(mine, count) {
    garbage.add(mine);
    for (let i = 0; i < count; i++) await remove(pieceKey(mine, i));
  }

  async function saveJob(bytes, label, span) {
    const current = await read(META_KEY);
    if (current.error) return { ok: false, reason: 'The server did not answer, so nothing was saved. Try again.' };
    await sweepStrays();
    const old = metaToken(current.d);
    const oldCount = old ? Number(current.d.n) || 0 : 0;
    const free = budget() - RESERVE - oldCount * PIECE_COST;
    const packed = await packSave(bytes, label, Math.min(Math.floor(free / PIECE_COST), MAX_PIECES), span);
    if (packed.tooBig) {
      const needed = Math.ceil(packed.tooBig / PIECE_BYTES) * PIECE_COST;
      const text = oldCount ? `only ${kb(Math.max(free, 0))} is free beside your earlier save. Nothing was saved; delete your earlier save to make room.` : `a person gets ${kb(budget() - RESERVE)} here. Nothing was saved.`;
      return { ok: false, reason: `This save needs ${kb(needed)} and ${text}` };
    }
    const mine = newToken();
    for (let i = 0; i < packed.pieces.length; i++) {
      let done = await write(pieceKey(mine, i), packed.pieces[i]);
      if (!done.ok && done.error === 'full') {
        await sweepStrays();
        done = await write(pieceKey(mine, i), packed.pieces[i]);
      }
      if (!done.ok) {
        const leftovers = [...firstSeen.keys()].some((name) => name !== mine);
        await giveUp(mine, i + 1);
        if (done.error === 'full' && leftovers) return { ok: false, reason: 'Parts of an interrupted save still take up the room. Nothing was changed. Try again in a minute.' };
        return { ok: false, reason: done.error === 'full' ? 'The server has no room for this save next to your earlier one. Nothing was changed.' : 'The server did not take the save. Your earlier save is unchanged.' };
      }
    }
    if (!(await piecesComplete(mine, packed))) {
      await giveUp(mine, packed.pieces.length);
      return { ok: false, reason: 'The server did not keep every part of the save. Your earlier save is unchanged.' };
    }
    const meta = { ...packed.meta, token: mine, at: Date.now(), eng: ENGINE_SAVE_VERSION, data: DATA_ID };
    const switched = await write(META_KEY, meta, current.ver);
    let landed = switched.ok;
    if (!landed && (switched.error === 'changed' || transient(switched.error))) {
      // An answer can be lost after the write went through, so look before throwing anything away.
      const again = await read(META_KEY);
      if (again.error) return { ok: false, reason: 'The server stopped answering while saving. Check your saved game before trying again.' };
      landed = metaToken(again.d) === mine;
    }
    if (!landed) {
      await giveUp(mine, packed.pieces.length);
      return { ok: false, reason: switched.error === 'changed' ? 'Another copy of this game saved at the same moment, so this save was not kept. Try again.' : 'The server did not take the save. Your earlier save is unchanged.' };
    }
    // Another copy's sweep may have run between the check and the switch, so the parts are checked once more now they are named.
    if (!(await piecesComplete(mine, packed))) return { ok: false, reason: 'The save was made but some of it could not be confirmed. Check your saved game.' };
    if (old) garbage.add(old);
    void enqueue(sweepStrays);
    return { ok: true };
  }

  async function deleteJob() {
    const current = await read(META_KEY);
    if (current.error) return { ok: false, reason: 'The server did not answer, so nothing was deleted. Try again.' };
    const old = metaToken(current.d);
    if (current.d && !(await remove(META_KEY))) return { ok: false, reason: 'The server did not delete your earlier save. Nothing was changed.' };
    if (old) garbage.add(old);
    await sweepStrays();
    return { ok: true };
  }

  /** Writes `entry` if it is still the newest wanted; a newer one that arrives meanwhile replaces it. */
  async function startJob(entry) {
    if (wanted !== entry) return { ok: false, superseded: true };
    if (!api.available) return { ok: false, reason: api.unavailable };
    if (guarded || readOn !== connection()) {
      const held = await api.readStart();
      if (held?.unknown) return { ok: false, reason: LATER };
      if (guarded && held && !held.incompatible && depth(held) > depth(entry)) {
        if (wanted === entry) wanted = null;
        return { ok: false, kept: held, reason: `Continue stays at ${held.label}, which is further.` };
      }
      guarded = false;
    }
    for (let i = 0; i < RETRIES; i++) {
      if (wanted !== entry) return { ok: false, superseded: true };
      const done = await relay.storeWrite(START_KEY, { v: 2, eng: ENGINE_SAVE_VERSION, data: DATA_ID, ...entry, at: Date.now() });
      if (done.ok) {
        if (wanted === entry) wanted = null;
        return { ok: true };
      }
      if (!transient(done.error)) {
        if (wanted === entry) wanted = null;
        return { ok: false, reason: 'The server did not take your progress.' };
      }
      await pause(retryMs);
    }
    return wanted === entry ? { ok: false, reason: LATER } : { ok: false, superseded: true };
  }

  const api = {
    get available() {
      return relay.ready && relay.storeLimits !== null && (limits().max_value_bytes ?? 0) >= VALUE_BYTES;
    },
    /** Why there is nothing to talk to: the connection is down, or the server has no store. Null when there is. */
    get unavailable() {
      if (api.available) return null;
      return relay.ready ? NO_STORE : OFFLINE;
    },

    /** Called when a game begins; `true` when what is stored could not be checked first, so that it is not replaced by less. */
    guardStored(on) {
      guarded = on;
    },
    /** Records the start of a level: where it is, the skill and what the player carries. Small, so it always fits. */
    storeStart(entry) {
      if (!api.available) {
        if (!relay.ready) wanted = entry;
        return Promise.resolve({ ok: false, reason: api.unavailable });
      }
      wanted = entry;
      return enqueue(() => startJob(entry));
    },
    /** Writes the level start that is still wanted after a failure, if there is one: `{ ok, entry }`, or null. */
    flushUnsent() {
      const entry = wanted;
      if (!entry || !api.available) return Promise.resolve(null);
      return enqueue(() => startJob(entry)).then((result) => ({ ...result, entry }));
    },
    get hasUnsent() {
      return wanted !== null;
    },
    /** The level-start entry, `{ incompatible: true }` for other game data, `{ unknown: true }` when it could not be checked, or null. */
    async readStart() {
      if (!api.available) return api.unavailable === OFFLINE ? { unknown: true } : null;
      const on = connection();
      const held = await read(START_KEY);
      if (held.error) return { unknown: true };
      readOn = on;
      const d = held.d;
      if (!d || d.v !== 2) return null;
      if (!sameGame(d)) return { incompatible: true, label: String(d.label ?? ''), at: Number(d.at) || 0 };
      const ok = Array.isArray(d.carry) && d.carry.every(Number.isInteger) && [d.skill, d.episode, d.map].every(Number.isInteger);
      return ok ? d : null;
    },

    /** `{ ok: true }` or `{ ok: false, reason }`. The earlier save stays whole until the meta is switched to the new one. */
    storeManual(bytes, label, span = null) {
      if (!api.available) return Promise.resolve({ ok: false, reason: api.unavailable });
      return enqueue(() => saveJob(bytes, label, span));
    },
    /** Removes the save of your own: the meta first, so there is never a meta without its pieces. */
    deleteManual() {
      if (!api.available) return Promise.resolve({ ok: false, reason: api.unavailable });
      return enqueue(deleteJob);
    },
    /** Resolves when every write queued so far, sweeps included, is over. */
    idle: () => queue,
    /** `{ label, at, incompatible }` for the save of your own, `{ unknown: true }` when it could not be checked, or null. */
    async describeManual() {
      if (!api.available) return api.unavailable === OFFLINE ? { unknown: true } : null;
      const held = await read(META_KEY);
      if (held.error) return { unknown: true };
      const d = held.d;
      if (d?.v !== 2) return null;
      return { label: String(d.label ?? ''), at: Number(d.at) || 0, incompatible: !sameGame(d) };
    },
    /** `{ bytes, label, at }`, `{ incompatible: true }`, `{ unknown: true }` when it could not be read, or null when there is none. */
    async readManual() {
      if (!api.available) return api.unavailable === OFFLINE ? { unknown: true } : null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const held = await read(META_KEY);
        if (held.error) return { unknown: true };
        const meta = held.d;
        if (meta?.v !== 2) return null;
        if (!sameGame(meta)) return { incompatible: true };
        if (!(meta.n >= 1 && meta.n <= MAX_PIECES) || typeof meta.token !== 'string') return null;
        const pieces = [];
        for (let i = 0; i < meta.n; i++) {
          const piece = await read(pieceKey(meta.token, i));
          if (piece.error && transient(piece.error)) return { unknown: true };
          pieces.push(piece.d ?? null);
        }
        const bytes = await unpackSave(meta, pieces);
        if (bytes) return { bytes, label: String(meta.label ?? ''), at: Number(meta.at) || 0, span: meta.span };
      }
      return null;
    },
  };
  return api;
}
