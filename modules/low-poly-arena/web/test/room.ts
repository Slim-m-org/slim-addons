import type { Plan } from '../src/ballot.ts';
import { AiDriver } from '../src/aidriver.ts';
import type { Transport } from '../../../../web-shared/src/net.ts';
import { Session, type SessionFx } from '../src/session.ts';
import { worldOf } from '../src/maps.ts';
import type { PlayerInput } from '../src/player.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

export const world = worldOf(0);

export interface Member {
  id: string;
  name: string;
  session: Session;
  ai: AiDriver | null;
  sent: number;
  sentBytes: number;
  maxFrame: number;
  recv: number;
  manual: PlayerInput | null;
  history: number[];
  yielded: boolean;
  worldFramesSent: number;
  member?: string;
  // A hidden page draws nothing and runs no frames, but still hears the relay and answers.
  hidden?: boolean;
  // The line is down: nothing arrives and the relay's notes are missed.
  offline?: boolean;
  sentTypes: string[];
}

// An in-process stand-in for the relay: same routing and host rules as the 0149 socket.
export class FakeRoom {
  members: Member[] = [];
  private queue: Array<{ to: Member; from: string; d: unknown; at: number }> = [];
  private seq = 0;
  hostId = '';
  now = 0;
  // A bad line: one-way delay and jitter in ms, and the chance that a message stalls the link for a retransmit.
  link = { delay: 0, jitter: 0, stall: 0, stallMs: 220 };
  private lastAt = new Map<string, number>();
  private lineRnd = mulberry32(99);

  join(name: string, ai = true, fx?: SessionFx, member?: string): Member {
    const id = `p${++this.seq}`;
    const m: Member = { id, name, session: null as unknown as Session, ai: null, sent: 0, sentBytes: 0, maxFrame: 0, recv: 0, manual: null, history: [], yielded: false, worldFramesSent: 0, member, sentTypes: [] };
    const transport: Transport = {
      send: (to, dJson) => {
        const frame = `{"t":"send","to":${JSON.stringify(to)},"d":${dJson}}`;
        m.sent++;
        m.sentBytes += frame.length;
        m.maxFrame = Math.max(m.maxFrame, frame.length);
        m.history.push(this.now);
        const d: unknown = JSON.parse(dJson);
        m.sentTypes.push(String((d as { t?: string }).t));
        if (m.offline) return false;
        if ((d as { t?: string }).t === 'w') m.worldFramesSent++;
        const targets = to === 'all' ? this.members.filter((x) => x !== m) : to === 'host' ? this.members.filter((x) => x.id === this.hostId) : this.members.filter((x) => x.id === to);
        for (const t of targets.filter((x) => !x.offline)) this.queue.push({ to: t, from: id, d, at: this.arrival(id, t.id) });
        return true;
      },
    };
    m.session = new Session({ transport, fx, rnd: mulberry32(this.seq * 7919) });
    if (ai) m.ai = new AiDriver(m.session, this.seq * 31);
    const first = this.members.length === 0;
    this.members.push(m);
    if (first) this.hostId = id;
    m.session.onWelcome({ you: id, host: this.hostId, peers: this.members.map((x) => ({ id: x.id, name: x.name, member: x.member })) });
    for (const o of this.members) if (o !== m && !o.offline) o.session.onJoin({ id, name, member });
    return m;
  }

  // The relay is a websocket, so a link never reorders: a late message holds back the ones behind it.
  private arrival(from: string, to: string): number {
    const l = this.link;
    if (l.delay === 0 && l.jitter === 0 && l.stall === 0) return this.now;
    const key = `${from}>${to}`;
    const stall = this.lineRnd() < l.stall ? l.stallMs : 0;
    const at = Math.max(this.lastAt.get(key) ?? 0, this.now + l.delay + this.lineRnd() * l.jitter * 2 - l.jitter + stall);
    this.lastAt.set(key, at);
    return at;
  }

  leave(m: Member): void {
    const i = this.members.indexOf(m);
    if (i < 0) return;
    this.members.splice(i, 1);
    for (const o of this.members) if (!o.offline) o.session.onLeave(m.id);
    if (this.hostId === m.id && this.members.length) {
      this.hostId = this.members[0].id;
      for (const o of this.members) if (!o.offline) o.session.onHost(this.hostId);
    }
  }

  // The relay's yield rule: the longest-present other peer that has not yielded, else the longest-present other.
  yield(m: Member, on = true): void {
    m.yielded = on;
    if (!on || this.hostId !== m.id) return;
    const others = this.members.filter((x) => x !== m);
    const next = others.find((x) => !x.yielded) ?? others[0];
    if (!next) return;
    this.hostId = next.id;
    for (const o of this.members) if (!o.offline) o.session.onHost(next.id);
  }

  // The relay hands the role over because the host's line dropped; the dropped page hears nothing.
  drop(m: Member): void {
    m.offline = true;
    const next = this.members.find((x) => x !== m && !x.offline);
    if (!next || this.hostId !== m.id) return;
    this.hostId = next.id;
    for (const o of this.members) if (!o.offline) o.session.onHost(next.id);
  }

  // The line is back: the relay sends a fresh welcome with whoever is here now.
  reconnect(m: Member): void {
    m.offline = false;
    m.session.onWelcome({ you: m.id, host: this.hostId, peers: this.members.map((x) => ({ id: x.id, name: x.name, member: x.member })) });
  }

  step(dt: number): void {
    this.now += dt * 1000;
    for (const m of [...this.members]) {
      if (m.hidden) continue;
      const input = m.manual ?? m.ai?.input(dt) ?? { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };
      m.session.update(dt, input);
    }
    if (this.queue.length > 20000) throw new Error(`the room's queue grew to ${this.queue.length} messages`);
    const ready = this.queue.filter((q) => q.at <= this.now);
    this.queue = this.queue.filter((q) => q.at > this.now);
    for (const q of ready) {
      if (q.to.offline) continue;
      q.to.recv++;
      q.to.session.onMsg(q.from, q.d);
    }
  }

  run(seconds: number, dt = 1 / 60): void {
    for (let i = 0; i < seconds / dt; i++) this.step(dt);
  }

  host(): Member {
    return this.members.find((m) => m.id === this.hostId)!;
  }

  // What a passed vote does, without sitting through one.
  choose(p: Partial<Plan>): void {
    const h = this.host().session.host!;
    h.applyPlan({ ...h.plan(), ...p });
  }

  maxRate(m: Member, windowMs = 1000): number {
    let best = 0;
    const h = m.history;
    let lo = 0;
    for (let hi = 0; hi < h.length; hi++) {
      while (h[hi] - h[lo] >= windowMs) lo++;
      best = Math.max(best, hi - lo + 1);
    }
    return best;
  }
}
