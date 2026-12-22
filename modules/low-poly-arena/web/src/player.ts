import { SIM_DT } from './consts.ts';
import { BLADE, breathSteady, breathSway, eyeHeight, kickScale, loadedBy, looseness, MELEE, reloadFor, RIFLE, SHOT_ANGLE, shotGap, SHOTGUN, STAB, type WeaponDef, WEAPONS } from './combat.ts';
import { GrenadeHand } from './grenadehand.ts';
import type { GrenadeThrow } from './grenades.ts';
import { BLADE_PACE, lungeOf, LUNGE_CONE, LUNGE_SEEK, Melee } from './melee.ts';
import { newBody, stepBody, type Body } from './physics.ts';
import { wrapAngle } from './util.ts';
import { clamp } from '../../../../web-shared/src/util.ts';
import type { ShotClaim } from './wire.ts';
import type { World } from './world.ts';
import { ZipRide, type ZipNews } from './zipline.ts';
import { patternPause, recoilStep, recoverRate } from './weapons/recoil.ts';

export interface PlayerInput {
  fwd: number;
  side: number;
  jump: boolean;
  sprint: boolean;
  crouch: boolean;
  fire: boolean;
  reload: boolean;
  weapon: number;
  aim: boolean;
  // Hold to cook a grenade and let go to throw it, and a press to grab or leave a zipline.
  grenade?: boolean;
  zip?: boolean;
  // The use key, for modes that have things to use.
  use?: boolean;
  // The quick strike, whatever is in hand.
  melee?: boolean;
  // A reward card taken with the 1, 2 or 3 key: 1 to 3, once per press.
  pick?: number;
}

export const IDLE_INPUT: PlayerInput = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };

const AIM_SECONDS = 0.16;
const AIM_SPEED = 0.5;

export interface StepResult {
  shots: ShotClaim[]; fired: boolean; meleed: boolean; reloadStarted: boolean; jumped: boolean; slid: boolean; climbed: boolean;
  // Pulled the trigger on an empty gun.
  dry: boolean;
  // A shot ended a one-at-a-time reload early.
  reloadCut: boolean;
  // Downward speed when the feet met the ground this step, or 0.
  landed: number;
  threw: GrenadeThrow | null;
  pinned: boolean;
  zip: ZipNews | null;
}

// A press made this soon before the gun is ready still fires, so a quick tap on a slow weapon is not lost.
const FIRE_BUFFER_MS = 220;

// The most the shown steadiness may change in a second.
const STEADY_PACE = 2;

export class LocalPlayer {
  body: Body = newBody(0, 0, 0);
  prev = { x: 0, y: 0, z: 0 };
  yaw = 0;
  pitch = 0;
  // Recoil: how far the gun has pushed the view, and the part of the last kick still to come.
  punchP = 0;
  punchY = 0;
  private kickP = 0;
  private kickY = 0;
  // Shots of the trigger pull under way, which a spinning or steadying gun winds up by.
  private burst = 0;
  // Where the next shot is on the weapon's recoil pattern; it outlives a release, so quick taps climb it too.
  private patternAt = 0;
  // Where the camera really was when it was last drawn, so a shot leaves from under the crosshair.
  sight: { x: number; y: number; z: number; pitch: number } | null = null;
  readonly hand = new GrenadeHand();
  readonly rope = new ZipRide();
  readonly melee = new Melee();
  // The nearest enemy on this page's screen, set each frame, so a swing can pull towards them.
  lungeAt: { x: number; z: number } | null = null;
  swingKind = 0;
  weapon = RIFLE;
  loadout = [RIFLE, SHOTGUN];
  mag = WEAPONS.map((w) => w.mag);
  reserve = WEAPONS.map((w) => w.reserve);
  // A mode with no ammo shortage: reloads never use up the reserve.
  infiniteAmmo = false;
  // 0 from the hip, 1 fully aimed.
  aim = 0;
  reloadLeft = 0;
  // How long the reload now under way was set to take.
  reloadLen = 1;
  // A share of a weapon's reload time, for a mode that makes it quicker.
  reloadScale = 1;
  // A share of walking pace; a downed player in the survival mode drags themselves along at a fraction of it.
  crawl = 1;
  switchLeft = 0;
  lastFireMs = -1e9;
  alive = false;
  placed = false;
  rc = 0;
  stepOffset = 0;
  // Metres covered on foot; footsteps and the bob of the gun both follow it.
  walked = 0;
  private shotN = 0;
  private fireHeld = false;
  // When the gun may fire again, the rest of a burst already under way, and when the trigger was last pressed.
  private readyAtMs = 0;
  private burstLeft = 0;
  private aimedFor = 0;
  private aimClock = 0;
  // The steadiness the picture shows, and every shot leaves along the picture: the real one, eased at a bounded pace both ways so the view never snaps.
  private shownSteady = 0;
  private pressedMs = -1e9;
  // How long the current reload has run.
  private reloadedFor = 0;
  // Reloads begun, so the host sees a new one that follows another within a single message.
  reloads = 0;
  private wasGround = true;

  get reloading(): boolean {
    return this.reloadLeft > 0;
  }

  // `alpha` is how far between the last tick and the next the picture is; a shot is read at the tick itself.
  viewYaw(alpha = 1): number {
    return this.yaw + this.punchY + this.sway(alpha, this.shownSteady)[0];
  }

  viewPitch(alpha = 1): number {
    return clamp(this.pitch + this.punchP + this.sway(alpha, this.shownSteady)[1], -1.55, 1.55);
  }

  private sway(alpha: number, steady: number): [number, number] {
    const w = WEAPONS[this.weapon];
    return w.breath ? breathSway(w, this.aim, steady, this.aimClock - (1 - alpha) * SIM_DT) : [0, 0];
  }

  eye(): [number, number, number] {
    return [this.body.x, this.body.y + eyeHeight(this.body.crouch), this.body.z];
  }

  look(dyaw: number, dpitch: number): void {
    // Pulling against the recoil uses it up, so the view does not sink below the target once it settles.
    const eatP = dpitch < 0 ? Math.min(-dpitch, Math.max(0, this.punchP)) : 0;
    const eatY = dyaw * this.punchY < 0 ? Math.sign(dyaw) * Math.min(Math.abs(dyaw), Math.abs(this.punchY)) : 0;
    this.punchP -= eatP;
    this.punchY += eatY;
    this.yaw += dyaw - eatY;
    this.pitch = clamp(this.pitch + dpitch + eatP, -1.5, 1.5);
  }

  place(x: number, y: number, z: number, yaw: number, rc: number): void {
    this.body = newBody(x, y, z);
    this.prev = { x, y, z };
    this.yaw = yaw;
    this.pitch = 0;
    this.punchP = 0;
    this.punchY = 0;
    this.kickP = 0;
    this.kickY = 0;
    this.calmDown();
    this.burstLeft = 0;
    this.readyAtMs = 0;
    this.sight = null;
    this.rc = rc;
    this.placed = true;
    this.stepOffset = 0;
    this.hand.reset();
    this.rope.reset();
    this.melee.reset();
  }

  // A new map: forget the old place and take the weapons that map hands out.
  equip(loadout: number[]): void {
    this.loadout = loadout;
    this.weapon = loadout[0];
    this.calmDown();
    this.alive = false;
    this.placed = false;
    this.aim = 0;
    this.refill();
  }

  // Every gun carried is full, in the magazine and out of it.
  get stocked(): boolean {
    return this.loadout.every((w) => WEAPONS[w].melee === true || (this.mag[w] >= WEAPONS[w].mag && this.reserve[w] >= WEAPONS[w].reserve));
  }

  // The weapons chosen for this life: the first is in hand.
  arm(loadout: number[]): void {
    this.loadout = loadout;
    this.weapon = loadout[0];
    this.calmDown();
    this.aim = 0;
  }

  // The host handed over a weapon and nothing else may be held.
  give(weapon: number): void {
    this.loadout = [weapon];
    this.weapon = weapon;
    this.calmDown();
    this.aim = 0;
    this.switchLeft = WEAPONS[this.weapon].draw ?? 0.35;
    this.refill();
  }

  refill(): void {
    this.mag = WEAPONS.map((w) => w.mag);
    this.reserve = WEAPONS.map((w) => w.reserve);
    this.reloadLeft = 0;
    this.hand.refill();
  }

  // The camera's own spot while it is near the body; the plain eye otherwise.
  private muzzleLine(): [number, number, number] {
    const eye = this.eye();
    const s = this.sight;
    return s && Math.hypot(s.x - eye[0], s.y - eye[1], s.z - eye[2]) < 0.7 ? [s.x, s.y, s.z] : eye;
  }

  // The way to lunge: at somebody in front when there is one, otherwise straight ahead.
  private seek(): number {
    const t = this.lungeAt;
    if (!t) return this.yaw;
    const dx = t.x - this.body.x;
    const dz = t.z - this.body.z;
    const to = Math.atan2(-dx, -dz);
    return Math.hypot(dx, dz) < LUNGE_SEEK && Math.abs(wrapAngle(to - this.yaw)) < LUNGE_CONE ? to : this.yaw;
  }

  // A swing leaves at once: the view lunges ahead and the host is told with a shot claim of the blade or the quick strike.
  private strike(res: StepResult, nowMs: number, rnd: () => number, seenAt: number, w: number): void {
    const b = this.body;
    if (b.onGround) {
      const heading = this.seek();
      const lunge = lungeOf(w);
      const ahead = -Math.sin(heading) * b.vx - Math.cos(heading) * b.vz;
      const push = clamp(lunge + 1 - ahead, 0, lunge);
      b.vx -= Math.sin(heading) * push;
      b.vz -= Math.cos(heading) * push;
    }
    this.reloadLeft = 0;
    const o = this.muzzleLine();
    this.lastFireMs = nowMs;
    res.meleed = true;
    res.shots.push({
      n: ++this.shotN & 0xffffff, w,
      o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)],
      yaw: Math.round(wrapAngle(this.viewYaw()) * SHOT_ANGLE),
      pitch: Math.round(clamp(this.viewPitch() + (this.sight?.pitch ?? 0), -1.55, 1.55) * SHOT_ANGLE),
      seed: Math.floor(rnd() * 0xffffffff),
      at: seenAt,
    });
  }

  private followSteady(dt: number): void {
    if (this.aim <= 0) this.shownSteady = 0;
    else this.shownSteady += clamp(this.steadiness() - this.shownSteady, -STEADY_PACE * dt, STEADY_PACE * dt);
  }

  // 1 when a scoped weapon is held still, 0 when it is drifting.
  steadiness(): number {
    return breathSteady(this.aimedFor);
  }

  // The weapon's own pattern for the first shots of a held trigger, so it can be learned, then a cone.
  private kick(w: WeaponDef, rnd: () => number, sinceLast: number): void {
    const steady = (1 - 0.3 * this.aim) * (this.body.crouch && this.body.onGround ? 0.8 : 1) * (Math.PI / 180);
    const handling = kickScale(w, this.burst, sinceLast);
    const [up, side] = recoilStep(w, this.patternAt++, rnd);
    this.kickP += up * steady * handling;
    this.kickY += side * steady * handling;
    this.burst++;
  }

  private recoil(nowMs: number, dt: number): void {
    const push = 1 - Math.exp(-60 * dt);
    this.punchP += this.kickP * push;
    this.punchY += this.kickY * push;
    this.kickP -= this.kickP * push;
    this.kickY -= this.kickY * push;
    const w = WEAPONS[this.weapon];
    const settling = nowMs - this.lastFireMs > w.interval * 1000 + 40 || w.interval > 0.5;
    const ease = Math.exp(-(settling ? recoverRate(w) : 1.2) * dt);
    this.punchP *= ease;
    this.punchY *= ease;
  }

  // The grenade hand; true while it is busy, and the gun waits.
  private throwStep(world: World, input: PlayerInput, dt: number, res: StepResult): boolean {
    const can = this.reloadLeft === 0 && this.switchLeft === 0;
    const news = this.hand.step(!!input.grenade, can, dt);
    res.pinned = news.pinned;
    if (news.release) {
      const b = this.body;
      res.threw = this.hand.throwFrom(world, this.muzzleLine(), this.viewYaw(), this.viewPitch(), [b.vx, b.vy, b.vz]);
    }
    return this.hand.busy;
  }

  // Which blow the buttons ask for: the blade cuts on fire and thrusts on aim, anything else takes the quick strike on its key.
  private swingWanted(input: PlayerInput): number {
    if (this.weapon !== BLADE) return input.melee ? MELEE : 0;
    return input.aim && !input.melee ? STAB : input.melee || input.fire ? BLADE : 0;
  }

  // A shot into a one-at-a-time reload keeps the rounds already loaded and ends the reload there.
  private cutReloadShort(w: WeaponDef, input: PlayerInput, res: StepResult): void {
    if (this.reloadLeft <= 0 || !w.shell || !input.fire || this.fireHeld) return;
    const loaded = loadedBy(w, this.mag[this.weapon], this.reloadedFor / this.reloadScale);
    const got = this.infiniteAmmo ? loaded : Math.min(loaded, this.reserve[this.weapon]);
    if (this.mag[this.weapon] + got === 0) return;
    this.mag[this.weapon] += got;
    if (!this.infiniteAmmo) this.reserve[this.weapon] -= got;
    this.reloadLeft = 0;
    res.reloadCut = true;
  }

  // A reload or another weapon in hand starts the wind-up and the recoil pattern over.
  private calmDown(): void {
    this.burst = 0;
    this.patternAt = 0;
  }

  private fireOne(w: WeaponDef, nowMs: number, rnd: () => number, seenAt: number, res: StepResult): void {
    const sinceLast = (nowMs - this.lastFireMs) / 1000;
    if (sinceLast > patternPause(w)) this.patternAt = 0;
    this.lastFireMs = nowMs;
    this.mag[this.weapon]--;
    const second = this.burstLeft > 0;
    if (second) this.burstLeft--;
    else if (w.burst) this.burstLeft = w.burst - 1;
    this.readyAtMs = nowMs + shotGap(w, this.burst, this.burstLeft) * 1000;
    this.pressedMs = -1e9;
    const o = this.muzzleLine();
    const loose = (looseness(w, this.aim, Math.hypot(this.body.vx, this.body.vz), this.body.onGround, this.body.crouch) * Math.PI) / 180;
    const turn = rnd() * Math.PI * 2;
    const miss = Math.sqrt(rnd()) * loose;
    res.shots.push({
      n: ++this.shotN & 0xffffff,
      w: this.weapon,
      o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)],
      yaw: Math.round(wrapAngle(this.viewYaw() + Math.cos(turn) * miss) * SHOT_ANGLE),
      pitch: Math.round(clamp(this.viewPitch() + (this.sight?.pitch ?? 0) + Math.sin(turn) * miss, -1.55, 1.55) * SHOT_ANGLE),
      seed: Math.floor(rnd() * 0xffffffff),
      at: seenAt,
    });
    res.fired = true;
    this.kick(w, rnd, sinceLast);
  }

  step(world: World, input: PlayerInput, nowMs: number, dt: number, rnd: () => number, seenAt = 0): StepResult {
    const res: StepResult = { shots: [], fired: false, meleed: false, reloadStarted: false, reloadCut: false, jumped: false, slid: false, climbed: false, dry: false, landed: 0, threw: null, pinned: false, zip: null };
    this.prev = { x: this.body.x, y: this.body.y, z: this.body.z };
    this.recoil(nowMs, dt);
    this.stepOffset *= Math.exp(-14 * dt);
    if (!this.alive || !this.placed) {
      this.aim = 0;
      this.hand.reset();
      this.rope.reset();
      return res;
    }
    const aiming = input.aim && WEAPONS[this.weapon].zoom.length > 0 && this.reloadLeft === 0 && this.switchLeft === 0 && !this.melee.busy;
    this.aim = clamp(this.aim + (aiming ? dt : -dt) / (WEAPONS[this.weapon].aimSecs ?? AIM_SECONDS), 0, 1);
    this.aimedFor = aiming && this.aim >= 1 ? this.aimedFor + dt : 0;
    this.aimClock = this.aim > 0 ? this.aimClock + dt : 0;
    this.followSteady(dt);
    const pace = (aiming ? AIM_SPEED : 1) * this.crawl;
    const boost = this.weapon === BLADE ? BLADE_PACE : WEAPONS[this.weapon].pace ?? 1;

    const yBefore = this.body.y;
    const groundBefore = this.body.onGround;
    const fall = -this.body.vy;
    const ride = this.rope.step(world, this.body, input, this.yaw, dt);
    res.zip = ride.attached || ride.left ? ride : null;
    const news = ride.drove ? { jumped: false, slid: false, climbed: false } : stepBody(world, this.body, { fwd: input.fwd * pace, side: input.side * pace, yaw: this.yaw, jump: input.jump && this.crawl === 1, sprint: input.sprint && !aiming && this.crawl === 1, crouch: input.crouch || this.crawl < 1, boost }, dt);
    if (groundBefore && this.body.onGround && this.body.y - yBefore > 0.04) this.stepOffset -= this.body.y - yBefore;
    Object.assign(res, news);
    if (!this.wasGround && this.body.onGround && !news.climbed) res.landed = Math.max(0.1, fall);
    if (groundBefore && this.body.onGround) this.walked += Math.hypot(this.body.x - this.prev.x, this.body.z - this.prev.z);
    this.wasGround = this.body.onGround;

    this.switchLeft = Math.max(0, this.switchLeft - dt);
    const handsFull = this.throwStep(world, input, dt, res) || this.melee.busy;
    const kind = this.swingWanted(input);
    const fresh = kind !== 0 && kind !== this.swingKind;
    this.swingKind = kind;
    if (this.melee.step(fresh, !this.hand.busy && this.switchLeft === 0, dt, kind || MELEE)) this.strike(res, nowMs, rnd, seenAt, kind);
    if (!handsFull && input.weapon >= 0 && input.weapon !== this.weapon && this.loadout.includes(input.weapon)) {
      this.weapon = input.weapon;
      this.calmDown();
      this.reloadLeft = 0;
      this.switchLeft = WEAPONS[this.weapon].draw ?? 0.35;
    }
    const w = WEAPONS[this.weapon];
    if (this.reloadLeft > 0) {
      this.reloadLeft -= dt;
      this.reloadedFor += dt;
      if (this.reloadLeft <= 0) {
        const take = Math.min(w.mag - this.mag[this.weapon], this.reserve[this.weapon]);
        this.mag[this.weapon] += take;
        if (!this.infiniteAmmo) this.reserve[this.weapon] -= take;
        this.reloadLeft = 0;
      }
    } else if (!handsFull && (input.reload || this.mag[this.weapon] === 0) && this.mag[this.weapon] < w.mag && this.reserve[this.weapon] > 0 && this.switchLeft === 0) {
      this.reloadLen = reloadFor(w, this.mag[this.weapon]) * this.reloadScale;
      this.reloadLeft = this.reloadLen;
      this.reloadedFor = 0;
      this.reloads = (this.reloads + 1) & 255;
      this.burstLeft = 0;
      this.calmDown();
      res.reloadStarted = true;
    }
    this.cutReloadShort(w, input, res);
    const busy = handsFull || this.melee.busy;
    if (busy) this.burstLeft = 0;

    if (!input.fire && this.burstLeft === 0) this.burst = 0;
    if (input.fire && !this.fireHeld) this.pressedMs = nowMs;
    const wantFire = !busy && !w.melee && (this.burstLeft > 0 || (input.fire && (w.auto || !this.fireHeld)) || (!w.auto && nowMs - this.pressedMs < FIRE_BUFFER_MS && nowMs > this.pressedMs));
    res.dry = input.fire && !this.fireHeld && !handsFull && !w.melee && this.mag[this.weapon] === 0;
    this.fireHeld = input.fire;
    if (wantFire && this.reloadLeft === 0 && this.switchLeft === 0 && this.mag[this.weapon] > 0 && nowMs >= this.readyAtMs) {
      this.fireOne(w, nowMs, rnd, seenAt, res);
    } else if (this.burstLeft > 0 && (this.mag[this.weapon] === 0 || this.reloadLeft > 0 || this.switchLeft > 0)) this.burstLeft = 0;
    return res;
  }
}
