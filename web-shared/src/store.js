/**
 * Keeps data on the Space's server from a module's page, over the socket the page already has.
 * A module in this repository imports it; one outside copies it. See slim-m's docs/modules/web-app-storage.md.
 *
 * Every call returns a promise that rejects with a StoreError whose `code` is one of the server's
 * error names, or `unavailable` when there is no store or the connection is gone.
 */

const ANSWER_MS = 10000;
const UPDATE_TRIES = 5;

export class StoreError extends Error {
  constructor(code, answer = {}) {
    super(`store: ${code}`);
    this.name = 'StoreError';
    this.code = code;
    this.value = answer.d ?? null;
    this.version = answer.ver ?? 0;
  }
}

/** `send` takes one frame as an object and puts it on the socket as JSON. */
export function createStore(send) {
  const waiting = new Map();
  let limits = null;
  let nextId = 1;

  function settle(id) {
    const held = waiting.get(id);
    if (!held) return null;
    waiting.delete(id);
    clearTimeout(held.timer);
    return held;
  }

  function ask(request) {
    if (!limits) return Promise.reject(new StoreError('unavailable'));
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => settle(id)?.reject(new StoreError('unavailable')), ANSWER_MS);
      waiting.set(id, { resolve, reject, timer });
      try {
        send({ t: 'store', id, ...request });
      } catch {
        settle(id)?.reject(new StoreError('unavailable'));
      }
    });
  }

  /** A frame over the socket's own limit closes the connection, so a big value never leaves the page. */
  function refuseOversize(value) {
    const size = new TextEncoder().encode(JSON.stringify(value)).length;
    if (limits && size > limits.max_value_bytes) throw new StoreError('too_big');
  }

  function half(shared) {
    const call = (op, rest = {}) => ask({ op, ...(shared ? { shared } : {}), ...rest });
    const at = (version) => (version === undefined ? {} : { ver: version });
    return {
      /** What is under `key`: `{value, version}`, with null and 0 when there is nothing. */
      async get(key) {
        const a = await call('get', { key });
        return { value: a.d, version: a.ver };
      },
      /** Writes `value` and returns its version. With `version`, only if nothing has written since. */
      async set(key, value, { version } = {}) {
        refuseOversize(value ?? null);
        return (await call('set', { key, d: value ?? null, ...at(version) })).ver;
      },
      async delete(key, { version } = {}) {
        await call('delete', { key, ...at(version) });
      },
      /** Your own member's keys. */
      async keys() {
        return (await call('keys')).keys;
      },
      /** Reads, calls `change(old)` and writes what it returns, again if another window got there first. */
      async update(key, change) {
        let held = await this.get(key);
        for (let tries = 1; ; tries++) {
          const value = change(held.value);
          try {
            return { value, version: await this.set(key, value, { version: held.version }) };
          } catch (e) {
            if (e.code !== 'changed' || tries === UPDATE_TRIES) throw e;
            held = { value: e.value, version: e.version };
          }
        }
      },
    };
  }

  const shared = {
    ...half(true),
    /** Everyone's entries under one `key`, or every key starting with `prefix`, up to `max` of them. */
    async list({ key, prefix, max = 500 } = {}) {
      const found = [];
      let after;
      do {
        const a = await ask({ op: 'list', shared: true, key, prefix, after });
        for (const e of a.entries) {
          found.push({ key: e.key, value: e.d, version: e.ver, name: e.name, by: e.by, mine: e.mine });
        }
        after = a.next ?? undefined;
      } while (after && found.length < max);
      return found.slice(0, max);
    },
  };

  return {
    ...half(false),
    shared,
    /** The server's limits once `welcome` has arrived, or null when it has no store. */
    get limits() {
      return limits;
    },
    /** Give it every frame the socket receives, parsed. True when the frame was the store's. */
    receive(frame) {
      if (frame?.t === 'welcome') limits = frame.store ?? null;
      if (frame?.t !== 'store') return false;
      const held = settle(frame.id);
      if (held && frame.ok) held.resolve(frame);
      else if (held) held.reject(new StoreError(frame.error ?? 'failed', frame));
      return true;
    },
    /** Call when the socket closes, so nothing waits for an answer that will not come. */
    closed() {
      limits = null;
      for (const id of waiting.keys()) settle(id)?.reject(new StoreError('unavailable'));
    },
  };
}
