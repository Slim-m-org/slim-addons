import { Bot } from '../src/bot.ts';
import { DEFAULT_HANDLING } from '../src/controls.ts';
import type { EngineEvent } from '../src/engine.ts';
import { Session } from '../src/session.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

export interface Seat { id: string; name: string; member?: string; session: Session; fx: EngineEvent[]; sent: number; bytes: number; auto: Bot | null; online: boolean; paused: boolean }

// An in-memory stand-in for the relay: who is in, who is host, who hears what.
export class FakeRoom {
  seats = new Map<string, Seat>();
  hostId = '';
  now = 0;
  maxFrame = 0;
  private order: string[] = [];
  private seq = 0;

  // `member` stands for the relay's per-person value; leave it out to act as an older server.
  join(name: string, seed = 7, auto: number | null = null, member?: string, sit = true): Seat {
    const id = `p${++this.seq}`;
    const seat: Seat = { id, name, member, fx: [], sent: 0, bytes: 0, session: null as unknown as Session, auto: auto === null ? null : new Bot(auto, mulberry32(this.seq * 13)), online: true, paused: false };
    seat.session = new Session({
      send: (to, json) => this.route(seat, to, json),
      events: (e) => seat.fx.push(...e),
      handling: () => DEFAULT_HANDLING,
      targetMode: () => 0,
      seed,
    });
    if (!this.hostId) this.hostId = id;
    this.seats.set(id, seat);
    this.order.push(id);
    seat.session.onWelcome({ you: id, host: this.hostId, peers: [...this.seats.values()].map((s) => ({ id: s.id, name: s.name, member: s.member })) });
    for (const o of this.seats.values()) if (o !== seat) o.session.onJoin({ id, name, member });
    if (sit) seat.session.sit();
    return seat;
  }

  leave(id: string): void {
    this.seats.delete(id);
    this.order = this.order.filter((x) => x !== id);
    for (const o of this.seats.values()) o.session.onLeave(id);
    if (this.hostId === id) {
      this.hostId = this.order[0] ?? '';
      for (const o of this.seats.values()) o.session.onHost(this.hostId);
    }
  }

  private route(from: Seat, to: string, json: string): boolean {
    if (!from.online) return false;
    from.sent++;
    from.bytes += json.length;
    const wrapped = JSON.stringify({ t: 'send', to, d: json });
    this.maxFrame = Math.max(this.maxFrame, wrapped.length);
    if (wrapped.length > 4096) throw new Error(`frame of ${wrapped.length} bytes`);
    const d = JSON.parse(json);
    for (const o of this.seats.values()) {
      if (o === from || !o.online) continue;
      if (to === 'all' || (to === 'host' && o.id === this.hostId) || to === o.id) o.session.onMsg(from.id, d);
    }
    return true;
  }

  run(secs: number, each?: (t: number) => void): void {
    for (let i = 0; i < secs * 60; i++) {
      this.now += 1000 / 60;
      const beat = i % 60 === 0;
      for (const s of [...this.seats.values()]) {
        if (beat && s.online) s.session.beat(s.paused);
        if (s.paused) continue;
        const eng = s.session.local?.engine;
        if (s.auto && eng && !s.session.local?.frozen) s.auto.update(eng, 1 / 60);
        s.session.update(1 / 60);
      }
      each?.(this.now);
    }
  }
}
