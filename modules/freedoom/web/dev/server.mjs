// Copied from the slim-addons module template (MIT licence). It stands in for the slim server while developing; it is not part of the page.
// A local stand-in for the slim server's module web-app routes (decision 0149), for developing and testing the page.
// It serves app.html under the exact page policy and implements the realtime socket without any dependency.
// Usage: node dev/server.mjs [--port 8787] [--app dist/app.html] [--max 12] [--no-shared]
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StoreStandIn } from './store.mjs';

const MAX_FRAME = 4096;
const RESUME_MS = 30000;
const HOST_DROP_MS = 3000;
const TICKET_MS = 120000;

export function startServer(opts = {}) {
  const here = dirname(fileURLToPath(import.meta.url));
  const appPath = resolve(opts.app ?? resolve(here, '../dist/app.html'));
  const maxPlayers = opts.max ?? 12;
  const hostDropMs = opts.hostDropMs ?? HOST_DROP_MS;
  const moduleId = opts.module ?? 'my-module';
  const tickets = new Map();
  const rooms = new Map();
  // What each user's page saved; `saves: false` behaves like a server from before saves existed.
  const saves = opts.saves === false ? null : new Map();
  // The key-value store; `store: false` behaves like a server from before it existed.
  const store = opts.store === false ? null : new StoreStandIn(opts.shared !== false);
  const stats = { rateKicks: 0, sizeKicks: 0, msgsRelayed: 0, bytesRelayed: 0, peakIn: 0, peakOut: 0, maxFrameIn: 0, maxFrameOut: 0, peakBytesOut: 0 };
  const windows = new WeakMap();
  // Per-peer messages and bytes in the current second; the peaks are what the real relay's limits are measured against.
  function meter(peer, dir, bytes) {
    const now = Math.floor(Date.now() / 1000);
    let w = windows.get(peer);
    if (!w || w.sec !== now) {
      w = { sec: now, in: 0, out: 0, bytesOut: 0 };
      windows.set(peer, w);
    }
    if (dir === 'in') {
      w.in++;
      stats.peakIn = Math.max(stats.peakIn, w.in);
      stats.maxFrameIn = Math.max(stats.maxFrameIn, bytes);
    } else {
      w.out++;
      w.bytesOut += bytes;
      stats.peakOut = Math.max(stats.peakOut, w.out);
      stats.peakBytesOut = Math.max(stats.peakBytesOut, w.bytesOut);
      stats.maxFrameOut = Math.max(stats.maxFrameOut, bytes);
    }
  }
  const sockets = new Set();

  const sha = () => createHash('sha256').update(readFileSync(appPath)).digest('hex');
  const token = () => randomBytes(16).toString('hex');

  function room(key) {
    let r = rooms.get(key);
    if (!r) {
      r = { key, id: token().slice(0, 12), peers: new Map(), hostId: '', seq: 0 };
      rooms.set(key, r);
    }
    return r;
  }

  const connected = (r) => [...r.peers.values()].filter((p) => p.conn);

  function frameOut(text) {
    const payload = Buffer.from(text);
    const n = payload.length;
    let head;
    if (n < 126) head = Buffer.from([0x81, n]);
    else if (n < 65536) head = Buffer.from([0x81, 126, n >> 8, n & 255]);
    else {
      head = Buffer.alloc(10);
      head[0] = 0x81;
      head[1] = 127;
      head.writeBigUInt64BE(BigInt(n), 2);
    }
    return Buffer.concat([head, payload]);
  }

  function sendTo(p, obj) {
    const c = p.conn;
    if (!c || c.socket.destroyed) return;
    c.pending++;
    if (c.pending > 256) {
      bye(p, 'too_slow');
      return;
    }
    c.socket.write(frameOut(typeof obj === 'string' ? obj : JSON.stringify(obj)), () => {
      c.pending--;
    });
  }

  function bye(p, reason) {
    const c = p.conn;
    if (!c) return;
    p.conn = null;
    try {
      c.socket.write(frameOut(JSON.stringify({ t: 'bye', reason })));
      c.socket.write(Buffer.from([0x88, 2, 0x03, 0xe8]));
      c.socket.end();
    } catch {
      c.socket.destroy();
    }
    removePeer(p);
  }

  function broadcast(r, obj, except) {
    for (const p of connected(r)) if (p !== except) sendTo(p, obj);
  }

  // The longest-present live peer that has not yielded; yielded ones only when nobody else is left.
  function pickHost(r, except) {
    const live = connected(r).filter((x) => x !== except).sort((a, b) => a.joined - b.joined);
    const next = live.find((x) => !x.yielded) ?? live[0];
    if (!next) return;
    r.hostId = next.id;
    broadcast(r, { t: 'host', id: next.id });
  }

  // A live host that yielded is relieved as soon as a live peer that has not is there.
  function relieve(r) {
    const host = r.peers.get(r.hostId);
    if (host?.conn && host.yielded && connected(r).some((x) => !x.yielded)) pickHost(r);
  }

  function removePeer(p) {
    const r = p.room;
    if (!r.peers.delete(p.id)) return;
    clearTimeout(p.dropTimer);
    clearTimeout(p.hostTimer);
    broadcast(r, { t: 'leave', id: p.id });
    if (r.hostId === p.id) pickHost(r);
    if (r.hostId === p.id) r.hostId = '';
    if (r.peers.size === 0) rooms.delete(r.key);
  }

  function dropPeer(p) {
    p.conn = null;
    const r = p.room;
    if (r.hostId === p.id) {
      p.hostTimer = setTimeout(() => {
        if (!p.conn && r.hostId === p.id) pickHost(r, p);
      }, hostDropMs);
    }
    p.dropTimer = setTimeout(() => removePeer(p), RESUME_MS);
  }

  // `member` stays the same for one person at every visit, as the real relay's does; `id` never does.
  const named = (p) => ({ id: p.id, name: p.name, member: createHash('sha256').update(`member:${p.user}`).digest('hex') });

  function welcome(p) {
    const r = p.room;
    sendTo(p, {
      t: 'welcome', v: 1, you: p.id, host: r.hostId, room: r.id, max_players: maxPlayers,
      peers: [...r.peers.values()].map(named), resume: p.resume,
      ...(store ? { store: store.limits() } : {}),
    });
  }

  function hello(conn, msg) {
    if (msg.t !== 'hello' || msg.v !== 1) return conn.fail('bad_ticket');
    if (typeof msg.resume === 'string') {
      for (const r of rooms.values()) {
        const p = [...r.peers.values()].find((x) => x.resume === msg.resume && !x.conn);
        if (p) {
          clearTimeout(p.dropTimer);
          clearTimeout(p.hostTimer);
          p.conn = conn;
          conn.peer = p;
          if (!r.hostId) r.hostId = p.id;
          welcome(p);
          return;
        }
      }
      return conn.fail('bad_ticket');
    }
    const key = createHash('sha256').update(String(msg.ticket)).digest('hex');
    const t = tickets.get(key);
    tickets.delete(key);
    if (!t || t.expires < Date.now()) return conn.fail('bad_ticket');
    const r = room(t.room);
    for (const old of [...r.peers.values()]) if (old.user === t.user) {
      if (old.conn) bye(old, 'replaced');
      else removePeer(old);
    }
    if (r.peers.size >= maxPlayers) return conn.fail('room_full');
    const p = { id: token().slice(0, 10), user: t.user, name: t.name, room: r, conn, joined: ++r.seq, resume: token(), dropTimer: null, hostTimer: null, yielded: false };
    conn.peer = p;
    r.peers.set(p.id, p);
    if (!r.hostId || !r.peers.has(r.hostId)) r.hostId = p.id;
    welcome(p);
    broadcast(r, { t: 'join', peer: named(p) }, p);
    relieve(r);
  }

  function onText(conn, text) {
    conn.lastSeen = Date.now();
    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      return;
    }
    if (typeof msg !== 'object' || msg === null) return;
    if (!conn.peer) return hello(conn, msg);
    const p = conn.peer;
    const now = Date.now();
    conn.tokens = Math.min(120, conn.tokens + ((now - conn.refill) / 1000) * 60);
    conn.refill = now;
    if (conn.tokens < 1) {
      stats.rateKicks++;
      return bye(p, 'too_fast');
    }
    conn.tokens--;
    conn.count++;
    meter(p, 'in', text.length);
    if (msg.t === 'ping') return sendTo(p, { t: 'pong', n: msg.n });
    if (msg.t === 'yield') {
      p.yielded = msg.off !== true;
      relieve(p.room);
      return;
    }
    if (saves && msg.t === 'load') return sendTo(p, { t: 'saved', d: saves.get(p.user) ?? null });
    if (saves && msg.t === 'save') {
      const ok = JSON.stringify(msg.d ?? null).length <= 2048;
      if (ok) saves.set(p.user, msg.d ?? null);
      return sendTo(p, { t: 'stored', ok });
    }
    if (store && msg.t === 'store') {
      const answer = store.answer(p, msg);
      if (answer) store.delayMs > 0 ? setTimeout(() => sendTo(p, answer), store.delayMs) : sendTo(p, answer);
      return;
    }
    if (msg.t !== 'send') return;
    const r = p.room;
    const out = `{"t":"msg","from":${JSON.stringify(p.id)},"d":${JSON.stringify(msg.d)}}`;
    let targets = [];
    if (msg.to === 'all') targets = connected(r).filter((x) => x !== p);
    else if (msg.to === 'host') targets = connected(r).filter((x) => x.id === r.hostId);
    else if (typeof msg.to === 'string') targets = connected(r).filter((x) => x.id === msg.to);
    for (const x of targets) {
      stats.msgsRelayed++;
      stats.bytesRelayed += out.length;
      meter(x, 'out', out.length);
      sendTo(x, out);
    }
  }

  function onConn(req, socket) {
    const key = req.headers['sec-websocket-key'];
    if (!key) return socket.destroy();
    const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    sockets.add(socket);
    const conn = {
      socket, peer: null, pending: 0, tokens: 120, refill: Date.now(), count: 0, lastSeen: Date.now(),
      fail(reason) {
        socket.write(frameOut(JSON.stringify({ t: 'bye', reason })));
        socket.end();
      },
    };
    const helloTimer = setTimeout(() => !conn.peer && conn.fail('bad_ticket'), 10000);
    const pinger = setInterval(() => {
      if (Date.now() - conn.lastSeen > 45000) return socket.destroy();
      socket.write(Buffer.from([0x89, 0]));
    }, 20000);
    let buf = Buffer.alloc(0);
    let frag = null;
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      for (;;) {
        if (buf.length < 2) return;
        const fin = (buf[0] & 0x80) !== 0;
        const op = buf[0] & 0x0f;
        let len = buf[1] & 0x7f;
        let off = 2;
        if (len === 126) {
          if (buf.length < 4) return;
          len = buf.readUInt16BE(2);
          off = 4;
        } else if (len === 127) {
          if (buf.length < 10) return;
          len = Number(buf.readBigUInt64BE(2));
          off = 10;
        }
        if (len > MAX_FRAME) {
          stats.sizeKicks++;
          socket.write(Buffer.from([0x88, 2, 0x03, 0xf1]));
          return socket.destroy();
        }
        const masked = (buf[1] & 0x80) !== 0;
        const need = off + (masked ? 4 : 0) + len;
        if (buf.length < need) return;
        let payload = buf.subarray(off + (masked ? 4 : 0), need);
        if (masked) {
          const mask = buf.subarray(off, off + 4);
          payload = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
        }
        buf = buf.subarray(need);
        if (op === 0x8) return socket.end();
        if (op === 0x9) socket.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload]));
        else if (op === 0x1 || op === 0x0) {
          frag = op === 0x1 ? payload : Buffer.concat([frag ?? Buffer.alloc(0), payload]);
          if (fin) {
            onText(conn, frag.toString('utf8'));
            frag = null;
          }
        } else if (op === 0xa) conn.lastSeen = Date.now();
      }
    });
    const gone = () => {
      clearTimeout(helloTimer);
      clearInterval(pinger);
      sockets.delete(socket);
      const p = conn.peer;
      if (p && p.conn === conn) dropPeer(p);
    };
    socket.on('close', gone);
    socket.on('error', () => socket.destroy());
  }

  function pageHeaders(req) {
    const host = req.headers.host ?? '';
    if (!/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(host)) return null;
    return {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `sandbox allow-scripts allow-pointer-lock; default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; worker-src blob:; connect-src ws://${host}; form-action 'none'; base-uri 'none'; webrtc 'block'`,
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), display-capture=(), usb=(), serial=(), hid=(), payment=(), clipboard-read=()',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'public, max-age=31536000, immutable',
    };
  }

  function makeSession(roomKey, user, name, host) {
    const ticket = token();
    tickets.set(createHash('sha256').update(ticket).digest('hex'), { room: roomKey, user, name, expires: Date.now() + TICKET_MS });
    return {
      page_path: `/web-apps/${moduleId}/${sha()}`, socket_path: '/web-apps/socket', ticket, expires_at_ms: Date.now() + TICKET_MS,
      url: `http://${host}/web-apps/${moduleId}/${sha()}#t=${ticket}&s=${encodeURIComponent(`ws://${host}/web-apps/socket`)}&theme=dark`,
    };
  }

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
    const path = url.pathname;
    if (path === `/web-apps/${moduleId}/${sha()}`) {
      const headers = pageHeaders(req);
      if (!headers) {
        res.writeHead(400).end();
        return;
      }
      res.writeHead(200, headers).end(readFileSync(appPath));
      return;
    }
    if (path === '/sessions') {
      const body = makeSession(url.searchParams.get('room') ?? 'room', url.searchParams.get('user') ?? token(), url.searchParams.get('name') ?? 'Player', req.headers.host);
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
      return;
    }
    if (path === '/launch') {
      const s = makeSession(url.searchParams.get('room') ?? 'room', url.searchParams.get('user') ?? token(), url.searchParams.get('name') ?? 'Player', req.headers.host);
      res.writeHead(302, { Location: s.url }).end();
      return;
    }
    if (path === '/admin/stats') {
      const out = { ...stats, rooms: [...rooms.values()].map((r) => ({ key: r.key, host: r.hostId, peers: [...r.peers.values()].map((p) => ({ id: p.id, name: p.name, connected: !!p.conn, count: p.conn?.count ?? 0 })) })) };
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(out));
      return;
    }
    const admin = /^\/admin\/(bye|drop)$/.exec(path);
    if (admin) {
      const user = url.searchParams.get('user');
      let hit = 0;
      for (const r of rooms.values()) for (const p of r.peers.values()) {
        if (p.user === user && p.conn) {
          hit++;
          if (admin[1] === 'bye') bye(p, url.searchParams.get('reason') ?? 'removed');
          else p.conn.socket.destroy();
        }
      }
      res.writeHead(200).end(String(hit));
      return;
    }
    res.writeHead(404).end('not found');
  });
  server.on('upgrade', (req, socket) => {
    if (new URL(req.url ?? '/', 'http://x').pathname !== '/web-apps/socket') return socket.destroy();
    onConn(req, socket);
  });
  return {
    server,
    stats,
    rooms,
    store,
    listen: (port = 0) => new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server.address().port))),
    close: () => {
      for (const s of sockets) s.destroy();
      for (const r of rooms.values()) for (const p of r.peers.values()) { clearTimeout(p.dropTimer); clearTimeout(p.hostTimer); }
      return new Promise((ok) => {
        server.close(ok);
        // A browser can leave a connection open that never sends a request, and close() would wait for it for ever.
        server.closeAllConnections();
      });
    },
  };
}

export async function runFromArgs(defaults = {}) {
  const a = process.argv.slice(2);
  const get = (n, d) => (a.includes(n) ? a[a.indexOf(n) + 1] : d);
  const srv = startServer({ ...defaults, app: get('--app', defaults.app), max: Number(get('--max', 12)), shared: !a.includes('--no-shared') });
  const port = await srv.listen(Number(get('--port', 8787)));
  console.log(`dev server on http://127.0.0.1:${port}  (open /launch?room=a&user=u1&name=Ada)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await runFromArgs();
