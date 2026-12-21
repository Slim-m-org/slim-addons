// Copied from the slim-addons module template (MIT licence). It stands in for the slim server while developing; it is not part of the page.
// The store half of the stand-in server: the same answers, limits and error names as the real one.
import { createHash } from 'node:crypto';

const MAX_VALUE = 2048;
const MAX_KEYS = 64;
const MAX_BYTES = 64 * 1024;
const PAGE = 50;
const PER_SECOND = 5;
const BURST = 40;
const KEY = /^[A-Za-z0-9._:/-]{1,64}$/;

const bytes = (text) => Buffer.byteLength(text);
const byKey = (a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.n - b.n);

export class StoreStandIn {
  constructor(shared) {
    this.shared = shared;
    this.rows = [];
    this.budgets = new Map();
    this.n = 0;
    this.version = Date.now();
    // For tests: how long an answer is held back.
    this.delayMs = 0;
  }

  limits() {
    return { shared: this.shared, max_value_bytes: MAX_VALUE, max_keys: MAX_KEYS, max_bytes: MAX_BYTES };
  }

  /** The answer to one request, or null for a frame the real server would not understand. */
  answer(who, msg) {
    if (!Number.isInteger(msg.id) || msg.id < 0) return null;
    const body = this.spend(who.user) ? this.run(who, msg) : { error: 'busy' };
    return { t: 'store', id: msg.id, ok: body.error === undefined, ...body };
  }

  /** For tests: puts a value in a member's own store without a socket. */
  seed(user, key, value) {
    this.rows = this.rows.filter((r) => !(r.user === user && !r.shared && r.key === key));
    this.rows.push({ user, name: user, shared: false, key, text: JSON.stringify(value), ver: ++this.version, n: ++this.n });
  }

  /** For tests: what a member's own store holds under `key`, or null. */
  peek(user, key) {
    const row = this.rows.find((r) => r.user === user && !r.shared && r.key === key);
    return row ? JSON.parse(row.text) : null;
  }

  /** The budget belongs to the member, so a new connection does not refill it. */
  spend(user) {
    const now = Date.now();
    const held = this.budgets.get(user) ?? { tokens: BURST, at: now };
    const tokens = Math.min(BURST, held.tokens + ((now - held.at) / 1000) * PER_SECOND);
    this.budgets.set(user, { tokens: tokens < 1 ? tokens : tokens - 1, at: now });
    return tokens >= 1;
  }

  run(who, msg) {
    const shared = msg.shared === true;
    if (shared && !this.shared) return { error: 'not_shared' };
    const mine = this.rows.filter((r) => r.user === who.user);
    if (msg.op === 'keys') return { keys: mine.filter((r) => r.shared === shared).sort(byKey).map((r) => r.key) };
    if (msg.op === 'list') return shared ? this.list(who, msg) : { error: 'bad_request' };
    if (!KEY.test(String(msg.key))) return { error: 'bad_key' };
    const row = mine.find((r) => r.shared === shared && r.key === msg.key);
    const held = { d: row ? JSON.parse(row.text) : null, ver: row?.ver ?? 0 };
    if (msg.op === 'get') return held;
    if (msg.op !== 'set' && msg.op !== 'delete') return { error: 'bad_request' };
    if (msg.op === 'set' && msg.d === undefined) return { error: 'bad_request' };
    const text = JSON.stringify(msg.d ?? null);
    if (msg.op === 'set' && bytes(text) > MAX_VALUE) return { error: 'too_big' };
    if (msg.ver != null && msg.ver !== held.ver) return { error: 'changed', ...held };
    if (msg.op === 'delete') {
      this.rows = this.rows.filter((r) => r !== row);
      return { ver: 0 };
    }
    const others = mine.filter((r) => r !== row);
    const size = others.reduce((n, r) => n + bytes(r.key) + bytes(r.text), bytes(msg.key) + bytes(text));
    if (others.length + 1 > MAX_KEYS || size > MAX_BYTES) return { error: 'full' };
    const ver = ++this.version;
    if (row) Object.assign(row, { text, ver, name: who.name });
    else this.rows.push({ user: who.user, name: who.name, shared, key: msg.key, text, ver, n: ++this.n });
    return { ver };
  }

  list(who, { key, prefix, after }) {
    if (key != null && prefix != null) return { error: 'bad_request' };
    const covers = (r) => (key != null ? r.key === key : r.key.startsWith(prefix ?? ''));
    const all = this.rows.filter((r) => r.shared && covers(r)).sort(byKey);
    const from = after == null ? 0 : all.findIndex((r) => `${r.n}:${r.key}` === after) + 1;
    const page = all.slice(from, from + PAGE);
    const last = page.at(-1);
    return {
      entries: page.map((r) => ({
        key: r.key, d: JSON.parse(r.text), ver: r.ver, name: r.name, mine: r.user === who.user,
        by: createHash('sha256').update(r.user).digest('hex'),
      })),
      next: last && from + PAGE < all.length ? `${last.n}:${last.key}` : null,
    };
  }
}
