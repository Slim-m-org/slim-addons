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

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const token = () => Array.from({ length: 6 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const sameGame = (meta) => meta?.eng === ENGINE_SAVE_VERSION && meta?.data === DATA_ID;
const kb = (n) => `${Math.max(1, Math.round(n / 1024))} KB`;

export const MISMATCH = 'This save was made with a different version of the game, so it cannot be loaded.';

export function createSaveStore(relay, { retryMs = RETRY_MS } = {}) {
  let sweeping = Promise.resolve();
  async function write(key, value, ver) {
    let last = { ok: false, error: 'offline' };
    for (let i = 0; i < RETRIES; i++) {
      last = await relay.storeWrite(key, value, ver);
      if (last.ok || last.error === 'changed' || last.error === 'full' || last.error === 'too_big') return last;
      await wait(retryMs);
    }
    return last;
  }

  async function dropPieces(tokenName, count) {
    for (let i = 0; i < count; i++) await relay.storeDelete(pieceKey(tokenName, i));
  }

  const limits = () => relay.storeLimits ?? {};
  const budget = () => limits().max_bytes ?? 65536;

  const api = {
    get available() {
      return relay.ready && relay.storeLimits !== null && (limits().max_value_bytes ?? 0) >= VALUE_BYTES;
    },

    /** Records the start of a level: where it is, the skill and what the player carries. Small, so it always fits. */
    async storeStart(entry) {
      if (!api.available) return { ok: false, reason: 'This server does not keep saved games.' };
      const done = await write(START_KEY, { v: 2, eng: ENGINE_SAVE_VERSION, data: DATA_ID, ...entry, at: Date.now() });
      return done.ok ? { ok: true } : { ok: false, reason: 'The server did not take your progress.' };
    },
    /** The level-start entry, `{ incompatible: true }` when it is from other game data, or null. */
    async readStart() {
      if (!api.available) return null;
      const held = await relay.storeRead(START_KEY);
      const d = held?.d;
      if (!d || d.v !== 2) return null;
      if (!sameGame(d)) return { incompatible: true, label: String(d.label ?? ''), at: Number(d.at) || 0 };
      const ok = Array.isArray(d.carry) && d.carry.every(Number.isInteger) && [d.skill, d.episode, d.map].every(Number.isInteger);
      return ok ? d : null;
    },

    /** `{ ok: true }` or `{ ok: false, reason }`. The earlier save stays whole until the meta is switched to the new one. */
    async storeManual(bytes, label, span = null) {
      if (!api.available) return { ok: false, reason: 'This server does not keep saved games.' };
      const current = await relay.storeRead(META_KEY);
      if (!current) return { ok: false, reason: 'The server did not answer.' };
      const oldCount = current.d?.v === 2 ? Number(current.d.n) || 0 : 0;
      const room = Math.floor((budget() - RESERVE - oldCount * PIECE_COST) / PIECE_COST);
      const alone = Math.floor((budget() - RESERVE) / PIECE_COST);
      const packed = await packSave(bytes, label, Math.min(room, 200), span);
      if (packed.tooBig) {
        const need = `${kb(packed.tooBig * 4 / 3)}`;
        if (oldCount && packed.tooBig / PIECE_BYTES <= alone) {
          return { ok: false, reason: `There is not room to keep your earlier save while writing this one (${need} against ${kb(budget() - RESERVE - oldCount * PIECE_COST)} free). Nothing was changed.` };
        }
        return { ok: false, reason: `This save is ${need}, more than the ${kb(budget() - RESERVE)} a person gets here. Nothing was saved.` };
      }
      const mine = token();
      for (let i = 0; i < packed.pieces.length; i++) {
        const done = await write(pieceKey(mine, i), packed.pieces[i]);
        if (!done.ok) {
          await dropPieces(mine, i + 1);
          return { ok: false, reason: done.error === 'full' ? 'The server has no room for this save next to your earlier one. Nothing was changed.' : 'The server did not take the save. Your earlier save is unchanged.' };
        }
      }
      const meta = { ...packed.meta, token: mine, at: Date.now(), eng: ENGINE_SAVE_VERSION, data: DATA_ID };
      const switched = await write(META_KEY, meta, current.ver);
      if (!switched.ok) {
        await dropPieces(mine, packed.pieces.length);
        return { ok: false, reason: switched.error === 'changed' ? 'Another copy of this game saved at the same moment, so this save was not kept. Try again.' : 'The server did not take the save. Your earlier save is unchanged.' };
      }
      // The old pieces are cleared behind the person's back: the new save is already the one that counts.
      sweeping = api.sweep(mine).catch(() => {});
      return { ok: true };
    },
    /** Resolves when the clearing of old pieces after the last save is over. */
    idle: () => sweeping,
    /** Deletes pieces that no meta points to, left by a save that was cut short. */
    async sweep(keep) {
      const keys = await relay.storeKeys();
      for (const key of keys ?? []) if (isPieceKey(key) && tokenOf(key) !== keep) await relay.storeDelete(key);
    },
    /** `{ label, at, incompatible }` for the save of your own, or null. */
    async describeManual() {
      if (!api.available) return null;
      const held = await relay.storeRead(META_KEY);
      const d = held?.d;
      if (d?.v !== 2) return null;
      return { label: String(d.label ?? ''), at: Number(d.at) || 0, incompatible: !sameGame(d) };
    },
    /** `{ bytes, label, at }`, `{ incompatible: true }`, or null when empty or not readable whole. */
    async readManual() {
      if (!api.available) return null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const held = await relay.storeRead(META_KEY);
        const meta = held?.d;
        if (meta?.v !== 2) return null;
        if (!sameGame(meta)) return { incompatible: true };
        if (!(meta.n >= 1 && meta.n <= 200) || typeof meta.token !== 'string') return null;
        const pieces = [];
        for (let i = 0; i < meta.n; i++) pieces.push((await relay.storeRead(pieceKey(meta.token, i)))?.d ?? null);
        const bytes = await unpackSave(meta, pieces);
        if (bytes) return { bytes, label: String(meta.label ?? ''), at: Number(meta.at) || 0, span: meta.span };
      }
      return null;
    },
  };
  return api;
}
