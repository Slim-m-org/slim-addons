import type { Transport } from '../../../../web-shared/src/net.ts';
import { Session } from '../src/session.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

export interface Member { id: string; name: string; member?: string; session: Session; sent: number; maxFrame: number; dropSends?: boolean }

// An in-process stand-in for the relay: the same routing and host rules, with a clock the test steps by hand.
export class FakeRoom {
  members: Member[] = [];
  hostId = '';
  now = 1000;
  private seq = 0;
  private queue: Array<{ to: Member; from: string; d: unknown }> = [];

  join(name: string, member?: string): Member {
    const id = `p${++this.seq}`;
    const m: Member = { id, name, member, session: null as unknown as Session, sent: 0, maxFrame: 0 };
    const transport: Transport = {
      send: (to, dJson) => {
        if (m.dropSends) return false;
        m.sent++;
        m.maxFrame = Math.max(m.maxFrame, new TextEncoder().encode(dJson).length + 40);
        const d: unknown = JSON.parse(dJson);
        const targets = to === 'all' ? this.members.filter((x) => x !== m) : to === 'host' ? this.members.filter((x) => x.id === this.hostId && x !== m) : this.members.filter((x) => x.id === to);
        for (const t of targets) this.queue.push({ to: t, from: id, d });
        return true;
      },
    };
    m.session = new Session({ transport, clock: () => this.now, rnd: mulberry32(this.seq * 7919) });
    const first = this.members.length === 0;
    this.members.push(m);
    if (first) this.hostId = id;
    m.session.onWelcome({ you: id, host: this.hostId, peers: this.members.map((x) => ({ id: x.id, name: x.name, member: x.member })) });
    for (const o of this.members) if (o !== m) o.session.onJoin({ id, name, member });
    this.settle();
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
    this.settle();
  }

  // The relay hands the host role on at once but only announces the leave much later.
  dropHostQuietly(): void {
    const old = this.host;
    this.hostId = this.members.find((m) => m !== old)?.id ?? '';
    for (const o of this.members) if (o !== old) o.session.onHost(this.hostId);
    this.settle();
  }

  get host(): Member {
    return this.members.find((m) => m.id === this.hostId) as Member;
  }

  by(id: string): Member {
    return this.members.find((m) => m.id === id) as Member;
  }

  pump(): void {
    for (let guard = 0; this.queue.length && guard < 10000; guard++) {
      const q = this.queue.shift();
      if (q) q.to.session.onMsg(q.from, q.d);
    }
  }

  tick(): void {
    for (const m of this.members) m.session.tick();
    this.pump();
  }

  settle(): void {
    for (let i = 0; i < 4; i++) this.tick();
  }

  // Steps time forward in 100 ms ticks.
  advance(ms: number): void {
    for (let t = 0; t < ms; t += 100) {
      this.now += 100;
      this.tick();
    }
  }

  drawer(): Member {
    return this.by(this.host.session.state?.drawer ?? '');
  }

  // The drawer picks the first word and draws a stroke.
  startTurnDrawing(): string {
    const d = this.drawer();
    this.advance(200);
    d.session.pick(0);
    this.advance(300);
    return d.session.myWord;
  }
}
