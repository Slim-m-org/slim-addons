// SPDX-License-Identifier: GPL-2.0-or-later
// The server's per-member store for tests: its real limits and request budget, on a clock the test owns, with answers that get lost and connections that get cut.
import { StoreStandIn } from '../../dev/store.mjs';

/** `ms` is how long every request and every wait takes on the test's clock. */
export function storeRig({ ms = 150, user = 'u1' } = {}) {
  const realNow = Date.now;
  let now = 1_800_000_000_000;
  Date.now = () => now;
  const store = new StoreStandIn(false);
  const calls = [];
  const seen = { busy: 0, writesAtOnce: 0 };
  let writing = 0;
  /** @type {Array<(call: { n: number, op: string, key?: string }) => ('lose' | 'cut' | undefined)>} */
  const faults = [];

  const connect = ({ ready = true, limits = store.limits(), ms: own = ms } = {}) => {
    const send = async (op, extra) => {
      const writes = op === 'set' || op === 'delete';
      if (writes) seen.writesAtOnce = Math.max(seen.writesAtOnce, ++writing);
      try {
        return await sendOne(op, extra);
      } finally {
        if (writes) writing--;
      }
    };
    const sendOne = async (op, extra) => {
      await null;
      now += own;
      const call = { n: calls.length, op, key: extra.key };
      calls.push(call);
      const fault = faults.map((f) => f(call)).find(Boolean);
      if (fault === 'cut') return null;
      const answer = store.answer({ user, name: 'Ada' }, { t: 'store', id: call.n, op, ...extra });
      if (answer?.error === 'busy') seen.busy++;
      return fault === 'lose' ? null : answer;
    };
    return {
      ready,
      storeLimits: ready ? limits : null,
      storeRead: (key) => send('get', { key }).then((a) => (a?.ok ? { d: a.d ?? null, ver: a.ver ?? 0 } : { error: a?.error ?? 'offline' })),
      storeWrite: (key, d, ver) => send('set', { key, d, ...(ver === undefined ? {} : { ver }) }).then((a) => (a ? { ok: a.ok, error: a.error ?? null } : { ok: false, error: 'offline' })),
      storeDelete: (key) => send('delete', { key }).then((a) => a?.ok === true),
      storeKeys: () => send('keys', {}).then((a) => (a?.ok ? a.keys : null)),
    };
  };

  return {
    store,
    calls,
    seen,
    connect,
    /** Options for createSaveStore: waits are spent on the test's clock. */
    options: { retryMs: 1300, pause: async (wait) => void (now += wait) },
    fault: (f) => faults.push(f),
    clearFaults: () => faults.splice(0),
    advance: (wait) => void (now += wait),
    pieceKeys: () => store.rows.filter((r) => r.key.startsWith('m.')).map((r) => r.key),
    close: () => void (Date.now = realNow),
  };
}

let seed = 12345;
/** Bytes that do not compress, so a save of a known size takes a known number of pieces. */
export const noise = (n) => Uint8Array.from({ length: n }, () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >> 16) & 255);
