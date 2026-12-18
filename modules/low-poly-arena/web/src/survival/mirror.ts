import { EXTRAPOLATE_MS } from '../consts.ts';
import { WEAPONS } from '../combat.ts';
import type { LocalPlayer } from '../player.ts';
import { lerp, lerpAngle } from '../util.ts';

import { FOES, KIND_BOSS, ST_CAST, ST_CLIMB, ST_DYING, ST_STRIKE, ST_WINDUP } from './foes.ts';
import { BOARDS, DOORS, OPENINGS, STATIONS, UPGRADES } from './layout.ts';
import { FORGE_COSTS, forgeCost, forgeLevel } from './shop.ts';
import { PHASE_OVER, type FoeRec, type SvFrame, type SvPlayer } from './pack.ts';
import { ownedList } from './shop.ts';
import { pickUse, type UseState } from './use.ts';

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
    if (last && (last.rec.kind !== rec.kind || Math.hypot(last.x - rec.x, last.z - rec.z) > 4)) this.samples = [];
    if (rec.state === ST_DYING && this.dyingSince < 0) this.dyingSince = t;
    if (rec.state !== this.lastState) {
      this.lastState = rec.state;
      this.stateSince = t;
    }
    this.kind = rec.kind;
    this.samples.push({ t, x: rec.x, y: rec.y, z: rec.z, yaw: rec.yaw, rec });
    while (this.samples.length > 3 && t - this.samples[1].t > 1500) this.samples.shift();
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
    return { id: r.id, kind: r.kind, x, y, z, yaw, state: r.state, hp: r.hp / 15, phase: (r.ph / 16) * Math.PI * 2, speed, dying: this.dyingSince < 0 ? 0 : Math.max(0, (t - this.dyingSince) / 1000), cast: r.state === ST_CAST ? r.ph : 0, age: Math.max(0, (t - this.stateSince) / 1000) };
  }
}

export type SvEvent =
  | { k: 'board'; op: number; up: boolean }
  | { k: 'door'; id: number }
  | { k: 'wave'; wave: number; special: number; boss: boolean }
  | { k: 'gift'; type: number }
  | { k: 'drop'; x: number; z: number; type: number }
  | { k: 'wind' }
  | { k: 'forge' }
  | { k: 'bought' }
  | { k: 'over' }
  | { k: 'foe'; cast?: number; what: 'windup' | 'strike' | 'die' | 'climb' | 'cast'; kind: number; x: number; y: number; z: number }
  | { k: 'down'; slot: number }
  | { k: 'up'; slot: number };

export interface Prompt { text: string; ok: boolean; progress: number }

// What a page knows about the run from the frames: foes to draw, the shared state, and what has just happened.
export class SvMirror {
  frame: SvFrame | null = null;
  readonly players = new Map<number, SvPlayer>();
  private readonly tracks = new Map<number, FoeTrack>();
  private prev: SvFrame | null = null;
  private lastTick = -1;
  private lastOwned = -1;
  private events: SvEvent[] = [];
  private lastT = 0;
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

  apply(T: number, z: SvFrame): void {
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
  }

  private foeEvent(was: FoeRec, now: FoeRec): void {
    const what = now.state === ST_CAST ? 'cast' : now.state === ST_WINDUP ? 'windup' : now.state === ST_STRIKE ? 'strike' : now.state === ST_DYING ? 'die' : now.state === ST_CLIMB ? 'climb' : null;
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
    for (const o of OPENINGS) {
      const d = b.boards[o.id] - a.boards[o.id];
      if (d !== 0) this.events.push({ k: 'board', op: o.id, up: d > 0 });
    }
    for (const d of DOORS) if ((b.doors & (1 << d.id)) !== 0 && (a.doors & (1 << d.id)) === 0) this.events.push({ k: 'door', id: d.id });
    for (const p of b.players) {
      const was = a.players.find((q) => q.slot === p.slot);
      if (was && was.st === 0 && p.st === 1) this.events.push({ k: 'down', slot: p.slot });
      if (was && was.st === 1 && p.st === 0) this.events.push({ k: 'up', slot: p.slot });
      if (was && p.slot === this.mine && p.wl > was.wl) this.events.push({ k: 'forge' });
      else if (was && p.slot === this.mine && p.st === 0 && (p.owned !== was.owned || (p.upg & ~was.upg & 15) !== 0 || p.tick !== was.tick)) this.events.push({ k: 'bought' });
      if (was && p.slot === this.mine && (was.upg & 16) !== 0 && (p.upg & 16) === 0 && p.st === 0) this.events.push({ k: 'wind' });
    }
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
      if (v && !(v.state === ST_DYING && v.dying > 0.5)) out.push(v);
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
    const list = ownedList(p.owned);
    if (list.join() !== me.loadout.join()) {
      const added = list.find((w) => !me.loadout.includes(w));
      me.loadout = list;
      if (added !== undefined && this.lastOwned >= 0) me.weapon = added;
      else if (!list.includes(me.weapon)) me.weapon = list[0];
    }
    this.lastOwned = p.owned;
    if (this.lastTick >= 0 && p.tick !== this.lastTick) me.refill();
    this.lastTick = p.tick;
    me.reloadScale = (p.upg & 4) !== 0 ? 0.6 : 1;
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
  prompt(x: number, z: number, slot: number, posOf: (slot: number) => { x: number; z: number } | null, name: (slot: number) => string, held = 0): Prompt | null {
    const me = this.players.get(slot);
    const st = this.useState(posOf);
    if (!me || me.st !== 0) return null;
    const target = pickUse(x, z, st);
    if (!target) return null;
    if (target.kind === 'revive') {
      const who = this.players.get(target.slot);
      return { text: `Hold V to revive ${name(target.slot)}`, ok: true, progress: (who?.prog ?? 0) / 100 };
    }
    if (target.kind === 'board') return { text: `Hold V to repair the boards (${st.boards[target.id]} of ${BOARDS})`, ok: true, progress: 0 };
    if (target.kind === 'door') {
      const d = DOORS[target.id];
      return { text: `V: open the ${d.label.toLowerCase()} for ${d.cost}`, ok: me.points >= d.cost, progress: 0 };
    }
    const s = STATIONS[target.id];
    if (s.kind === 'forge') {
      const level = forgeLevel(me.wl, held);
      const weapon = WEAPONS[held].name;
      if (level >= FORGE_COSTS.length) return { text: `${weapon} is as sharp as it gets`, ok: true, progress: 0 };
      return { text: `V: sharpen the ${weapon} to +${level + 1} for ${forgeCost(level)}`, ok: me.points >= forgeCost(level), progress: 0 };
    }
    if (s.kind === 'ammo') return { text: `V: buy ammo for ${s.cost}`, ok: me.points >= s.cost, progress: 0 };
    if (s.kind === 'wall') {
      const have = (me.owned & (1 << s.item)) !== 0;
      const cost = have ? Math.round(s.cost / 2) : s.cost;
      return { text: `V: ${have ? 'buy ammo for the' : 'buy the'} ${s.label} for ${cost}`, ok: me.points >= cost, progress: 0 };
    }
    const have = (me.upg & (1 << s.item)) !== 0;
    return { text: have ? `${s.label}: yours` : `V: ${s.label} for ${s.cost} - ${UPGRADES[s.item].text}`, ok: have || me.points >= s.cost, progress: 0 };
  }

  get time(): number {
    return this.lastT;
  }
}
