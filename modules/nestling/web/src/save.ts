import { MAX_SAVES, RULES_VERSION, SAVE_AFTER_MS, SAVE_CHUNK } from './consts.ts';
import { cleanName } from './util.ts';
import { cut } from '../../../../web-shared/src/util.ts';
import { chunkLog, parseLog, type Entry } from './rules/codec.ts';
import { replay, type Config } from './rules/game.ts';
import { LEVELS, type Level } from './rules/hardbot.ts';
import type { Settings, Table } from './table.ts';

interface Entries { key: string; value: unknown; name: string; by: string; mine: boolean }
export interface SharedLike {
  set(key: string, value: unknown): Promise<unknown>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
  list(o: { prefix?: string; max?: number }): Promise<Entries[]>;
}

// A table's save: its first roster, the moves so far, who has sat at it, and how it was set up.
export interface SaveMeta {
  tid: string;
  seed: number;
  rounds: number;
  roster: Array<[string, number, string]>;
  v: number;
  round: number;
  at: number;
  rv: number;
  who: string[];
  o: [number, number, number];
  done: boolean;
  moved: boolean;
  from: string;
}
export interface SavedTable { meta: SaveMeta; by: string; host: string; mine: boolean }
export interface Loaded { v: number; cfg: Config; log: Entry[]; settings: Settings; tid: string; done: boolean }

const keyOf = (tid: string, part: string): string => `t:${tid}:${part}`;
const MOVED_V = 1e9;
const MAX_MOVED = 20;

function cleanMeta(v: unknown): SaveMeta | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.tid !== 'string' || !/^[a-z0-9]{4,12}$/.test(o.tid)) return null;
  if (!Number.isInteger(o.seed) || !Number.isInteger(o.rounds) || !Number.isInteger(o.v) || !Number.isInteger(o.round)) return null;
  if (!Array.isArray(o.roster) || o.roster.length < 2 || o.roster.length > 5) return null;
  const roster: Array<[string, number, string]> = [];
  for (const r of o.roster) {
    if (!Array.isArray(r) || typeof r[0] !== 'string') return null;
    roster.push([cleanName(r[0]), r[1] ? 1 : 0, typeof r[2] === 'string' ? cut(r[2], 40) : '']);
  }
  const rounds = o.rounds as number;
  if (rounds < 1 || rounds > 6) return null;
  const who = Array.isArray(o.who) ? o.who.filter((x): x is string => typeof x === 'string').slice(0, 10).map((x) => cut(x, 40)) : [];
  const set = Array.isArray(o.o) && o.o.length === 3 ? o.o : [1, 1, 1];
  return {
    tid: o.tid, seed: o.seed as number, rounds, roster, v: o.v as number, round: o.round as number, at: Number(o.at) || 0,
    rv: Number.isInteger(o.rv) ? (o.rv as number) : 0, who, o: [set[0] ? 1 : 0, Number(set[1]) || 0, set[2] ? 1 : 0],
    done: o.done === 1, moved: o.moved === 1, from: typeof o.from === 'string' ? cut(o.from, 12) : '',
  };
}

function metaValue(m: SaveMeta): Record<string, unknown> {
  return { tid: m.tid, seed: m.seed, rounds: m.rounds, roster: m.roster, v: m.v, round: m.round, at: m.at, rv: m.rv, who: m.who, o: m.o, ...(m.done ? { done: 1 } : {}), ...(m.moved ? { moved: 1 } : {}), ...(m.from ? { from: m.from } : {}) };
}

const sameTable = (a: SavedTable, b: SavedTable): boolean => a.meta.tid === b.meta.tid;
const newer = (a: SavedTable, b: SavedTable): boolean => a.meta.v > b.meta.v || (a.meta.v === b.meta.v && a.meta.at > b.meta.at);

// Keeps the table's seed and move list in the shared store, so any member can pick it up again.
export class Saver {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private written = new Map<string, string>();
  private pruned = new Set<string>();
  private busy = false;
  private again = false;

  constructor(private readonly store: () => SharedLike | null, private readonly now: () => number) {}

  changed(t: Table): void {
    if (!t.g || !t.cfg || !this.store()) return;
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush(t);
    }, SAVE_AFTER_MS);
  }

  // Writes now, for a page that is about to be hidden or closed.
  flushNow(t: Table | null): void {
    if (!t) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    void this.flush(t);
  }

  async flush(t: Table): Promise<void> {
    const s = this.store();
    if (!s || !t.g || !t.cfg) return;
    if (this.busy) {
      this.again = true;
      return;
    }
    this.busy = true;
    try {
      await this.write(s, t);
    } catch {
      this.written.clear();
    } finally {
      this.busy = false;
      if (this.again) {
        this.again = false;
        this.changed(t);
      }
    }
  }

  private metaOf(t: Table): SaveMeta {
    const cfg = t.cfg!;
    const o = t.settings();
    return {
      tid: t.tid, seed: cfg.seed, rounds: cfg.rounds, roster: cfg.roster.map((r) => [r.name, r.bot ? 1 : 0, r.uid ?? '']), v: t.g!.v, round: t.g!.round, at: this.now(), rv: RULES_VERSION,
      who: t.seats.filter((x) => !x.bot).map((x) => x.uid || x.name), o: [o.autopilot ? 1 : 0, Math.max(0, LEVELS.indexOf(o.level)), o.swap ? 1 : 0],
      done: t.g!.phase === 'over', moved: false, from: t.from,
    };
  }

  private async write(s: SharedLike, t: Table): Promise<void> {
    const meta = this.metaOf(t);
    const chunks = chunkLog(t.log, SAVE_CHUNK);
    if (meta.from && !this.pruned.has(`moved:${t.tid}`)) {
      this.pruned.add(`moved:${t.tid}`);
      await this.markMoved(s, meta);
    }
    for (let i = 0; i < chunks.length; i++) {
      const key = keyOf(t.tid, `l${i}`);
      if (this.written.get(key) !== chunks[i]) {
        await s.set(key, chunks[i]);
        this.written.set(key, chunks[i]);
      }
    }
    for (const k of [...this.written.keys()]) {
      const n = Number(k.split(':l')[1]);
      if (k.includes(':l') && n >= chunks.length) {
        await s.delete(k);
        this.written.delete(k);
      }
    }
    await s.set(keyOf(t.tid, 'm'), metaValue(meta));
    if (!this.pruned.has(t.tid)) {
      this.pruned.add(t.tid);
      await this.prune(s, t.tid);
    }
  }

  // The table this one was picked up from is replaced by a marker the list respects, whoever saved it.
  private async markMoved(s: SharedLike, meta: SaveMeta): Promise<void> {
    for (const k of (await s.keys()).filter((x) => x.startsWith(`t:${meta.from}:l`))) await s.delete(k);
    await s.set(keyOf(meta.from, 'm'), metaValue({ ...meta, tid: meta.from, v: MOVED_V, moved: true, done: false, from: '' }));
  }

  // Keeps the member's newest saves and a bounded number of markers; the table being written is never dropped.
  private async prune(s: SharedLike, keep: string): Promise<void> {
    const mine = (await ownTables(s)).sort((a, b) => b.meta.at - a.meta.at);
    const live = mine.filter((x) => !x.meta.moved && !x.meta.done);
    for (const old of live.slice(MAX_SAVES)) if (old.meta.tid !== keep) await this.drop(old.meta.tid);
    for (const old of mine.filter((x) => x.meta.done && x.meta.tid !== keep)) await this.drop(old.meta.tid);
    for (const old of mine.filter((x) => x.meta.moved).slice(MAX_MOVED)) await this.drop(old.meta.tid);
  }

  // Removes one saved table of this member.
  async drop(tid: string): Promise<void> {
    const s = this.store();
    if (!s) return;
    for (const k of (await s.keys()).filter((x) => x.startsWith(`t:${tid}:`))) await s.delete(k);
    for (const k of [...this.written.keys()]) if (k.startsWith(`t:${tid}:`)) this.written.delete(k);
  }
}

// The member's own saves, found by their own keys so a crowded Space cannot push them off the list.
async function ownTables(s: SharedLike): Promise<SavedTable[]> {
  const out: SavedTable[] = [];
  for (const key of (await s.keys()).filter((k) => /^t:[a-z0-9]{4,12}:m$/.test(k))) {
    for (const e of await s.list({ prefix: key, max: 3 })) {
      const meta = e.key === key && e.mine ? cleanMeta(e.value) : null;
      if (meta && key === keyOf(meta.tid, 'm')) out.push({ meta, by: e.by, host: e.name, mine: true });
    }
  }
  return out;
}

export async function listSaves(s: SharedLike): Promise<SavedTable[]> {
  const found = await s.list({ prefix: 't:', max: 200 });
  const all: SavedTable[] = [];
  for (const e of found) {
    if (!e.key.endsWith(':m')) continue;
    const meta = cleanMeta(e.value);
    if (meta && e.key === keyOf(meta.tid, 'm')) all.push({ meta, by: e.by, host: e.name, mine: e.mine });
  }
  const seen = new Set(all.filter((x) => x.mine).map((x) => x.meta.tid));
  if ((await s.keys()).some((k) => /^t:[a-z0-9]{4,12}:m$/.test(k) && !seen.has(k.split(':')[1]))) all.push(...(await ownTables(s)).filter((x) => !seen.has(x.meta.tid)));
  const fresh = all.filter((x) => !all.some((y) => y !== x && sameTable(x, y) && newer(y, x)));
  return fresh.filter((x) => !x.meta.moved && !x.meta.done).sort((a, b) => b.meta.at - a.meta.at);
}

// Only people who sat at a table may pick it up again.
export function sat(s: SavedTable, uid: string, name: string): boolean {
  if (s.mine) return true;
  return uid ? s.meta.who.includes(uid) : s.meta.who.includes(name);
}

// A save is trusted only when its moves replay to the move count it claims, under the same rules.
export async function loadSave(s: SharedLike, saved: SavedTable): Promise<Loaded | null> {
  if (saved.meta.rv !== RULES_VERSION) return null;
  const found = await s.list({ prefix: keyOf(saved.meta.tid, 'l'), max: 40 });
  const chunks = found
    .filter((e) => e.by === saved.by && typeof e.value === 'string')
    .sort((a, b) => Number(a.key.split(':l')[1]) - Number(b.key.split(':l')[1]))
    .map((e) => e.value as string);
  const log = parseLog(chunks);
  if (!log) return null;
  const cfg: Config = { seed: saved.meta.seed, roster: saved.meta.roster.map(([name, bot, uid]) => ({ name, bot: bot === 1, uid })), rounds: saved.meta.rounds };
  try {
    if (replay(cfg, log).v !== saved.meta.v) return null;
  } catch {
    return null;
  }
  const [auto, lvl, swap] = saved.meta.o;
  const settings: Settings = { autopilot: auto === 1, level: (LEVELS[lvl] ?? 'normal') as Level, swap: swap === 1 };
  return { v: saved.meta.v, cfg, log, settings, tid: saved.meta.tid, done: saved.meta.done };
}

// Finds the freshest save of one table, whoever wrote it, so a new host can take the table over.
export async function recoverTable(s: SharedLike, tid: string): Promise<Loaded | null> {
  const found = await s.list({ prefix: keyOf(tid, 'm'), max: 20 });
  let best: SavedTable | null = null;
  for (const e of found) {
    const meta = e.key === keyOf(tid, 'm') ? cleanMeta(e.value) : null;
    if (meta && !meta.moved && (!best || meta.v > best.meta.v)) best = { meta, by: e.by, host: e.name, mine: e.mine };
  }
  return best ? loadSave(s, best) : null;
}
