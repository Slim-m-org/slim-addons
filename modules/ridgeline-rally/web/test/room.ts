import { Session, type Fx } from '../src/session.ts';

// A stand-in for the relay: delivers frames between sessions with the host handoff the real one does.
export class Room {
  now = 0;
  hostId = '';
  readonly sessions = new Map<string, Session>();
  readonly names = new Map<string, string>();
  // Pages the browser has suspended: they neither receive nor run until thawed.
  readonly frozen = new Set<string>();
  private queue: Array<{ at: number; to: string; from: string; d: unknown }> = [];
  latencyMs = 40;
  sent = 0;
  biggest = 0;

  add(id: string, name: string, fx: Fx = {}): Session {
    const s = new Session({
      send: (to, dJson) => {
        this.sent++;
        this.biggest = Math.max(this.biggest, dJson.length);
        const d = JSON.parse(dJson) as unknown;
        const targets = to === 'all' ? [...this.sessions.keys()].filter((k) => k !== id) : to === 'host' ? [this.hostId] : [to];
        for (const t of targets) if (t !== id) this.queue.push({ at: this.now + this.latencyMs, to: t, from: id, d });
        return true;
      },
    }, fx, () => this.now);
    if (!this.hostId) this.hostId = id;
    this.sessions.set(id, s);
    this.names.set(id, name);
    const peers = [...this.names].map(([pid, n]) => ({ id: pid, name: n }));
    for (const [oid, o] of this.sessions) if (oid !== id) o.onJoin({ id, name });
    s.onWelcome({ you: id, host: this.hostId, peers, maxPlayers: 8 });
    return s;
  }

  remove(id: string): void {
    this.sessions.delete(id);
    this.names.delete(id);
    for (const o of this.sessions.values()) o.onLeave(id);
    if (this.hostId === id) {
      this.hostId = [...this.sessions.keys()][0] ?? '';
      for (const o of this.sessions.values()) o.onHost(this.hostId);
    }
  }

  // The relay giving the host role to another page, as it does when the host is hidden or gone.
  giveHost(id: string): void {
    this.hostId = id;
    for (const [oid, o] of this.sessions) if (!this.frozen.has(oid)) o.onHost(id);
  }

  tick(dt = 1 / 30): void {
    this.now += dt * 1000;
    const due = this.queue.filter((m) => m.at <= this.now);
    this.queue = this.queue.filter((m) => m.at > this.now);
    for (const m of due) if (!this.frozen.has(m.to)) this.sessions.get(m.to)?.onMsg(m.from, m.d);
    for (const [id, s] of this.sessions) if (!this.frozen.has(id)) s.update(dt);
  }

  run(seconds: number, until?: () => boolean): void {
    for (let t = 0; t < seconds; t += 1 / 30) {
      this.tick();
      if (until?.()) return;
    }
  }
}
