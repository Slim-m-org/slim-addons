import { lineOfSight, SENTRY_GUN, WEAPONS } from './combat.ts';
import { MAX_DMG } from './consts.ts';
import type { Host, HostEnt } from './host.ts';
import { overlapping } from './physics.ts';
import { rayBox } from './rays.ts';
import { MAX_CRATES, MAX_SENTRIES, type CrateRec, type SentryRec, type StreakFrame, type StreakRec } from './streakwire.ts';
import { wrapAngle } from './util.ts';
import { clamp } from '../../../../web-shared/src/util.ts';
import { groundAt } from './world.ts';

export const RADAR = 0;
export const DROP = 1;
export const SENTRY = 2;
// Kills in one life that earn each reward.
export const EARN_AT = [3, 5, 8];
export const REWARD_NAMES = ['Radar sweep', 'Supply drop', 'Guard sentry'];
export const RADAR_MS = 12000;
export const SENTRY_MS = 20000;
export const SENTRY_HP = 120;
export const SENTRY_W = 0.32;
export const SENTRY_H = 1.1;
export const ARMOR_MAX = 50;
// Share of a hit that armour takes until it runs out.
const ARMOR_SHARE = 0.6;
const FALL_MS = 2800;
const CRATE_LIFE_MS = 45000;
const GRAB_R = 1.5;
const SENTRY_RANGE = 32;
const SENTRY_REACT = 0.4;
const SENTRY_TURN = 5;

export interface KsState { count: number; ready: number; radarUntil: number; armor: number; autoAt: number }
export interface Sentry { id: number; owner: number; x: number; y: number; z: number; yaw: number; hp: number; until: number; lock: number; fireAt: number }
export interface Crate { id: number; x: number; y: number; z: number; landAt: number; dieAt: number }

export class Streaks {
  readonly sentries: Sentry[] = [];
  readonly crates: Crate[] = [];
  private nextId = 1;

  constructor(private readonly host: Host) {}

  get on(): boolean {
    return this.host.rules.streaks === true && !this.host.world.duel;
  }

  private stateOf(e: HostEnt): KsState {
    return (e.ks ??= { count: 0, ready: 0, radarUntil: 0, armor: 0, autoAt: 0 });
  }

  reset(): void {
    this.sentries.length = 0;
    this.crates.length = 0;
    for (const e of this.host.ents.values()) e.ks = undefined;
  }

  // Dying by one's own hand ends a streak too.
  lost(victim: HostEnt): void {
    victim.ks = undefined;
  }

  onKill(killer: HostEnt, victim: HostEnt, weapon: number): void {
    if (!this.on) return;
    victim.ks = undefined;
    if (weapon === SENTRY_GUN) return;
    const st = this.stateOf(killer);
    st.count++;
    EARN_AT.forEach((at, kind) => {
      if (st.count === at) st.ready |= 1 << kind;
    });
  }

  // Armour takes part of each hit until it is used up.
  absorb(victim: HostEnt, dmg: number): number {
    const st = victim.ks;
    if (!st || st.armor <= 0) return dmg;
    const taken = Math.min(st.armor, dmg * ARMOR_SHARE);
    st.armor -= taken;
    return dmg - taken;
  }

  use(ent: HostEnt, kind: number): boolean {
    const st = ent.ks;
    if (!this.on || !st || !ent.alive || this.host.phase !== 0 || kind < 0 || kind >= EARN_AT.length || (st.ready & (1 << kind)) === 0) return false;
    if (kind === RADAR) st.radarUntil = this.host.t + RADAR_MS;
    else if (kind === DROP) {
      if (this.crates.length >= MAX_CRATES || !this.dropCrate(ent)) return false;
    } else if (this.sentries.length >= MAX_SENTRIES || this.sentries.some((s) => s.owner === ent.slot) || !this.placeSentry(ent)) return false;
    st.ready &= ~(1 << kind);
    this.host.emit({ k: 'streak', slot: ent.slot, kind, phase: 0 });
    return true;
  }

  private dropCrate(ent: HostEnt): boolean {
    const w = this.host.world;
    for (let i = 0; i < 12; i++) {
      const a = this.host.random() * Math.PI * 2;
      const r = 5 + this.host.random() * 5;
      const x = ent.body.x + Math.cos(a) * r;
      const z = ent.body.z + Math.sin(a) * r;
      if (Math.abs(x) > w.half - 1 || Math.abs(z) > w.half - 1) continue;
      const y = groundAt(w, x, z);
      if (Math.abs(y - ent.body.y) > 2.5 || overlapping(w, x, y + 0.05, z, 0.9)) continue;
      this.crates.push({ id: this.nextId++, x, y, z, landAt: this.host.t + FALL_MS, dieAt: this.host.t + FALL_MS + CRATE_LIFE_MS });
      return true;
    }
    return false;
  }

  private placeSentry(ent: HostEnt): boolean {
    const w = this.host.world;
    const fx = -Math.sin(ent.yaw);
    const fz = -Math.cos(ent.yaw);
    let x = ent.body.x + fx * 1.8;
    let z = ent.body.z + fz * 1.8;
    if (overlapping(w, x, ent.body.y + 0.05, z, SENTRY_H - 0.1) || Math.abs(x) > w.half - 1 || Math.abs(z) > w.half - 1) {
      x = ent.body.x;
      z = ent.body.z;
    }
    this.sentries.push({ id: this.nextId++, owner: ent.slot, x, y: ent.body.y, z, yaw: ent.yaw, hp: SENTRY_HP, until: this.host.t + SENTRY_MS, lock: 0, fireAt: 0 });
    return true;
  }

  rayHit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, shooter: number): { t: number; sentry: Sentry } | null {
    let best: { t: number; sentry: Sentry } | null = null;
    for (const s of this.sentries) {
      if (s.owner === shooter || this.host.alliedSlots(s.owner, shooter)) continue;
      const t = rayBox(ox, oy, oz, dx, dy, dz, s.x - SENTRY_W, s.y, s.z - SENTRY_W, s.x + SENTRY_W, s.y + SENTRY_H, s.z + SENTRY_W);
      if (t < (best?.t ?? Infinity)) best = { t, sentry: s };
    }
    return best;
  }

  hurtSentry(s: Sentry, dmg: number, attacker: HostEnt): void {
    s.hp -= dmg;
    this.host.emit({ k: 'hit', shooter: attacker.slot, victim: s.owner, dmg: Math.min(MAX_DMG, Math.round(dmg)), head: false, post: true });
    if (s.hp > 0) return;
    this.remove(s);
    this.host.emit({ k: 'streak', slot: s.owner, kind: SENTRY, phase: 1 });
  }

  private remove(s: Sentry): void {
    const i = this.sentries.indexOf(s);
    if (i >= 0) this.sentries.splice(i, 1);
  }

  step(dt: number): void {
    const host = this.host;
    if (!this.on) {
      if (this.sentries.length || this.crates.length) this.reset();
      return;
    }
    for (const e of host.ents.values()) if (e.kind === 1 && e.ks?.ready && e.alive) this.botUses(e);
    for (const s of [...this.sentries]) this.stepSentry(s, dt);
    for (const c of [...this.crates]) this.stepCrate(c);
  }

  private botUses(e: HostEnt): void {
    const st = e.ks!;
    if (st.autoAt === 0) st.autoAt = this.host.t + 800 + this.host.random() * 2500;
    if (this.host.t < st.autoAt) return;
    st.autoAt = 0;
    for (let kind = 0; kind < EARN_AT.length; kind++) if (st.ready & (1 << kind) && this.use(e, kind)) return;
  }

  private stepCrate(c: Crate): void {
    const host = this.host;
    if (host.t >= c.dieAt) {
      this.crates.splice(this.crates.indexOf(c), 1);
      return;
    }
    if (host.t < c.landAt) return;
    for (const e of host.ents.values()) {
      if (!e.alive || Math.hypot(e.body.x - c.x, e.body.z - c.z) > GRAB_R || Math.abs(e.body.y - c.y) > 1.5) continue;
      this.stateOf(e).armor = ARMOR_MAX;
      e.mag = WEAPONS.map((w) => w.mag);
      host.emit({ k: 'streak', slot: e.slot, kind: DROP, phase: 2 });
      this.crates.splice(this.crates.indexOf(c), 1);
      return;
    }
  }

  private stepSentry(s: Sentry, dt: number): void {
    const host = this.host;
    const owner = host.ents.get(s.owner);
    if (!owner || host.t >= s.until) {
      this.remove(s);
      if (owner) host.emit({ k: 'streak', slot: s.owner, kind: SENTRY, phase: 3 });
      return;
    }
    const eyeY = s.y + SENTRY_H * 0.85;
    let target: HostEnt | null = null;
    let near = SENTRY_RANGE;
    for (const e of host.ents.values()) {
      if (e.slot === s.owner || host.alliedSlots(s.owner, e.slot) || !e.alive || e.waiting || e.queued || host.t < e.protectUntil) continue;
      const d = Math.hypot(e.body.x - s.x, e.body.z - s.z);
      if (d < near && lineOfSight(host.world, s.x, eyeY, s.z, e.body.x, e.body.y + 1.2, e.body.z)) {
        near = d;
        target = e;
      }
    }
    if (!target) {
      s.lock = 0;
      s.yaw = wrapAngle(s.yaw + 0.7 * dt);
      return;
    }
    const dx = target.body.x - s.x;
    const dz = target.body.z - s.z;
    const want = Math.atan2(-dx, -dz);
    const off = wrapAngle(want - s.yaw);
    s.yaw = wrapAngle(s.yaw + clamp(off, -SENTRY_TURN * dt, SENTRY_TURN * dt));
    s.lock += dt;
    if (s.lock < SENTRY_REACT || Math.abs(off) > 0.1 || host.t < s.fireAt || host.phase !== 0) return;
    s.fireAt = host.t + WEAPONS[SENTRY_GUN].interval * 1000;
    const pitch = Math.atan2(target.body.y + 1.2 - eyeY, near);
    host.fireFrom(owner, [s.x, eyeY, s.z], want, pitch, Math.floor(host.random() * 0xffffffff), SENTRY_GUN);
  }

  snapshot(): StreakFrame {
    const t = this.host.t;
    const ks: StreakRec[] = [];
    for (const e of this.host.ents.values()) {
      const st = e.ks;
      const radar = st ? Math.max(0, Math.round((st.radarUntil - t) / 100)) : 0;
      if (st && (st.count || st.ready || radar || st.armor >= 1)) ks.push({ slot: e.slot, count: Math.min(st.count, 999), ready: st.ready, radar, armor: Math.round(st.armor) });
    }
    const cm = (v: number): number => Math.round(v * 100);
    const sy: SentryRec[] = this.sentries.map((s) => ({ id: s.id, owner: s.owner, x: cm(s.x), y: cm(s.y), z: cm(s.z), yaw: Math.round(wrapAngle(s.yaw) * 1000), hp: Math.max(0, Math.round(s.hp)), left: clamp(Math.round((s.until - t) / 100), 0, 1000) }));
    const cr: CrateRec[] = this.crates.map((c) => ({ id: c.id, x: cm(c.x), y: cm(c.y), z: cm(c.z), fall: clamp(Math.round((c.landAt - t) / 100), 0, 600) }));
    return { ks, sy, cr };
  }

  // A new host carries on from the last frame it saw.
  restore(f: StreakFrame): void {
    const t = this.host.t;
    for (const r of f.ks) {
      const e = this.host.ents.get(r.slot);
      if (e) e.ks = { count: r.count, ready: r.ready, radarUntil: t + r.radar * 100, armor: r.armor, autoAt: 0 };
    }
    for (const r of f.sy) this.sentries.push({ id: r.id, owner: r.owner, x: r.x / 100, y: r.y / 100, z: r.z / 100, yaw: r.yaw / 1000, hp: r.hp, until: t + r.left * 100, lock: 0, fireAt: 0 });
    for (const r of f.cr) this.crates.push({ id: r.id, x: r.x / 100, y: r.y / 100, z: r.z / 100, landAt: t + r.fall * 100, dieAt: t + r.fall * 100 + CRATE_LIFE_MS });
    for (const o of [...f.sy, ...f.cr]) this.nextId = Math.max(this.nextId, o.id + 1);
  }
}
