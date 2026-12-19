import { Session } from '../src/session.ts';
import type { Ev } from '../src/sim.ts';

export interface Seat { id: string; name: string; session: Session; fx: Ev[]; sent: number; bytes: number }

// An in-memory stand-in for the relay: who is in, who is host, who hears what.
export class FakeRoom {
  seats = new Map<string, Seat>();
  hostId = '';
  now = 0;
  private order: string[] = [];
  private seq = 0;

  // A joined page sits on the start screen until it presses Play, which is what seats it.
  join(name: string, seed = 7, play = true): Seat {
    const id = `p${++this.seq}`;
    const seat: Seat = { id, name, fx: [], sent: 0, bytes: 0, session: null as unknown as Session };
    seat.session = new Session({
      send: (to, json) => this.route(seat, to, json),
      fx: (e) => seat.fx.push(...e),
      now: () => this.now,
      seed,
    });
    if (!this.hostId) this.hostId = id;
    this.seats.set(id, seat);
    this.order.push(id);
    seat.session.onWelcome({ you: id, host: this.hostId, peers: [...this.seats.values()].map((s) => ({ id: s.id, name: s.name })) });
    for (const o of this.seats.values()) if (o !== seat) o.session.onJoin({ id, name });
    if (play) seat.session.seat();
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

  // The host steps away for a moment: somebody else is named host, and the old one comes back as a guest.
  handoff(to: string): void {
    this.hostId = to;
    for (const o of this.seats.values()) o.session.onHost(to);
  }

  private route(from: Seat, to: string, json: string): boolean {
    from.sent++;
    from.bytes += json.length;
    const wrapped = JSON.stringify({ t: 'send', to, d: json });
    if (wrapped.length > 4096) throw new Error(`frame of ${wrapped.length} bytes`);
    const d = JSON.parse(json);
    for (const o of this.seats.values()) {
      if (o === from) continue;
      if (to === 'all' || (to === 'host' && o.id === this.hostId) || to === o.id) o.session.onMsg(from.id, d);
    }
    return true;
  }

  run(secs: number, each?: (t: number) => void): void {
    for (let i = 0; i < secs * 60; i++) {
      this.now += 1000 / 60;
      for (const s of [...this.seats.values()]) s.session.update(1 / 60, this.now);
      each?.(this.now);
    }
  }
}
