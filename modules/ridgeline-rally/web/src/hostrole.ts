import { PHASE_LOBBY } from './consts.ts';
import { StateGather, type OwnCopy } from './stategather.ts';
import { adopt } from './adopt.ts';
import { Race } from './race.ts';
import { RULES_VERSION } from './kart.ts';
import type { MetaMsg, StateMsg } from './wire.ts';

export interface Roster {
  peers: ReadonlyMap<string, string>;
  members: ReadonlyMap<string, string>;
  selfId: string;
  colorPref: number;
}

// The race a page runs when it becomes host: the one it last heard, or a fresh lobby with the room's settings.
export function buildRace(meta: MetaMsg | null, state: StateMsg | null, who: Roster, nowMs: number): Race {
  const race = freshRace(meta, state, who, nowMs);
  race.selfId = who.selfId;
  race.setVersion(who.selfId, RULES_VERSION);
  return race;
}

function freshRace(meta: MetaMsg | null, state: StateMsg | null, who: Roster, nowMs: number): Race {
  if (meta && meta.phase !== PHASE_LOBBY) return adopt(meta, state, new Set(who.peers.keys()), nowMs, who.peers, who.members);
  const race = new Race(Math.floor(nowMs) + 1);
  if (meta) {
    race.setTrack(meta.track);
    race.setLaps(meta.laps);
    race.setBots(meta.bots);
    race.setLevel(meta.level);
    race.seq = meta.seq + 1;
    for (const p of meta.people) race.setVersion(p.id, p.ver);
  }
  seat(race, who);
  return race;
}

function seat(race: Race, who: Roster): void {
  for (const [id, name] of who.peers) race.join(id, name, id === who.selfId ? who.colorPref : -1, who.members.get(id));
}

// The host's line may have been down: the welcome list is the truth about who is in the room.
export function reconcileRace(race: Race, who: Roster): void {
  for (const id of [...race.people.keys()]) if (!who.peers.has(id)) race.leave(id);
  seat(race, who);
}

export interface SeatHost extends Roster {
  meta: MetaMsg | null;
  lastState: StateMsg | null;
  race: Race | null;
  send(to: string, json: string): boolean;
  clock(): number;
  changed(): void;
  // The room's copy replaced this page's own: its kart is where that copy has it.
  retake(): void;
  notice(text: string): void;
}

// Taking the host role: a page asks the others for their game before it trusts an old copy of its own.
export class HostSeat {
  private gather: StateGather | null = null;
  private own: OwnCopy | null = null;

  constructor(private readonly h: () => SeatHost) {}

  // True while the room is being asked: the host holds its own game still until the answers are in.
  get waiting(): boolean { return this.gather !== null; }

  // After a reconnect `verify` asks even a page that holds a copy, because the room may have moved on without it.
  claim(previous = '', verify = false): void {
    const h = this.h();
    if ((h.meta && !verify) || h.peers.size < 2) return this.become();
    this.ask(previous, h.meta ? { meta: h.meta, clock: h.lastState?.clock ?? h.meta.clock } : null);
  }

  reclaim(): void {
    const h = this.h();
    if (!h.race || h.peers.size < 2) return this.reconcile();
    this.ask('', { meta: h.race.meta(), clock: h.race.clock });
  }

  private ask(previous: string, own: OwnCopy | null): void {
    const h = this.h();
    this.own = own;
    this.gather = new StateGather({ send: (to, j) => h.send(to, j), clock: () => h.clock(), others: () => h.peers.size - 1 }, previous, own);
    this.gather.start();
  }

  drop(): void {
    this.gather = null;
  }

  step(): void {
    if (!this.gather?.done()) return;
    const h = this.h();
    const g = this.gather;
    this.gather = null;
    const theirs = g.meta;
    if (this.own && !(theirs && newer(theirs, g.state, this.own))) return h.race ? this.reconcile() : this.become();
    if (theirs) {
      h.meta = theirs;
      h.lastState = g.state;
      h.retake();
    }
    this.become();
  }

  offer(from: string, o: Record<string, unknown>): void {
    if (from !== this.h().selfId) this.gather?.offer(from, o);
  }

  reconcile(): void {
    const h = this.h();
    if (h.race) reconcileRace(h.race, h);
    h.changed();
  }

  private become(): void {
    const h = this.h();
    h.race = buildRace(h.meta, h.lastState, h, h.clock());
    h.changed();
    h.notice(h.meta ? 'You are the host now' : '');
  }
}

function newer(meta: MetaMsg, state: StateMsg | null, own: OwnCopy): boolean {
  return meta.seq > own.meta.seq || (meta.seq === own.meta.seq && (state?.clock ?? meta.clock) > own.clock);
}
