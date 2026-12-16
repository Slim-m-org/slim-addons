import { AiDriver } from '../src/aidriver.ts';
import { buildNav, type NavNode } from '../src/nav.ts';
import { Session, type SessionFx, type Transport } from '../src/session.ts';
import { buildWorld } from '../src/world.ts';
import type { PlayerInput } from '../src/player.ts';
import { mulberry32 } from '../src/util.ts';

export const world = buildWorld();
let navCache: NavNode[] | null = null;
export const getNav = (): NavNode[] => (navCache ??= buildNav(world));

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
}

// An in-process stand-in for the relay: same routing and host rules as the 0149 socket.
export class FakeRoom {
  members: Member[] = [];
  private queue: Array<{ to: Member; from: string; d: unknown }> = [];
  private seq = 0;
  hostId = '';
  now = 0;

  join(name: string, ai = true, fx?: SessionFx): Member {
    const id = `p${++this.seq}`;
    const m: Member = { id, name, session: null as unknown as Session, ai: null, sent: 0, sentBytes: 0, maxFrame: 0, recv: 0, manual: null, history: [], yielded: false, worldFramesSent: 0 };
    const transport: Transport = {
      send: (to, dJson) => {
        const frame = `{"t":"send","to":${JSON.stringify(to)},"d":${dJson}}`;
        m.sent++;
        m.sentBytes += frame.length;
        m.maxFrame = Math.max(m.maxFrame, frame.length);
        m.history.push(this.now);
        const d: unknown = JSON.parse(dJson);
        if ((d as { t?: string }).t === 'w') m.worldFramesSent++;
        const targets = to === 'all' ? this.members.filter((x) => x !== m) : to === 'host' ? this.members.filter((x) => x.id === this.hostId) : this.members.filter((x) => x.id === to);
        for (const t of targets) this.queue.push({ to: t, from: id, d });
        return true;
      },
    };
    m.session = new Session({ world, getNav, transport, fx, rnd: mulberry32(this.seq * 7919) });
    if (ai) m.ai = new AiDriver(m.session, this.seq * 31);
    const first = this.members.length === 0;
    this.members.push(m);
    if (first) this.hostId = id;
    m.session.onWelcome({ you: id, host: this.hostId, peers: this.members.map((x) => ({ id: x.id, name: x.name })) });
    for (const o of this.members) if (o !== m) o.session.onJoin({ id, name });
    return m;
  }

  leave(m: Member): void {
    const i = this.members.indexOf(m);
    if (i < 0) return;
    this.members.splice(i, 1);
    for (const o of this.members) o.session.onLeave(m.id);
    if (this.hostId === m.id && this.members.length) {
      this.hostId = this.members[0].id;
      for (const o of this.members) o.session.onHost(this.hostId);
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
    for (const o of this.members) o.session.onHost(next.id);
  }

  step(dt: number): void {
    this.now += dt * 1000;
    for (const m of [...this.members]) {
      const input = m.manual ?? m.ai?.input(dt) ?? { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1 };
      m.session.update(dt, input);
    }
    while (this.queue.length) {
      const q = this.queue.shift()!;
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
