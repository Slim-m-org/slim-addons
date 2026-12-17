import { BLADE, eyeHeight, lineOfSight, SNIPER } from './combat.ts';
import type { MoveInput } from './physics.ts';
import { findPath, nearestNode, type NavNode } from './nav.ts';
import { clamp, mulberry32, wrapAngle } from './util.ts';
import type { World } from './world.ts';

export interface Other { slot: number; x: number; y: number; z: number; crouch: boolean }
export interface Spot { x: number; y: number; z: number }
export interface SelfView { x: number; y: number; z: number; crouch: boolean; hp: number; weapon: number; mag: number; nades?: number; fixed?: boolean }

export interface BotOutput {
  input: MoveInput;
  pitch: number;
  fire: boolean;
  weapon: number;
  reload: boolean;
  target: number;
  // Somebody hidden behind cover that a grenade should land near.
  lob: Spot | null;
}

const DEG = Math.PI / 180;

// A bot is only a brain: the owner applies its inputs with the same movement and shot code as a person.
export class BotBrain {
  yaw: number;
  pitch = 0;
  readonly skill: number;
  private path: number[] = [];
  private pathIdx = 0;
  private target = -1;
  private lastSeen: Spot | null = null;
  private lastSeenAge = 99;
  private reactLeft = 0;
  private thinkLeft = 0;
  private strafe = 1;
  private strafeLeft = 1;
  private errYaw = 0;
  private errPitch = 0;
  private errLeft = 0;
  private stuckLeft = 1.5;
  private stuckX = 0;
  private stuckZ = 0;
  private goal: Spot | null = null;
  private jumpLeft = 0;
  // Its own stream, so choosing to throw never changes how the bot moves and aims.
  private readonly nadeRnd: () => number;
  private nadeLeft: number;

  constructor(private readonly world: World, private readonly nav: NavNode[], private readonly rnd: () => number, skill: number, yaw = 0) {
    this.skill = skill;
    this.yaw = yaw;
    this.nadeRnd = mulberry32(Math.floor(skill * 4294967295));
    this.nadeLeft = 6 + this.nadeRnd() * 9;
  }

  think(dt: number, me: SelfView, others: Other[], health: Spot[]): BotOutput {
    this.thinkLeft -= dt;
    this.lastSeenAge += dt;
    if (this.thinkLeft <= 0) {
      this.thinkLeft = 0.2 + this.rnd() * 0.1;
      this.pickTarget(me, others);
    }
    const tgt = others.find((o) => o.slot === this.target);
    const visible = tgt !== undefined && this.sees(me, tgt);
    if (visible && tgt) {
      this.lastSeen = { x: tgt.x, y: tgt.y, z: tgt.z };
      this.lastSeenAge = 0;
    }
    this.reactLeft = Math.max(0, this.reactLeft - dt);
    this.nadeLeft -= dt;
    this.errLeft -= dt;
    if (this.errLeft <= 0) {
      this.errLeft = 0.35 + this.rnd() * 0.3;
      const sigma = (me.weapon === SNIPER ? (1 - this.skill) * 1.1 + 0.25 : (1 - this.skill) * 4.5 + 0.7) * DEG;
      this.errYaw = (this.rnd() - 0.5) * 2 * sigma;
      this.errPitch = (this.rnd() - 0.5) * 2 * sigma * 0.7;
    }

    let moveX = 0;
    let moveZ = 0;
    let moving = false;
    let fire = false;
    let weapon = me.weapon;
    const eyeY = me.y + eyeHeight(me.crouch);
    let wantYaw = this.yaw;
    let wantPitch = this.pitch;

    if (visible && tgt) {
      const dx = tgt.x - me.x;
      const dz = tgt.z - me.z;
      const dist = Math.hypot(dx, dz);
      const aimY = tgt.y + (tgt.crouch ? 0.8 : 1.3);
      wantYaw = Math.atan2(-dx, -dz) + this.errYaw;
      wantPitch = Math.atan2(aimY - eyeY, dist) + this.errPitch;
      const [main, close] = this.world.loadout;
      const sniping = main === SNIPER && dist >= 14;
      if (!me.fixed) weapon = dist < (main === SNIPER ? 14 : 8.5) ? close : main;
      const err = Math.abs(wrapAngle(wantYaw - this.yaw));
      fire = this.reactLeft <= 0 && err < (sniping ? 0.3 : 4 + (1 - this.skill) * 5) * DEG && (weapon !== 1 || dist < 16) && (weapon !== BLADE || dist < 2);
      this.strafeLeft -= dt;
      if (this.strafeLeft <= 0) {
        this.strafeLeft = 0.6 + this.rnd() * 1.6;
        this.strafe = sniping && this.rnd() < 0.5 ? 0 : this.rnd() < 0.5 ? -1 : 1;
      }
      const ux = dx / Math.max(dist, 0.01);
      const uz = dz / Math.max(dist, 0.01);
      let along = 0;
      if (weapon === BLADE) along = dist > 1.2 ? 1 : 0;
      else if (dist > 20) along = sniping ? 0 : 1;
      else if (dist < 7) along = -1;
      if (dist > 26 && !sniping) {
        this.followPathTo(me, tgt.x, tgt.y, tgt.z);
        const w = this.waypointDir(me);
        moveX = w[0];
        moveZ = w[1];
      } else {
        moveX = ux * along + -uz * this.strafe * 0.8;
        moveZ = uz * along + ux * this.strafe * 0.8;
      }
      moving = !sniping || this.strafe !== 0;
    } else {
      const wantsHealth = me.hp < 45 ? nearestSpot(health, me) : null;
      const chase = this.lastSeen !== null && this.lastSeenAge < 4 ? this.lastSeen : null;
      const goal = wantsHealth ?? chase;
      if (goal) this.followPathTo(me, goal.x, goal.y, goal.z);
      else this.roam(me);
      const w = this.waypointDir(me);
      moveX = w[0];
      moveZ = w[1];
      moving = Math.hypot(w[0], w[1]) > 0.01;
      if (moving) {
        wantYaw = Math.atan2(-moveX, -moveZ);
        wantPitch = 0;
      }
    }

    const rate = (260 + this.skill * 340) * DEG * dt;
    this.yaw += clamp(wrapAngle(wantYaw - this.yaw), -rate, rate);
    this.pitch = clamp(this.pitch + clamp(wantPitch - this.pitch, -rate, rate), -1.5, 1.5);

    this.stuckLeft -= dt;
    if (this.stuckLeft <= 0) {
      this.stuckLeft = 1.5;
      if (moving && Math.hypot(me.x - this.stuckX, me.z - this.stuckZ) < 0.35) {
        this.path = [];
        this.goal = null;
        this.jumpLeft = 0.4;
      }
      this.stuckX = me.x;
      this.stuckZ = me.z;
    }
    this.jumpLeft -= dt;
    const jump = this.jumpLeft > 0 || (visible && me.weapon !== SNIPER && this.rnd() < 0.004);

    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    const fwd = -sy * moveX + -cy * moveZ;
    const side = cy * moveX + -sy * moveZ;
    const len = Math.hypot(fwd, side);
    const n = len > 1 ? len : 1;
    const input: MoveInput = { fwd: fwd / n, side: side / n, yaw: this.yaw, jump, sprint: !visible && moving, crouch: false };
    return { input, pitch: this.pitch, fire, weapon, reload: me.mag === 0, target: visible ? this.target : -1, lob: visible ? null : this.lobAt(me) };
  }

  // Somebody seen a moment ago and now behind cover, at a range where a grenade is worth it.
  private lobAt(me: SelfView): Spot | null {
    const g = this.lastSeen;
    if (!g || (me.nades ?? 0) <= 0 || this.nadeLeft > 0 || this.lastSeenAge < 0.5 || this.lastSeenAge > 3) return null;
    const d = Math.hypot(g.x - me.x, g.z - me.z);
    if (d < 9 || d > 30 || this.nadeRnd() > 0.02) return null;
    this.nadeLeft = 14 + this.nadeRnd() * 12;
    this.lastSeenAge = 99;
    return g;
  }

  private sees(me: SelfView, t: Other): boolean {
    const dx = t.x - me.x;
    const dz = t.z - me.z;
    const dist = Math.hypot(dx, dz);
    if (dist > this.world.sight * (t.crouch ? 0.6 : 1)) return false;
    const ang = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - this.yaw));
    if (dist > 5 && ang > 75 * DEG) return false;
    return lineOfSight(this.world, me.x, me.y + eyeHeight(me.crouch), me.z, t.x, t.y + 1.2, t.z);
  }

  private pickTarget(me: SelfView, others: Other[]): void {
    let best = -1;
    let bd = Infinity;
    for (const o of others) {
      const d = Math.hypot(o.x - me.x, o.z - me.z);
      if (d < bd && this.sees(me, o)) {
        bd = d;
        best = o.slot;
      }
    }
    if (best !== this.target) {
      this.target = best;
      this.reactLeft = 0.25 + (1 - this.skill) * 0.55 + this.rnd() * 0.2 + (this.world.loadout[0] === SNIPER ? 0.9 : 0);
    }
  }

  private roam(me: SelfView): void {
    if (this.goal && this.pathIdx < this.path.length) return;
    let pick = this.nav.length > 0 ? this.nav[Math.floor(this.rnd() * this.nav.length)] : null;
    // On a map with decks, high ground is what gets fought over, so a bot picks the higher of a few places.
    for (let i = 0; this.world.tall && pick && i < 1; i++) {
      const other = this.nav[Math.floor(this.rnd() * this.nav.length)];
      if (other.links.length > 0 && other.y > pick.y) pick = other;
    }
    if (!pick || pick.links.length === 0) return;
    this.goal = { x: pick.x, y: pick.y, z: pick.z };
    this.setPath(me, pick.x, pick.y, pick.z);
  }

  private followPathTo(me: SelfView, x: number, y: number, z: number): void {
    const g = this.goal;
    if (g && Math.hypot(g.x - x, g.z - z) < 4 && this.pathIdx < this.path.length) return;
    this.goal = { x, y, z };
    this.setPath(me, x, y, z);
  }

  private setPath(me: SelfView, x: number, y: number, z: number): void {
    this.path = findPath(this.nav, nearestNode(this.nav, me.x, me.y, me.z), nearestNode(this.nav, x, y, z));
    this.pathIdx = 0;
  }

  private waypointDir(me: SelfView): [number, number] {
    while (this.pathIdx < this.path.length) {
      const n = this.nav[this.path[this.pathIdx]];
      const d = Math.hypot(n.x - me.x, n.z - me.z);
      if (d < Math.max(0.7, this.world.navSpacing * 0.3) && Math.abs(n.y - me.y) < Math.max(0.8, this.world.navSpacing * 0.4)) this.pathIdx++;
      else return [(n.x - me.x) / d, (n.z - me.z) / d];
    }
    if (this.goal && this.path.length === 0) {
      const d = Math.hypot(this.goal.x - me.x, this.goal.z - me.z);
      if (d > 1) return [(this.goal.x - me.x) / d, (this.goal.z - me.z) / d];
    }
    return [0, 0];
  }
}

function nearestSpot(spots: Spot[], me: Spot): Spot | null {
  let best: Spot | null = null;
  let bd = Infinity;
  for (const s of spots) {
    const d = Math.hypot(s.x - me.x, s.z - me.z) + Math.abs(s.y - me.y) * 4;
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}
