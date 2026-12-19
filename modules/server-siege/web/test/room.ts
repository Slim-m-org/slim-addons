import { Session } from '../src/session.ts';
import type { Ev } from '../src/sim-types.ts';

export interface Seat { id: string; name: string; member?: string; session: Session; fx: Ev[]; sent: number; maxBytes: number }

// An in-memory stand-in for the relay: who is in, who is host, who hears what.
export class FakeRoom {
  seats = new Map<string, Seat>();
  hostId = '';
  now = 0;
  private order: string[] = [];
  // A page whose line is down hears and says nothing, and the relay has not yet told anyone it left.
  cutOff = new Set<string>();
  // Drops a message in flight: return true to lose it.
  lose: ((from: string, to: string, d: { m?: string; c?: string }) => boolean) | null = null;
  private seq = 0;

  join(name: string, seed = 7, member?: string): Seat {
    const id = `p${++this.seq}`;
    const seat: Seat = { id, name, member, fx: [], sent: 0, maxBytes: 0, session: null as unknown as Session };
    seat.session = new Session({ send: (to, json) => this.route(seat, to, json), fx: (e) => seat.fx.push(...e), now: () => this.now, seed });
    if (!this.hostId) this.hostId = id;
    this.seats.set(id, seat);
    this.order.push(id);
    seat.session.onWelcome({ you: id, host: this.hostId, peers: [...this.seats.values()].map((s) => ({ id: s.id, name: s.name, member: s.member })) });
    for (const o of this.seats.values()) if (o !== seat) o.session.onJoin({ id, name, member });
    return seat;
  }

  // The relay hands the host role to someone else while everyone stays connected.
  handoff(id: string): void {
    this.hostId = id;
    for (const s of [...this.seats.values()]) if (!this.cutOff.has(s.id)) s.session.onHost(id);
  }

  cut(seat: Seat): void { this.cutOff.add(seat.id); }

  // The line comes back inside the relay's window: the page gets a welcome, nobody else hears of it.
  resume(seat: Seat): void {
    this.cutOff.delete(seat.id);
    seat.session.onWelcome({ you: seat.id, host: this.hostId, peers: [...this.seats.values()].map((s) => ({ id: s.id, name: s.name, member: s.member })) });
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
    if (this.cutOff.has(from.id)) return false;
    from.sent++;
    const wrapped = JSON.stringify({ t: 'send', to, d: json });
    from.maxBytes = Math.max(from.maxBytes, wrapped.length);
    if (wrapped.length > 4096) throw new Error(`frame of ${wrapped.length} bytes`);
    const d = JSON.parse(json);
    for (const o of this.seats.values()) {
      if (o === from || this.cutOff.has(o.id)) continue;
      if (this.lose?.(from.id, to, d)) continue;
      if (to === 'all' || (to === 'host' && o.id === this.hostId) || to === o.id) o.session.onMsg(from.id, d);
    }
    return true;
  }

  run(secs: number, each?: (t: number) => void): void {
    for (let i = 0; i < secs * 60; i++) {
      this.now += 1000 / 60;
      for (const s of [...this.seats.values()]) s.session.update(1 / 60);
      each?.(this.now);
    }
  }
}
