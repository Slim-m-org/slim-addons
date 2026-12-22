// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
// The page's one network connection: the module relay's WebSocket (decision 0149 in slim-m).
// Frames are JSON text of at most 4096 bytes. Everything here works with no relay at all, as a page on its own.

const MAX_FRAME = 4096;
const RETRY_MS = 1000;
const SEAT_KEPT_MS = 28000;
const ANSWER_MS = 10000;
// A loaded page can miss the relay's hello window; the ticket outlives it, so the first socket may be redone.
const FIRST_TRIES = 3;
const FIRST_WINDOW_MS = 100000;

const ENDINGS = {
  replaced: 'This is open in another window.',
  room_full: 'The room is full.',
  removed: 'You no longer have access to this.',
  module_off: 'This app was turned off or updated.',
};

/** The socket address from the page's own address, only when it is on the same server the page came from. */
export function socketAddress(hash, host) {
  const text = new URLSearchParams(hash.replace(/^#/, '')).get('s');
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.host !== host || !/^wss?:$/.test(url.protocol)) return null;
    return `${url.protocol}//${url.host}${url.pathname}`;
  } catch {
    return null;
  }
}

export function frameText(frame) {
  const text = JSON.stringify(frame);
  if (new TextEncoder().encode(text).length > MAX_FRAME) throw new Error('frame too large');
  return text;
}

/**
 * `on` has `welcome`, `frame(f)`, `end(sentence)` and `drop()`. The returned object is usable at once:
 * calls before the welcome wait for it, and calls with no relay answer as if the relay had no such feature.
 */
export function openRelay({ hash, host, WebSocketImpl = globalThis.WebSocket, on }) {
  const address = socketAddress(hash, host);
  const ticket = new URLSearchParams(hash.replace(/^#/, '')).get('t');
  const asked = new Map();
  let socket = null;
  let resume = null;
  let droppedAt = 0;
  let over = false;
  let nextId = 1;
  let limits = null;
  let welcomed = false;
  let everWelcomed = false;
  let tries = 1;
  const startedAt = Date.now();
  /** @type {{ ticket?: string, resume?: string }} */
  let opening = { ticket };

  const api = {
    /** Counts the connections that have been welcomed, so a reader can tell a fresh one from the one it knew. */
    epoch: 0,
    get available() {
      return Boolean(address);
    },
    get ready() {
      return welcomed && socket?.readyState === 1;
    },
    get storeLimits() {
      return limits;
    },
    send(frame) {
      if (!api.ready) return false;
      socket.send(frameText(frame));
      return true;
    },
    peer: null,
    isHost: false,
    peers: [],
  };

  const settle = (id) => {
    const held = asked.get(id);
    if (held) {
      asked.delete(id);
      clearTimeout(held.timer);
    }
    return held;
  };

  const REPLY = { load: 'saved', save: 'stored' };

  function ask(frame) {
    if (!api.ready) return Promise.resolve(null);
    return new Promise((resolve) => {
      const id = nextId++;
      const timer = setTimeout(() => settle(id)?.resolve(null), ANSWER_MS);
      asked.set(id, { resolve, timer, reply: REPLY[frame.t] ?? null });
      try {
        socket.send(frameText(frame.t === 'store' ? { ...frame, id } : frame));
      } catch {
        settle(id)?.resolve(null);
      }
    });
  }

  /** The one value the relay keeps for this person, or null. A relay from before this existed never answers. */
  api.load = () => ask({ t: 'load' }).then((f) => (f ? (f.d ?? null) : null));
  /** `{ ok: true, d }` when the relay answered, `d` being null for nothing saved, and `{ ok: false }` when it did not. */
  api.loadState = () => ask({ t: 'load' }).then((f) => (f ? { ok: true, d: f.d ?? null } : { ok: false }));
  api.save = (d) => ask({ t: 'save', d }).then((f) => f?.ok === true);

  const storeCall = (op, extra) => (limits ? ask({ t: 'store', op, ...extra }) : Promise.resolve(null));
  api.storeGet = (key) => storeCall('get', { key }).then((a) => (a?.ok ? (a.d ?? null) : null));
  api.storeSet = (key, d) => storeCall('set', { key, d }).then((a) => a?.ok === true);
  /** The value and its version (0 for no value), or `{ error }` with the server's word, `offline` when it did not answer. */
  api.storeRead = (key) => storeCall('get', { key }).then((a) => (a?.ok ? { d: a.d ?? null, ver: a.ver ?? 0 } : { error: a?.error ?? 'offline' }));
  /** `ver` makes the write happen only if the value is still at that version; `error` is the server's word when it is refused. */
  api.storeWrite = (key, d, ver) => storeCall('set', { key, d, ...(ver === undefined ? {} : { ver }) }).then((a) => (a ? { ok: a.ok === true, error: a.error ?? null } : { ok: false, error: 'offline' }));
  api.storeKeys = () => storeCall('keys', {}).then((a) => (a?.ok ? (a.keys ?? []) : null));
  api.storeDelete = (key) => storeCall('delete', { key }).then((a) => a?.ok === true);

  function receive(frame) {
    if (frame.t === 'welcome') {
      welcomed = true;
      everWelcomed = true;
      api.epoch++;
      droppedAt = 0;
      resume = frame.resume;
      limits = frame.store ?? null;
      api.peer = frame.you;
      api.peers = frame.peers ?? [];
      api.isHost = frame.host === frame.you;
    } else if (frame.t === 'host') api.isHost = frame.id === api.peer;
    else if (frame.t === 'join') api.peers = [...api.peers.filter((p) => p.id !== frame.peer.id), frame.peer];
    else if (frame.t === 'leave') api.peers = api.peers.filter((p) => p.id !== frame.id);

    if (frame.t === 'store') {
      const held = settle(frame.id);
      if (held) held.resolve(frame);
      return;
    }
    for (const [id, held] of asked) {
      if (held.reply === frame.t) {
        settle(id);
        held.resolve(frame);
        break;
      }
    }
    on.frame?.(frame);
    if (frame.t === 'welcome') on.welcome?.(frame);
  }

  function open() {
    const ws = new WebSocketImpl(address);
    socket = ws;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: 1, ...opening }));
    ws.onmessage = ({ data }) => {
      let frame;
      try {
        frame = JSON.parse(data);
      } catch {
        return;
      }
      if (frame?.t === 'bye') {
        if (!everWelcomed && frame.reason === 'too_slow') {
          ws.close();
          return;
        }
        over = true;
        on.end?.(ENDINGS[frame.reason] ?? 'The connection was lost. Close this and open it again.');
        return;
      }
      if (frame && typeof frame === 'object') receive(frame);
    };
    ws.onclose = () => {
      welcomed = false;
      for (const id of [...asked.keys()]) settle(id)?.resolve(null);
      if (over) return;
      if (!everWelcomed && tries < FIRST_TRIES && Date.now() - startedAt <= FIRST_WINDOW_MS) {
        tries++;
        setTimeout(open, RETRY_MS);
        return;
      }
      on.drop?.();
      droppedAt ||= Date.now();
      if (!resume || Date.now() - droppedAt > SEAT_KEPT_MS) {
        over = true;
        on.end?.('The connection was lost. Close this and open it again.');
        return;
      }
      opening = { resume };
      setTimeout(open, RETRY_MS);
    };
  }

  if (address && ticket) open();
  api.close = () => {
    over = true;
    socket?.close();
  };
  return api;
}
