// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// Keeps what a person saved in the relay's per-person store: a small level-start entry, and one save of their own cut into pieces.

import { DATA_ID, ENGINE_SAVE_VERSION, META_KEY, PIECE_BYTES, START_KEY, isPieceKey, packSave, pieceKey, tokenOf, unpackSave } from './saves.js';

const RETRIES = 3;
const RETRY_MS = 1300;
const VALUE_BYTES = 2048;
// What one piece takes from the store's byte budget: its text, quotes and key.
const PIECE_COST = Math.ceil(PIECE_BYTES / 3) * 4 + 2 + 14;
const RESERVE = 2400;
// Pieces of another copy of the game this young may still be on their way to a meta, so they are left alone.
const STRAY_AFTER_MS = 60000;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const newToken = () => Date.now().toString(36).padStart(9, '0') + Array.from({ length: 3 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const ageOf = (name) => (/^[0-9a-z]{9}/.test(name) ? Date.now() - parseInt(name.slice(0, 9), 36) : Infinity);
const sameGame = (meta) => meta?.eng === ENGINE_SAVE_VERSION && meta?.data === DATA_ID;
const kb = (n) => `${Math.max(1, Math.round(n / 1024))} KB`;
const transient = (error) => error === 'busy' || error === 'offline';

export const MISMATCH = 'This save was made with a different version of the game, so it cannot be loaded.';
export const OFFLINE = 'Not connected to the server right now.';
export const NO_STORE = 'This server does not keep saved games.';

export function createSaveStore(relay, { retryMs = RETRY_MS, pause = wait } = {}) {
  let sweeping = Promise.resolve();
  /** The newest level-start entry the server has not taken yet. */
  let unsent = null;
  /** Every token this page wrote pieces under: its own leftovers can be cleared at once. */
  const written = new Set();

  /** A read that asks again when the server is busy or silent; `{ error }` when it stays so. */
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

  async function dropPieces(tokenName, count) {
    for (let i = 0; i < count; i++) await remove(pieceKey(tokenName, i));
  }

  /** Deletes the pieces no meta names, except the tokens in `keep` and, with `onlyOld`, other copies' young ones. */
  async function sweepExcept(keep, onlyOld = false) {
    const keepSet = new Set([keep].flat().filter(Boolean));
    const keys = await relay.storeKeys();
    for (const key of keys ?? []) {
      if (!isPieceKey(key)) continue;
      const name = tokenOf(key);
      const young = onlyOld && !written.has(name) && ageOf(name) < STRAY_AFTER_MS;
      if (!keepSet.has(name) && !young) await remove(key);
    }
  }

  const limits = () => relay.storeLimits ?? {};
  const budget = () => limits().max_bytes ?? 65536;
  const metaToken = (d) => (d?.v === 2 && typeof d.token === 'string' ? d.token : null);

  const api = {
    get available() {
      return relay.ready && relay.storeLimits !== null && (limits().max_value_bytes ?? 0) >= VALUE_BYTES;
    },
    /** Why there is nothing to talk to: the connection is down, or the server has no store. Null when there is. */
    get unavailable() {
      if (api.available) return null;
      return relay.ready ? NO_STORE : OFFLINE;
    },

    /** Records the start of a level: where it is, the skill and what the player carries. Small, so it always fits. */
    async storeStart(entry) {
      if (!api.available) {
        if (!relay.ready) unsent = entry;
        return { ok: false, reason: api.unavailable };
      }
      const done = await write(START_KEY, { v: 2, eng: ENGINE_SAVE_VERSION, data: DATA_ID, ...entry, at: Date.now() });
      if (done.ok) {
        if (unsent === entry) unsent = null;
        return { ok: true };
      }
      if (transient(done.error)) unsent = entry;
      return { ok: false, reason: transient(done.error) ? 'The server did not answer, so your progress was not kept yet.' : 'The server did not take your progress.' };
    },
    /** Writes the level-start entry that could not be sent earlier, if there is one: `{ ok, entry }`, or null. */
    async flushUnsent() {
      const entry = unsent;
      if (!entry || !api.available) return null;
      unsent = null;
      const result = await api.storeStart(entry);
      return { ...result, entry };
    },
    get hasUnsent() {
      return unsent !== null;
    },
    /** The level-start entry, `{ incompatible: true }` for other game data, `{ unknown: true }` when it could not be checked, or null. */
    async readStart() {
      if (!api.available) return api.unavailable === OFFLINE ? { unknown: true } : null;
      const held = await read(START_KEY);
      if (held.error) return { unknown: true };
      const d = held.d;
      if (!d || d.v !== 2) return null;
      if (!sameGame(d)) return { incompatible: true, label: String(d.label ?? ''), at: Number(d.at) || 0 };
      const ok = Array.isArray(d.carry) && d.carry.every(Number.isInteger) && [d.skill, d.episode, d.map].every(Number.isInteger);
      return ok ? d : null;
    },

    /**
     * `{ ok: true }` or `{ ok: false, reason }`; `needsReplace` says the save fits only once the earlier one is gone.
     * The earlier save stays whole until the meta is switched to the new one.
     */
    async storeManual(bytes, label, span = null, { replace = false } = {}) {
      if (!api.available) return { ok: false, reason: api.unavailable };
      const current = await read(META_KEY);
      if (current.error) return { ok: false, reason: 'The server did not answer, so nothing was saved. Try again.' };
      const keepToken = metaToken(current.d);
      await sweepExcept(keepToken, true);
      const oldCount = keepToken ? Number(current.d.n) || 0 : 0;
      const free = budget() - RESERVE - oldCount * PIECE_COST;
      const packed = await packSave(bytes, label, Math.min(Math.floor(free / PIECE_COST), 200), span);
      if (packed.tooBig) {
        const needed = Math.ceil(packed.tooBig / PIECE_BYTES) * PIECE_COST;
        const aloneFree = budget() - RESERVE;
        if (!oldCount || needed > aloneFree) return { ok: false, reason: `This save needs ${kb(needed)}, more than the ${kb(aloneFree)} a person gets here. Nothing was saved.` };
        if (!replace) return { ok: false, needsReplace: true, reason: `This save needs ${kb(needed)} and only ${kb(free)} is free beside your earlier save, so it can only be kept by replacing the earlier one.` };
        const gone = await api.deleteManual();
        if (!gone.ok) return gone;
        return api.storeManual(bytes, label, span);
      }
      return writePacked(packed, current, keepToken);
    },

    /** Removes the save of your own: the meta first, so there is never a meta without its pieces. */
    async deleteManual() {
      if (!api.available) return { ok: false, reason: api.unavailable };
      if (!(await remove(META_KEY))) return { ok: false, reason: 'The server did not delete your earlier save. Nothing was changed.' };
      await sweepExcept(null);
      return { ok: true };
    },
    /** Resolves when the clearing of old pieces after the last save is over. */
    idle: () => sweeping,
    /** Deletes pieces that no meta points to, left by a save that was cut short. */
    sweep: (keep) => sweepExcept(keep),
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
        if (!(meta.n >= 1 && meta.n <= 200) || typeof meta.token !== 'string') return null;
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

  /** Writes the pieces, then switches the meta to them. */
  async function writePacked(packed, current, keepToken) {
    const mine = newToken();
    written.add(mine);
    for (let i = 0; i < packed.pieces.length; i++) {
      let done = await write(pieceKey(mine, i), packed.pieces[i]);
      if (!done.ok && done.error === 'full') {
        await sweepExcept([keepToken, mine], true);
        done = await write(pieceKey(mine, i), packed.pieces[i]);
      }
      if (!done.ok) {
        await dropPieces(mine, i + 1);
        return { ok: false, reason: done.error === 'full' ? 'The server has no room for this save next to your earlier one. Nothing was changed.' : 'The server did not take the save. Your earlier save is unchanged.' };
      }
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
      await dropPieces(mine, packed.pieces.length);
      return { ok: false, reason: switched.error === 'changed' ? 'Another copy of this game saved at the same moment, so this save was not kept. Try again.' : 'The server did not take the save. Your earlier save is unchanged.' };
    }
    // The old pieces are cleared behind the person's back: the new save is already the one that counts.
    sweeping = sweepExcept(mine).catch(() => {});
    return { ok: true };
  }

  return api;
}
