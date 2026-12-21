import { EXTRAPOLATE_MS } from '../consts.ts';
import type { LocalPlayer } from '../player.ts';
import { lerpAngle } from '../util.ts';
import { lerp } from '../../../../../web-shared/src/util.ts';

import { FOES, KIND_BLISTER, KIND_BOSS, KIND_BRUTE, ST_CAST, ST_CLIMB, ST_DROP, ST_DYING, ST_RISE, RISE_S, ST_STRIKE, ST_WINDUP } from './foes.ts';
import { BOARDS, DOORS, OPENINGS, UPGRADES } from './layout.ts';
import { PHASE_OVER, PHASE_PREP, type FoeRec, type SvFrame, type SvPlayer } from './pack.ts';
import { BOX_NONE, BOX_ROLLING, LAST_STAND, forgeLevel, reloadShare, ownedList } from './shop.ts';
import { CRAWL_GUN, CRAWL_PACE } from './crawl.ts';
import { promptFor, type Prompt } from './prompt.ts';
import type { UseState } from './use.ts';
import { RIFLE, WEAPONS } from '../combat.ts';

// How long a fallen foe is left lying where it fell.
export const DEAD_SHOWN = 1.45;

export interface FoeView {
  id: number;
  kind: number;
  x: number; y: number; z: number;
  yaw: number;
  state: number;
  // Health left, 0 to 1.
  hp: number;
  phase: number;
  speed: number;
  // How long it has been dying, in seconds.
  dying: number;
  // Which telegraphed attack it is making, and how long ago it began.
  cast: number;
  age: number;
  // How far through clawing out of the ground it is, from 0 to 1; 1 for a foe that is out, or never went in.
  rise?: number;
}

interface Sample { t: number; x: number; y: number; z: number; yaw: number; rec: FoeRec }

class FoeTrack {
  samples: Sample[] = [];
  dyingSince = -1;
  stateSince = 0;
  lastState = -1;
  constructor(public kind: number) {}

  push(t: number, rec: FoeRec): void {
    const last = this.samples[this.samples.length - 1];
    if (last && t <= last.t) return;
    if (last && (last.rec.kind !== rec.kind || (this.dyingSince >= 0 && rec.state !== ST_DYING) || Math.hypot(last.x - rec.x, last.z - rec.z) > 4)) this.samples = [];
    if (rec.state !== ST_DYING) this.dyingSince = -1;
    else if (this.dyingSince < 0) this.dyingSince = t;
    if (rec.state !== this.lastState) {
      this.lastState = rec.state;
      this.stateSince = t;
    }
    this.kind = rec.kind;
    this.samples.push({ t, x: rec.x, y: rec.y, z: rec.z, yaw: rec.yaw, rec });
    while (this.samples.length > 3 && t - this.samples[1].t > 1500) this.samples.shift();
  }

  // When the host's latest sixteenth of a rise began, so the page can fill in the time between two of them.
  private stepStart(a: Sample): number {
    let i = this.samples.indexOf(a);
    let start = a.t;
    while (i > 0 && this.samples[i - 1].rec.state === ST_RISE && this.samples[i - 1].rec.ph === a.rec.ph) start = this.samples[--i].t;
    return start;
  }

  at(t: number): FoeView | null {
    const s = this.samples;
    if (!s.length) return null;
    const last = s[s.length - 1];
    let a = s[0];
    let x = s[0].x;
    let y = s[0].y;
    let z = s[0].z;
    let yaw = s[0].yaw;
    let speed = 0;
    if (t >= last.t) {
      a = last;
      const prev = s.length > 1 ? s[s.length - 2] : last;
      const span = Math.max(1, last.t - prev.t);
      const dt = Math.min(t - last.t, EXTRAPOLATE_MS);
      x = last.x + ((last.x - prev.x) / span) * dt;
      z = last.z + ((last.z - prev.z) / span) * dt;
      y = last.y;
      yaw = last.yaw;
      speed = t - last.t > EXTRAPOLATE_MS ? 0 : (Math.hypot(last.x - prev.x, last.z - prev.z) / span) * 1000;
    } else if (t > s[0].t) {
      let i = 1;
      while (s[i].t < t) i++;
      a = s[i - 1];
      const b = s[i];
      const f = (t - a.t) / Math.max(1, b.t - a.t);
      x = lerp(a.x, b.x, f);
      y = lerp(a.y, b.y, f);
      z = lerp(a.z, b.z, f);
      yaw = lerpAngle(a.yaw, b.yaw, f);
      speed = (Math.hypot(b.x - a.x, b.z - a.z) / Math.max(1, b.t - a.t)) * 1000;
    }
    const r = a.rec;
    return { id: r.id, kind: r.kind, x, y, z, yaw, state: r.state, hp: r.hp / 15, phase: (r.ph / 16) * Math.PI * 2, speed, dying: this.dyingSince < 0 ? 0 : Math.max(0, (t - this.dyingSince) / 1000), cast: r.state === ST_CAST ? r.ph : 0, age: Math.max(0, (t - this.stateSince) / 1000), rise: r.state === ST_RISE ? Math.min(1, (r.ph + Math.min(1, Math.max(0, t - this.stepStart(a)) / ((RISE_S * 1000) / 16))) / 16) : 1 };
  }
}

export type SvEvent =
  | { k: 'board'; op: number; up: boolean }
  | { k: 'door'; id: number }
  | { k: 'wave'; wave: number; special: number; boss: boolean }
  | { k: 'gift'; type: number }
  | { k: 'drop'; x: number; z: number; type: number }
  | { k: 'wind' }
  | { k: 'trap'; id: number }
  | { k: 'card' }
  | { k: 'exit' }
  | { k: 'forge'; level: number }
  | { k: 'bought'; what: string }
  | { k: 'box'; what: 'roll' | 'show' | 'shut' }
  | { k: 'spent'; amount: number }
  | { k: 'over' }
  | { k: 'foe'; cast?: number; what: 'windup' | 'strike' | 'die' | 'climb' | 'cast' | 'drop'; kind: number; x: number; y: number; z: number }
  | { k: 'down'; slot: number }
  | { k: 'up'; slot: number }
  | { k: 'clear'; wave: number }
  | { k: 'earn'; amount: number }
  | { k: 'break'; kind: number; x: number; y: number; z: number; stage: number };

export type { Prompt };

// What a page knows about the run from the frames: foes to draw, the shared state, and what has just happened.
const BREAKS = [0.66, 0.33];
const MIN_EARN = 10;
// A hidden tab gets frames but never draws, so what waits to be drawn must not grow without end.
const MAX_EVENTS = 96;

// The blade is never what somebody gets back on their feet with, unless it is all they have.
const gunFirst = (list: number[]): number | undefined => list.find((w) => WEAPONS[w].melee !== true) ?? list[0];

// What a purchase gave, in a word or two.
function boughtWhat(was: SvPlayer, now: SvPlayer): string {
  const gun = ownedList(now.owned & ~was.owned)[0];
  if (gun !== undefined) return WEAPONS[gun].name;
  const perk = UPGRADES.find((_, i) => (now.upg & ~was.upg & (1 << i)) !== 0);
  if (perk) return `${perk.name}: ${perk.text}`;
  return now.lives > was.lives ? `Last Stand: ${UPGRADES[LAST_STAND].text}` : 'Guns full';
}

export class SvMirror {
  frame: SvFrame | null = null;
  readonly players = new Map<number, SvPlayer>();
  private readonly tracks = new Map<number, FoeTrack>();
  private prev: SvFrame | null = null;
  private lastTick = -1;
  private lastOwned = -1;
  private events: SvEvent[] = [];
  private lastT = 0;
  private readonly peak = new Map<number, number>();
  // This page's own slot, so the sounds that are only for you can tell.
  mine = -1;

  get active(): boolean {
    return this.frame !== null;
  }

  reset(): void {
    this.frame = null;
    this.prev = null;
    this.tracks.clear();
    this.players.clear();
    this.events = [];
    this.lastTick = -1;
    this.lastOwned = -1;
  }

  // A new host counts time from its own start, so samples kept from the old one would hold every foe still.
  rebase(): void {
    this.tracks.clear();
  }

  // Told of every frame as it comes in, also while the page is hidden and draws nothing.
  heard: ((z: SvFrame) => void) | null = null;

  apply(T: number, z: SvFrame): void {
    this.heard?.(z);
    this.prev = this.frame;
    this.frame = z;
    this.lastT = T;
    this.players.clear();
    for (const p of z.players) this.players.set(p.slot, p);
    const old = new Map((this.prev?.foes ?? []).map((f) => [f.id, f]));
    for (const rec of z.foes) {
      const track = this.tracks.get(rec.id) ?? new FoeTrack(rec.kind);
      this.tracks.set(rec.id, track);
      const was = old.get(rec.id);
      track.push(T, rec);
      if (was && was.state !== rec.state) this.foeEvent(was, rec);
      else if (!was && rec.state === ST_CLIMB) this.foeEvent(rec, rec);
    }
    for (const [id, t] of this.tracks) if (!z.foes.some((f) => f.id === id) && t.samples.length && T - t.samples[t.samples.length - 1].t > 800) this.tracks.delete(id);
    this.diff(this.prev, z);
    if (this.events.length > MAX_EVENTS) this.events.splice(0, this.events.length - MAX_EVENTS);
  }

  private foeEvent(was: FoeRec, now: FoeRec): void {
    const what = now.state === ST_DROP ? 'drop' : now.state === ST_CAST ? 'cast' : now.state === ST_WINDUP ? 'windup' : now.state === ST_STRIKE ? 'strike' : now.state === ST_DYING ? 'die' : now.state === ST_CLIMB ? 'climb' : null;
    if (what) this.events.push({ k: 'foe', what, kind: now.kind, x: now.x, y: now.y + FOES[now.kind].height * 0.5, z: now.z, ...(what === 'cast' ? { cast: now.ph } : {}) });
    void was;
  }

  private diff(a: SvFrame | null, b: SvFrame): void {
    if (!a) return;
    if (b.wave > a.wave) this.events.push({ k: 'wave', wave: b.wave, special: b.special, boss: b.foes.some((f) => f.kind === KIND_BOSS) });
    for (const buff of b.buffs) {
      const was = a.buffs.find((q) => q.type === buff.type);
      if (!was || buff.sec > was.sec) this.events.push({ k: 'gift', type: buff.type });
    }
    for (const d of b.drops) if (!a.drops.some((q) => q.type === d.type && Math.hypot(q.x - d.x, q.z - d.z) < 0.2)) this.events.push({ k: 'drop', x: d.x, z: d.z, type: d.type });
    if (b.phase === PHASE_OVER && a.phase !== PHASE_OVER) this.events.push({ k: 'over' });
    if (b.phase === PHASE_PREP && a.phase !== PHASE_PREP && b.wave > 0) this.events.push({ k: 'clear', wave: b.wave });
    this.armour(a, b);
    for (const o of OPENINGS) {
      const d = b.boards[o.id] - a.boards[o.id];
      if (d !== 0) this.events.push({ k: 'board', op: o.id, up: d > 0 });
    }
    b.traps.forEach((v, i) => {
      if (v > 100 && a.traps[i] <= 100) this.events.push({ k: 'trap', id: i });
    });
    if (b.exit === 1 && a.exit === 0) this.events.push({ k: 'exit' });
    for (const d of DOORS) if ((b.doors & (1 << d.id)) !== 0 && (a.doors & (1 << d.id)) === 0) this.events.push({ k: 'door', id: d.id });
    // A new night takes everybody's things away, which is no purchase.
    if (b.wave < a.wave || (a.phase === PHASE_OVER && b.phase !== PHASE_OVER)) return;
    for (const p of b.players) {
      const was = a.players.find((q) => q.slot === p.slot);
      if (was && was.st === 0 && p.st === 1) this.events.push({ k: 'down', slot: p.slot });
      if (was && was.st === 1 && p.st === 0) this.events.push({ k: 'up', slot: p.slot });
      if (was && p.slot === this.mine && p.st === 0 && p.points - was.points >= MIN_EARN) this.events.push({ k: 'earn', amount: p.points - was.points });
      if (was && p.slot === this.mine && p.wl > was.wl) this.events.push({ k: 'forge', level: WEAPONS.reduce((n, _, w) => n + (forgeLevel(p.wl, w) > forgeLevel(was.wl, w) ? forgeLevel(p.wl, w) : 0), 0) });
      else if (was && p.slot === this.mine && p.st === 0 && (p.owned !== was.owned || (p.upg & ~was.upg & 15) !== 0 || p.tick !== was.tick || p.lives > was.lives)) this.events.push({ k: 'bought', what: boughtWhat(was, p) });
      if (was && p.slot === this.mine && p.points < was.points) this.events.push({ k: 'spent', amount: was.points - p.points });
      if (was && p.slot === this.mine && p.lives < was.lives && p.st === 0) this.events.push({ k: 'wind' });
      if (was && p.slot === this.mine && p.box !== was.box && (p.box !== BOX_NONE || p.owned === was.owned)) this.events.push({ k: 'box', what: p.box === BOX_ROLLING ? 'roll' : p.box === BOX_NONE ? 'shut' : 'show' });
      if (was && p.slot === this.mine && p.cards !== was.cards) this.events.push({ k: 'card' });
    }
  }

  // A heavy foe loses a plate as it is worn down: once at two thirds of its health and once at a third.
  private armour(a: SvFrame, b: SvFrame): void {
    for (const f of b.foes) {
      if (f.kind !== KIND_BRUTE && f.kind !== KIND_BOSS && f.kind !== KIND_BLISTER) continue;
      const most = Math.max(this.peak.get(f.id) ?? 0, f.hp);
      this.peak.set(f.id, most);
      const was = a.foes.find((q) => q.id === f.id);
      if (!was || f.state === ST_DYING) continue;
      for (const [stage, share] of BREAKS.entries()) {
        if (was.hp >= most * share && f.hp < most * share) this.events.push({ k: 'break', kind: f.kind, x: f.x, y: f.y + FOES[f.kind].height * 0.6, z: f.z, stage: stage + 1 });
      }
    }
    for (const id of [...this.peak.keys()]) if (!b.foes.some((f) => f.id === id)) this.peak.delete(id);
  }

  drain(): SvEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  // The foes at a moment of the host's time, interpolated like the other players.
  views(t: number): FoeView[] {
    const out: FoeView[] = [];
    for (const track of this.tracks.values()) {
      const v = track.at(t);
      if (v && !(v.state === ST_DYING && v.dying > DEAD_SHOWN)) out.push(v);
    }
    return out;
  }

  lastFoes(): FoeRec[] {
    return this.frame?.foes ?? [];
  }

  // Gives this page's own player what the host says it owns: weapons, refilled ammunition, and a faster reload with Quick Kettle.
  syncMe(me: LocalPlayer, slot: number): void {
    this.mine = slot;
    const p = this.players.get(slot);
    if (!p) return;
    const down = p.st === 1;
    me.crawl = down ? CRAWL_PACE : 1;
    const list = down ? [CRAWL_GUN] : ownedList(p.owned);
    if (list.join() !== me.loadout.join()) {
      const added = gunFirst(list.filter((w) => !me.loadout.includes(w)));
      me.loadout = list;
      if (added !== undefined && this.lastOwned >= 0) me.weapon = added;
      else if (!list.includes(me.weapon)) me.weapon = gunFirst(list) ?? list[0];
    }
    this.lastOwned = p.owned;
    if (this.lastTick >= 0 && p.tick !== this.lastTick) me.refill();
    this.lastTick = p.tick;
    me.reloadScale = reloadShare(p);
  }

  useState(posOf: (slot: number) => { x: number; z: number } | null): UseState {
    const f = this.frame;
    const downed = [...this.players.values()].filter((p) => p.st === 1).flatMap((p) => {
      const at = posOf(p.slot);
      return at ? [{ slot: p.slot, x: at.x, z: at.z }] : [];
    });
    return { boards: f?.boards ?? OPENINGS.map(() => BOARDS), doors: f?.doors ?? 0, downed };
  }

  // The line shown near something the use key works on, and whether this player can afford it.
  prompt(x: number, z: number, y: number, slot: number, posOf: (slot: number) => { x: number; z: number } | null, name: (slot: number) => string, held = RIFLE, stocked = false): Prompt | null {
    const me = this.players.get(slot);
    if (!me || me.st !== 0 || !this.frame) return null;
    return promptFor({ x, z, y }, me, this.frame, this.useState(posOf), name, WEAPONS[held]?.name ?? '', held, stocked);
  }

  get time(): number {
    return this.lastT;
  }
}
