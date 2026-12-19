import { botAct } from '../src/rules/bot.ts';
import type { Act } from '../src/rules/game.ts';
import { recoverTable, Saver, type SharedLike } from '../src/save.ts';
import { Session } from '../src/session.ts';

// Several pages and one store, wired the way the relay does it, with a clock the test moves.
export class Room {
  now = 0;
  sent = 0;
  hostId = '';
  delay = 0;
  noStore = false;
  readonly pages = new Map<string, Session>();
  readonly names = new Map<string, string>();
  readonly members = new Map<string, string>();
  store = new Map<string, unknown>();

  shared(by: string): SharedLike {
    const s = this.store;
    const wait = (): Promise<void> => (this.delay ? new Promise((r) => setTimeout(r, this.delay)) : Promise.resolve());
    const key = (k: string): string => k.slice(k.indexOf('|') + 1);
    return {
      set: async (k, v) => { await wait(); s.set(`${by}|${k}`, structuredClone(v)); },
      delete: async (k) => { await wait(); s.delete(`${by}|${k}`); },
      keys: async () => [...s.keys()].filter((k) => k.startsWith(`${by}|`)).map(key),
      list: async (o) => {
        await wait();
        return [...s.entries()].filter(([k]) => key(k).startsWith(o.prefix ?? ''))
          .map(([k, value]) => ({ key: key(k), value, name: k.split('|')[0], by: k.split('|')[0], mine: k.startsWith(`${by}|`) }))
          .sort((a, b) => (a.key < b.key ? -1 : 1)).slice(0, o.max ?? 1e9);
      },
    };
  }

  peers(): Array<{ id: string; name: string; member?: string }> {
    return [...this.pages.keys()].map((id) => ({ id, name: this.names.get(id) ?? id, ...(this.members.has(id) ? { member: this.members.get(id) } : {}) }));
  }

  join(id: string, name: string, member = '', takesHost = false): Session {
    this.hostId ||= id;
    const seed = id.charCodeAt(0) * 977;
    let x = seed;
    const s = new Session({
      transport: { send: (to, j) => this.route(id, to, j) },
      clock: () => this.now,
      rnd: () => (x = (x * 16807) % 2147483647) / 2147483647,
      recover: (tid) => (this.noStore ? Promise.resolve(null) : recoverTable(this.shared(member || id), tid)),
    });
    this.pages.set(id, s);
    this.names.set(id, name);
    if (member) this.members.set(id, member);
    if (takesHost) this.hostId = id;
    s.onWelcome({ you: id, host: this.hostId, peers: this.peers() });
    for (const [p, o] of this.pages) if (p !== id) o.onJoin({ id, name, ...(member ? { member } : {}) });
    if (takesHost) for (const [p, o] of this.pages) if (p !== id) o.onHost(id);
    return s;
  }

  private route(from: string, to: string, json: string): boolean {
    const d: unknown = JSON.parse(json);
    this.sent++;
    const targets = to === 'all' ? [...this.pages.keys()].filter((k) => k !== from) : [to === 'host' ? this.hostId : to];
    for (const t of targets) if (t !== from) this.pages.get(t)?.onMsg(from, structuredClone(d));
    return true;
  }

  host(id: string): void {
    this.hostId = id;
    for (const o of this.pages.values()) o.onHost(id);
  }

  leave(id: string, next = ''): void {
    this.pages.delete(id);
    for (const o of this.pages.values()) o.onLeave(id);
    if (next) this.host(next);
  }

  tick(ms: number, step = 100): void {
    for (let i = 0; i < ms; i += step) {
      this.now += step;
      for (const o of this.pages.values()) o.tick();
    }
  }

  async save(h: Session, by: string, at = this.now): Promise<void> {
    await new Saver(() => this.shared(by), () => at).flush(h.table!);
  }
}

export const wait = (ms = 20): Promise<void> => new Promise((r) => setTimeout(r, ms));

export function two(rounds = 4, ma = '', mb = ''): { r: Room; a: Session; b: Session } {
  const r = new Room();
  const a = r.join('a', 'Ada', ma);
  const b = r.join('b', 'Ben', mb);
  a.lobbyDo((t) => { t.rounds = rounds; });
  a.startGame();
  a.act({ t: 'k', s: 0, i: 0 });
  b.act({ t: 'k', s: 1, i: 0 });
  return { r, a, b };
}

// Plays n bot moves on the host's table, through the page that owns each seat when there is one.
export function some(h: Session, pages: Session[], n: number): void {
  for (let i = 0; i < n; i++) {
    const g = h.table?.g;
    if (!g?.pend || g.phase === 'over') return;
    const a = botAct(g, g.pend.seat, { rnd: () => 0.5, skill: 1 });
    const p = pages.find((x) => x.seat === g.pend?.seat);
    if (p) p.act(a);
    else (h.table as unknown as { move(by: number, a: Act): string | null }).move(g.pend.seat, a);
  }
}

export const state = (s: Session): { v: number | null; phase: string | null; seat: number; ended: string } =>
  ({ v: s.view?.v ?? null, phase: s.view?.phase ?? null, seat: s.seat, ended: s.ended });
