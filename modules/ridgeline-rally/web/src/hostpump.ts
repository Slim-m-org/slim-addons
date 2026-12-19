import { PHASE_RACING, STATE_HZ } from './consts.ts';
import type { Race } from './race.ts';
import { encodeEvents, encodeMeta, encodeState, type EventMsg, type MetaMsg, type Report, type StateMsg } from './wire.ts';

const STATE_MS = 1000 / STATE_HZ;
const META_MS = 500;

export interface PumpHost {
  send(to: string, json: string): boolean;
  selfId(): string;
  metaSeq(): number;
  meta(m: MetaMsg): void;
  state(s: StateMsg): void;
  event(e: EventMsg): void;
  // True when something asked for the meta to go out now; reading it clears the request.
  takeDirty(): boolean;
}

// The host's loop: runs the race a step and sends the events, the room's meta and the kart frames on their own clocks.
export class HostPump {
  private metaAt = 0;
  private stateAt = 0;
  private dirty = true;

  constructor(private readonly host: PumpHost) {}

  step(race: Race, nowMs: number, dtMs: number, mine: Report | null): void {
    const h = this.host;
    if (mine && race.phase === PHASE_RACING) race.report(h.selfId(), mine);
    race.step(dtMs, nowMs);
    const events = race.drain();
    if (events.length) {
      h.send('all', encodeEvents(events));
      for (const e of events) h.event(e);
      if (events.some((e) => e.e === 'lap' || e.e === 'fin')) this.dirty = true;
    }
    if (race.seq !== h.metaSeq()) this.dirty = true;
    if (h.takeDirty()) this.dirty = true;
    if (this.dirty || nowMs - this.metaAt > META_MS) {
      const m = race.meta();
      h.send('all', encodeMeta(m));
      h.meta(m);
      this.metaAt = nowMs;
      this.dirty = false;
    }
    if (nowMs - this.stateAt >= STATE_MS) {
      const s = race.frame();
      h.send('all', encodeState(s));
      h.state(s);
      this.stateAt = nowMs;
    }
  }
}
