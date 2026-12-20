// SPDX-License-Identifier: GPL-2.0-or-later
// Keeps savegames in the relay's per-person store, a few small pieces each, and puts them back together.

import { MAX_PIECES, SLOTS, metaKey, packSave, pieceKey, unpackSave } from './saves.js';

const SLOT_NAMES = [SLOTS.auto, SLOTS.manual];
const RETRIES = 3;
const RETRY_MS = 1300;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createSaveStore(relay) {
  async function write(key, value) {
    for (let i = 0; i < RETRIES; i++) {
      if (await relay.storeSet(key, value)) return true;
      await wait(RETRY_MS);
    }
    return false;
  }

  return {
    get available() {
      return relay.ready && relay.storeLimits !== null;
    },
    /** `{ ok: true }` or `{ ok: false, reason }`; the old save stays whole until the new one has been written. */
    async store(slot, bytes, label) {
      const name = SLOT_NAMES[slot];
      if (!this.available) return { ok: false, reason: 'This server does not keep saved games.' };
      const packed = await packSave(bytes, label);
      if (packed.tooBig) return { ok: false, reason: 'This save is too large for the space a person gets.' };
      for (let i = 0; i < packed.pieces.length; i++) {
        if (!(await write(pieceKey(name, i), packed.pieces[i]))) return { ok: false, reason: 'The server did not take the save.' };
      }
      if (!(await write(metaKey(name), { ...packed.meta, at: Date.now() }))) return { ok: false, reason: 'The server did not take the save.' };
      for (let i = packed.pieces.length; i < MAX_PIECES; i++) {
        if (!(await relay.storeGet(pieceKey(name, i)))) break;
        await relay.storeDelete(pieceKey(name, i));
      }
      return { ok: true };
    },
    async describe(slot) {
      if (!this.available) return null;
      const meta = await relay.storeGet(metaKey(SLOT_NAMES[slot]));
      return meta?.v === 1 ? { label: String(meta.label ?? ''), at: Number(meta.at) || 0 } : null;
    },
    /** The saved bytes, or null when the slot is empty or does not read back whole. */
    async read(slot) {
      if (!this.available) return null;
      const name = SLOT_NAMES[slot];
      const meta = await relay.storeGet(metaKey(name));
      if (meta?.v !== 1 || !(meta.n >= 1 && meta.n <= MAX_PIECES)) return null;
      const pieces = [];
      for (let i = 0; i < meta.n; i++) pieces.push(await relay.storeGet(pieceKey(name, i)));
      const bytes = await unpackSave(meta, pieces);
      return bytes ? { bytes, label: String(meta.label ?? ''), at: Number(meta.at) || 0 } : null;
    },
  };
}
