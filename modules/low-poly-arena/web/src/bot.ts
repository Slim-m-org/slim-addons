import { hiddenByThicket } from './concealment.ts';
import { SPECS, BOT_CLOSE } from './weapons/specs.ts';
import { BLADE, eyeHeight, lineOfSight, SNIPER, WEAPONS } from './combat.ts';
import { recoverRate } from './weapons/recoil.ts';
import type { NavNode } from './nav.ts';
import { stepBody, type Body, type MoveInput } from './physics.ts';
import { BotWalker, type Spot } from './botwalk.ts';
import { LEVEL_NORMAL, profileOf, type BotProfile } from './botlevel.ts';
import { wrapAngle } from './util.ts';
import { clamp, mulberry32 } from '../../../../web-shared/src/util.ts';
import type { World } from './world.ts';

export type { Spot };
export interface Other { slot: number; x: number; y: number; z: number; crouch: boolean }
export interface SelfView { x: number; y: number; z: number; crouch: boolean; hp: number; weapon: number; mag: number; nades?: number; fixed?: boolean }

export interface BotOutput {
  input: MoveInput;
  pitch: number;
  fire: boolean;
  weapon: number;
  reload: boolean;
  target: number;
  // Somebody a grenade should land near: hidden behind cover, or standing out in the open.
  lob: Spot | null;
  // Press the zipline key this frame.
  zip: boolean;
}

const DEG = Math.PI / 180;
// The host fires a bot's gun no faster than this many times the weapon's own interval.
const BOT_RATE = 1.8;
// Through a scope the aim error shrinks to this, but starts this many times wider when somebody comes into it and settles over these seconds.
const SCOPED = 0.2;
const UNSETTLED = 1.5;
const SETTLE_S = 3;
// Closer than this a sniper bot does not use its scope.
const SCOPE_RANGE = 14;

interface Track { x: number; z: number; speed: number }

// Where the mode wants a bot. An urgent order is kept while fighting: the bot shoots on the way and never chases or hides.
export interface BotOrder { x: number; y: number; z: number; look: { x: number; z: number }; near: number; urgent?: boolean;
  // An enemy the mode wants dealt with first, by slot, wherever the nearest one is.
  prey?: number }

// A bot is only a brain: the owner applies its inputs with the same movement and shot code as a person.
export class BotBrain {
  yaw: number;
  pitch = 0;
  readonly skill: number;
  readonly level: number;
  private readonly profile: BotProfile;
  private readonly walker: BotWalker;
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
  private recoil = 0;
  // Rounds in the bolt rifle at the last step, which tell when it was fired, and seconds since somebody came into the scope.
  private boltMag = 0;
  private onTarget = 0;
  private burstLeft = 0;
  private pauseLeft = 0;
  private tracks = new Map<number, Track>();
  private jumpPressed = false;
  private mySpeed = 0;
  private lastX = 0;
  private lastZ = 0;
  // A bot on a mission keeps heading for where it was going while it fights, and does not chase.
  private mission = false;
  private cover: { spot: Spot; hold: number } | null = null;
  private coverCooldown = 0;
  // Its own stream, so choosing to throw never changes how the bot moves and aims.
  private readonly nadeRnd: () => number;
  private nadeLeft: number;
  // Set by the mode before each think; with none the bot roams.
  order: BotOrder | null = null;

  constructor(private readonly world: World, nav: NavNode[], private readonly rnd: () => number, skill: number, yaw = 0, level = LEVEL_NORMAL) {
    this.skill = skill;
    this.yaw = yaw;
    this.level = level;
    this.profile = profileOf(level);
    this.walker = new BotWalker(world, nav, rnd);
    this.nadeRnd = mulberry32(Math.floor(skill * 4294967295));
    this.nadeLeft = (6 + this.nadeRnd() * 9) / this.profile.nades;
  }

  get riding(): boolean {
    return this.walker.riding;
  }

  respawn(yaw: number): void {
    this.yaw = yaw;
    this.walker.reset();
    this.cover = null;
    this.lastSeen = null;
    this.lastSeenAge = 99;
    this.target = -1;
    this.recoil = 0;
  }

  // Applies one step of the bot's own movement: a cable ride when it is on one, otherwise the ordinary walk.
  move(body: Body, out: BotOutput, dt: number): void {
    const ride = this.walker.rope.step(this.world, body, { zip: out.zip, jump: out.input.jump }, out.input.yaw, dt);
    if (!ride.drove) stepBody(this.world, body, out.input, dt);
  }

  // 0 for a bot with the lowest skill of its level and 1 for the highest.
  private get rank(): number {
    const p = this.profile;
    return clamp((this.skill - p.skillMin) / Math.max(0.01, p.skillMax - p.skillMin), 0, 1);
  }

  think(dt: number, me: SelfView, others: Other[], health: Spot[]): BotOutput {
    const p = this.profile;
    this.track(dt, me, others);
    this.thinkLeft -= dt;
    this.lastSeenAge += dt;
    this.coverCooldown -= dt;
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
    this.onTarget += dt;
    this.nadeLeft -= dt;
    this.errLeft -= dt;
    const tspeed = tgt ? this.tracks.get(tgt.slot)?.speed ?? 0 : 0;
    const dist0 = tgt ? Math.hypot(tgt.x - me.x, tgt.z - me.z) : 0;
    if (this.errLeft <= 0) this.resampleError(me, dist0, tspeed);

    let moveX = 0;
    let moveZ = 0;
    let moving = false;
    let fire = false;
    let crouch = false;
    let weapon = me.weapon;
    const eyeY = me.y + eyeHeight(me.crouch);
    let wantYaw = this.yaw;
    let wantPitch = this.pitch;
    let zip = false;
    const hurt = me.hp < p.coverHp;
    const threat = visible && tgt ? tgt : this.lastSeenAge < 3 ? this.lastSeen : null;
    if (hurt && threat && !this.cover && this.coverCooldown <= 0 && !this.walker.riding) this.seekCover(me, threat);
    if (!hurt && this.cover) this.cover = null;
    // Seen while holding a spot that was meant to hide it, the bot gives the spot up sooner.
    if (this.cover && this.atCover(me)) this.cover.hold -= visible ? dt * 3 : dt;
    if (this.cover && this.cover.hold <= 0) {
      this.cover = null;
      this.coverCooldown = 7;
    }
    const urgent = this.order?.urgent === true ? this.order : null;
    if (urgent) this.cover = null;

    if (visible && tgt) {
      const dx = tgt.x - me.x;
      const dz = tgt.z - me.z;
      const dist = Math.hypot(dx, dz);
      const aimY = tgt.y + (tgt.crouch ? 0.8 : 1.3);
      wantYaw = Math.atan2(-dx, -dz) + this.errYaw;
      wantPitch = Math.atan2(aimY - eyeY, dist) + this.errPitch + this.recoil * DEG;
      const [main, close] = this.world.loadout;
      const sniping = main === SNIPER && dist >= SCOPE_RANGE;
      if (!me.fixed) weapon = dist < (SPECS[main].bot?.closeBelow ?? BOT_CLOSE) ? close : main;
      const err = Math.abs(wrapAngle(wantYaw - this.yaw));
      const aligned = err < (sniping ? 0.3 : 2.5 + (1 - this.rank) * 3) * DEG;
      fire = this.burst(dt, this.reactLeft <= 0 && aligned && dist < (SPECS[weapon].bot?.fireWithin ?? Infinity), weapon);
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
      if (urgent) {
        const there = this.atOrder(me);
        if (!there) this.walker.goTo(me, urgent.x, urgent.y, urgent.z);
        const s = there ? null : this.walker.steer(dt, me);
        moveX = s?.dir[0] ?? 0;
        moveZ = s?.dir[1] ?? 0;
        zip = s?.zip ?? false;
      } else if (this.cover && !this.atCover(me)) {
        const s = this.walker.steer(dt, me);
        moveX = s.dir[0];
        moveZ = s.dir[1];
      } else if (dist > 26 && !sniping) {
        this.walker.goTo(me, tgt.x, tgt.y, tgt.z);
        const s = this.walker.steer(dt, me);
        moveX = s.dir[0];
        moveZ = s.dir[1];
        zip = s.zip;
        if (s.yaw !== null) this.yaw = s.yaw;
      } else if (this.mission && dist > 9 && !sniping && this.walker.hasPath) {
        const s = this.walker.steer(dt, me);
        moveX = s.dir[0];
        moveZ = s.dir[1];
        zip = s.zip;
        if (s.yaw !== null) this.yaw = s.yaw;
      } else {
        moveX = ux * along + -uz * this.strafe * 0.8;
        moveZ = uz * along + ux * this.strafe * 0.8;
      }
      if (this.cover && this.atCover(me)) {
        moveX = 0;
        moveZ = 0;
        crouch = true;
      }
      moving = Math.hypot(moveX, moveZ) > 0.01 && (!sniping || this.strafe !== 0);
    } else {
      this.burst(dt, false, weapon);
      const held = this.cover !== null && this.atCover(me);
      const posted = this.cover === null && this.atOrder(me);
      if (held && this.cover) {
        crouch = true;
        if (this.lastSeen) wantYaw = Math.atan2(-(this.lastSeen.x - me.x), -(this.lastSeen.z - me.z));
      } else if (posted && this.order) {
        wantYaw = Math.atan2(-(this.order.look.x - me.x), -(this.order.look.z - me.z));
        wantPitch = 0;
      } else {
        const wantsHealth = me.hp < 45 && !this.cover ? nearestSpot(health, me) : null;
        const chase = this.lastSeen !== null && this.lastSeenAge < 4 && !this.mission && !urgent ? this.lastSeen : null;
        const goal = this.cover ? this.cover.spot : wantsHealth ?? chase ?? this.order;
        if (goal) this.walker.goTo(me, goal.x, goal.y, goal.z);
        else this.walker.roam(me);
        const s = this.walker.steer(dt, me);
        moveX = s.dir[0];
        moveZ = s.dir[1];
        zip = s.zip;
        if (s.yaw !== null) this.yaw = s.yaw;
        moving = Math.hypot(s.dir[0], s.dir[1]) > 0.01;
        if (moving) {
          wantYaw = Math.atan2(-moveX, -moveZ);
          wantPitch = 0;
        }
      }
    }

    const rate = (p.turnBase + this.rank * p.turnSkill) * DEG * dt;
    this.yaw += clamp(wrapAngle(wantYaw - this.yaw), -rate, rate);
    this.pitch = clamp(this.pitch + clamp(wantPitch - this.pitch, -rate, rate), -1.5, 1.5);
    this.recoil = me.weapon === SNIPER ? this.boltKick(me.mag, dt) : clamp(this.recoil + (fire ? p.recoil * dt : -p.recover * dt), 0, 7);

    const unstick = this.walker.watch(dt, me, moving);
    if (unstick.side !== 0) {
      moveX += unstick.side * 0.8;
      moving = true;
    }
    const wantJump = !this.walker.riding && (unstick.jump || (visible && me.weapon !== SNIPER && this.rnd() < 0.004));
    // A jump needs a fresh press, so a bot that wants to keep jumping lets go every other tick.
    const jump = wantJump && !this.jumpPressed;
    this.jumpPressed = jump;

    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    const fwd = -sy * moveX + -cy * moveZ;
    const side = cy * moveX + -sy * moveZ;
    const len = Math.hypot(fwd, side);
    const n = len > 1 ? len : 1;
    const crawl = this.walker.crawling && moving;
    const input: MoveInput = { fwd: fwd / n, side: side / n, yaw: this.yaw, jump, sprint: !visible && moving && !crawl, crouch: crouch || crawl };
    const holding = this.cover !== null && this.atCover(me);
    return {
      input, pitch: this.pitch, fire, weapon, zip,
      reload: me.mag === 0 || (holding && !visible && me.mag < WEAPONS[me.weapon].mag * 0.6),
      target: visible ? this.target : -1,
      lob: this.lobAt(me, visible ? tgt : undefined, tspeed),
    };
  }

  // A bolt rifle kicks once a shot and settles as it does for a person, however long the bot keeps its finger on the trigger.
  private boltKick(mag: number, dt: number): number {
    const fired = mag < this.boltMag;
    this.boltMag = mag;
    return (fired ? WEAPONS[SNIPER].kick : this.recoil) * Math.exp(-recoverRate(WEAPONS[SNIPER]) * dt);
  }

  private track(dt: number, me: SelfView, others: Other[]): void {
    this.mySpeed = Math.hypot(me.x - this.lastX, me.z - this.lastZ) / Math.max(dt, 1e-3);
    this.lastX = me.x;
    this.lastZ = me.z;
    for (const o of others) {
      const t = this.tracks.get(o.slot);
      if (t) {
        const v = Math.min(12, Math.hypot(o.x - t.x, o.z - t.z) / Math.max(dt, 1e-3));
        t.speed += (v - t.speed) * Math.min(1, dt * 6);
        t.x = o.x;
        t.z = o.z;
      } else this.tracks.set(o.slot, { x: o.x, z: o.z, speed: 0 });
    }
  }

  // Aim error grows with range and with how fast either side is moving; a few uniform draws make it bell shaped.
  private resampleError(me: SelfView, dist: number, tspeed: number): void {
    const p = this.profile;
    this.errLeft = 0.25 + this.rnd() * 0.25;
    const scoped = me.weapon === SNIPER && dist >= SCOPE_RANGE ? SCOPED * (1 + (p.scopeError * UNSETTLED) * Math.exp(-this.onTarget / SETTLE_S)) : 1;
    const base = p.sigma + p.perRange * (dist / 20) + p.perTargetSpeed * tspeed + p.perOwnSpeed * Math.min(this.mySpeed, 8);
    const sigma = base * (1.25 - 0.5 * this.rank) * scoped * DEG;
    const bell = (): number => (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.15;
    this.errYaw = bell() * sigma;
    this.errPitch = bell() * sigma * 0.7;
  }

  // Short bursts with a pause between them; true while a burst is open and the bot has a shot lined up.
  private burst(dt: number, ready: boolean, weapon: number): boolean {
    const p = this.profile;
    if (this.pauseLeft > 0) {
      this.pauseLeft -= dt;
      return false;
    }
    if (!ready) return false;
    if (this.burstLeft <= 0) this.burstLeft = (p.burstMin + this.rnd() * (p.burstMax - p.burstMin)) * WEAPONS[weapon].interval * BOT_RATE;
    this.burstLeft -= dt;
    if (this.burstLeft <= 0) this.pauseLeft = p.pauseMin + this.rnd() * (p.pauseMax - p.pauseMin);
    return true;
  }

  private seekCover(me: SelfView, threat: Spot): void {
    const spot = this.walker.coverFrom(me, threat, (n) => !lineOfSight(this.world, threat.x, threat.y + 1.5, threat.z, n.x, n.y + 1.2, n.z));
    this.coverCooldown = 2;
    if (!spot) return;
    this.cover = { spot, hold: 2.2 + this.rnd() * 1.5 };
    this.walker.goTo(me, spot.x, spot.y, spot.z, true);
  }

  // At the mode's spot, or as near as the walking graph gets to it.
  private atOrder(me: SelfView): boolean {
    const o = this.order;
    if (!o) return false;
    const d = Math.hypot(o.x - me.x, o.z - me.z);
    return d < o.near || (d < 2.5 && !this.walker.hasPath && this.walker.goal !== null);
  }

  private atCover(me: SelfView): boolean {
    const c = this.cover;
    return c !== null && Math.hypot(c.spot.x - me.x, c.spot.z - me.z) < 1.1 && Math.abs(c.spot.y - me.y) < 1;
  }

  // Somebody seen a moment ago and now behind cover, or standing in the open at a range where a grenade is worth it.
  private lobAt(me: SelfView, tgt: Other | undefined, tspeed: number): Spot | null {
    if ((me.nades ?? 0) <= 0 || this.nadeLeft > 0 || me.hp < 25) return null;
    const rate = this.profile.nades;
    if (tgt) {
      const d = Math.hypot(tgt.x - me.x, tgt.z - me.z);
      if (d < 10 || d > 26 || tspeed > 2.5 || this.reactLeft > 0 || this.nadeRnd() > 0.004 * rate) return null;
      this.nadeLeft = (16 + this.nadeRnd() * 12) / rate;
      return { x: tgt.x, y: tgt.y, z: tgt.z };
    }
    const g = this.lastSeen;
    if (!g || this.lastSeenAge < 0.5 || this.lastSeenAge > 3) return null;
    const d = Math.hypot(g.x - me.x, g.z - me.z);
    if (d < 9 || d > 30 || this.nadeRnd() > 0.02 * rate) return null;
    this.nadeLeft = (14 + this.nadeRnd() * 12) / rate;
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
    const eye = me.y + eyeHeight(me.crouch);
    return lineOfSight(this.world, me.x, eye, me.z, t.x, t.y + 1.2, t.z) && !hiddenByThicket(this.world, me.x, eye, me.z, t.x, t.y + 1.2, t.z);
  }

  private pickTarget(me: SelfView, others: Other[]): void {
    let best = -1;
    let bd = Infinity;
    const prey = this.order?.prey;
    for (const o of others) {
      const d = Math.hypot(o.x - me.x, o.z - me.z) - (o.slot === prey ? 1000 : 0);
      if (d < bd && this.sees(me, o)) {
        bd = d;
        best = o.slot;
      }
    }
    if (best !== this.target) {
      const p = this.profile;
      this.target = best;
      this.mission = this.rnd() < 0.75;
      this.reactLeft = p.reactMin + (1 - this.rank) * p.reactSpread * 0.7 + this.rnd() * p.reactSpread * 0.5 + (this.world.loadout[0] === SNIPER || me.weapon === SNIPER ? p.scopeWait : 0);
      this.onTarget = 0;
    }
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
