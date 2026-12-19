import { Session } from '../src/session.ts';

interface Seat { id: string; name: string; live: boolean; yielded: boolean; gen: number }
type Frame =
  | { k: 'msg'; from: string; d: unknown }
  | { k: 'join'; p: { id: string; name: string } }
  | { k: 'leave'; id: string }
  | { k: 'host'; id: string }
  | { k: 'welcome'; id: string; host: string };
interface Queued { at: number; to: string; f: Frame; gen: number }
interface Timer { at: number; f: () => void }

// A fake relay modelled on the real one: lines that drop and resume, suspended pages, and the host role moving on a yield or a drop.
export class Relay {
  now = 0;
  host: string | null = null;
  readonly s = new Map<string, Session>();
  readonly frozen = new Set<string>();
  readonly hid = new Set<string>();
  private q: Queued[] = [];
  private seats: Seat[] = [];
  private timers: Timer[] = [];
  private readonly lat = 40;

  private seat(id: string): Seat | undefined { return this.seats.find((x) => x.id === id); }

  private out(to: string, f: Frame): void {
    const st = this.seat(to);
    if (st?.live) this.q.push({ at: this.now + this.lat, to, f, gen: st.gen });
  }

  private all(f: Frame, not?: string): void {
    for (const x of this.seats) if (x.id !== not) this.out(x.id, f);
  }

  private peers(): Array<{ id: string; name: string }> { return this.seats.map((x) => ({ id: x.id, name: x.name })); }

  add(id: string, name: string): Session {
    const s = new Session({
      send: (to, j) => {
        if (!this.seat(id)?.live) return false;
        const f: Frame = { k: 'msg', from: id, d: JSON.parse(j) as unknown };
        if (to === 'all') this.all(f, id);
        else this.out(to === 'host' ? (this.host ?? '') : to, f);
        return true;
      },
    }, {}, () => this.now);
    this.s.set(id, s);
    this.seats.push({ id, name, live: true, yielded: false, gen: 0 });
    if (!this.host) this.host = id;
    const moved = this.relieve();
    this.out(id, { k: 'welcome', id, host: this.host });
    this.all({ k: 'join', p: { id, name } }, id);
    if (moved) this.all({ k: 'host', id: this.host }, id);
    return s;
  }

  private relieve(): boolean {
    const h = this.seat(this.host ?? '');
    if (!h || !h.live || !h.yielded) return false;
    const n = this.seats.find((x) => x.live && !x.yielded);
    if (!n) return false;
    this.host = n.id;
    return true;
  }

  private elect(): void {
    const live = this.seats.filter((x) => x.live);
    this.host = (live.find((x) => !x.yielded) ?? live[0])?.id ?? null;
    if (this.host) this.all({ k: 'host', id: this.host });
  }

  yield(id: string, on: boolean): void {
    const st = this.seat(id);
    if (!st?.live) return;
    st.yielded = on;
    if (this.relieve() && this.host) this.all({ k: 'host', id: this.host });
  }

  hide(id: string): void {
    this.s.get(id)?.setHidden(true);
    this.yield(id, true);
    this.hid.add(id);
  }

  show(id: string): void {
    this.hid.delete(id);
    this.s.get(id)?.setHidden(false);
    this.yield(id, false);
  }

  drop(id: string): void {
    const st = this.seat(id);
    if (!st) return;
    st.live = false;
    this.s.get(id)?.setLine(false);
    const g = ++st.gen;
    if (this.host === id) this.timers.push({ at: this.now + 3000, f: () => { if (this.host === id && this.seat(id)?.gen === g && !this.seat(id)?.live) this.elect(); } });
    this.timers.push({ at: this.now + 30000, f: () => { const x = this.seat(id); if (x && !x.live && x.gen === g) this.remove(id); } });
  }

  resume(id: string): void {
    const st = this.seat(id);
    if (!st) return;
    st.live = true;
    st.yielded = false;
    st.gen++;
    if (!this.host) {
      this.host = id;
      this.all({ k: 'host', id }, id);
    } else if (this.relieve() && this.host) this.all({ k: 'host', id: this.host }, id);
    this.out(id, { k: 'welcome', id, host: this.host });
  }

  remove(id: string): void {
    this.seats = this.seats.filter((x) => x.id !== id);
    this.s.delete(id);
    this.all({ k: 'leave', id });
    if (this.host === id) this.elect();
  }

  tick(dt = 1 / 30): void {
    this.now += dt * 1000;
    const due = this.timers.filter((x) => x.at <= this.now);
    this.timers = this.timers.filter((x) => x.at > this.now);
    due.forEach((x) => x.f());
    const ready = this.q.filter((m) => m.at <= this.now && !this.frozen.has(m.to));
    this.q = this.q.filter((m) => !ready.includes(m));
    for (const m of ready) this.deliver(m);
    for (const [id, s] of this.s) if (!this.frozen.has(id) && !this.hid.has(id)) s.update(dt);
  }

  private deliver(m: Queued): void {
    const st = this.seat(m.to);
    const s = this.s.get(m.to);
    if (!st || !s || st.gen !== m.gen || !st.live) return;
    const f = m.f;
    if (f.k === 'msg') s.onMsg(f.from, f.d);
    else if (f.k === 'join') s.onJoin(f.p);
    else if (f.k === 'leave') s.onLeave(f.id);
    else if (f.k === 'host') s.onHost(f.id);
    else s.onWelcome({ you: f.id, host: f.host, peers: this.peers(), maxPlayers: 8 });
  }

  run(seconds: number, until?: () => boolean): boolean {
    for (let t = 0; t < seconds; t += 1 / 30) {
      this.tick();
      if (until?.()) return true;
    }
    return false;
  }

  // A suspended page's socket is cut, so what was sent to it meanwhile is gone.
  discard(id: string): void { this.q = this.q.filter((m) => m.to !== id); }

  // Takes the frames queued for a page: what its socket had already received when the phone froze.
  take(id: string): Array<{ from: string; d: unknown }> {
    const mine = this.q.filter((m) => m.to === id && m.f.k === 'msg');
    this.q = this.q.filter((m) => m.to !== id);
    return mine.map((m) => ({ from: (m.f as { from: string }).from, d: (m.f as { d: unknown }).d }));
  }

  // Sends frames to one page as if another page had written them.
  inject(to: string, from: string, d: unknown): void { this.out(to, { k: 'msg', from, d }); }
}

// Everyone joins, the host starts a race and the autopilots drive for `sec` seconds.
export function startRace(r: Relay, names: string[], o: { bots?: number; laps?: number; track?: number; sec?: number } = {}): void {
  names.forEach((n, i) => r.add(`p${i}`, n));
  r.run(1);
  const h = r.s.get('p0')!;
  h.sendCmd({ c: 'set', bots: o.bots ?? 0, laps: o.laps ?? 2, track: o.track ?? 1 });
  r.run(0.5);
  h.sendCmd({ c: 'go' });
  r.run(10, () => h.phase === 2);
  for (const s of r.s.values()) s.autopilot = true;
  r.run(o.sec ?? 6);
}
