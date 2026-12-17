import { SHOT_ANGLE, WEAPONS, eyeHeight } from './combat.ts';
import { newBody, stepBody, type Body } from './physics.ts';
import { clamp, wrapAngle } from './util.ts';
import type { ShotClaim } from './wire.ts';
import type { World } from './world.ts';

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
}

export const IDLE_INPUT: PlayerInput = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };

const AIM_SECONDS = 0.16;
const AIM_SPEED = 0.5;

export interface StepResult {
  shots: ShotClaim[]; fired: boolean; reloadStarted: boolean; jumped: boolean; slid: boolean; climbed: boolean;
  // Pulled the trigger on an empty gun.
  dry: boolean;
  // Downward speed when the feet met the ground this step, or 0.
  landed: number;
}

export class LocalPlayer {
  body: Body = newBody(0, 0, 0);
  prev = { x: 0, y: 0, z: 0 };
  yaw = 0;
  pitch = 0;
  punchP = 0;
  punchY = 0;
  weapon = 0;
  loadout = [0, 1];
  mag = WEAPONS.map((w) => w.mag);
  reserve = WEAPONS.map((w) => w.reserve);
  // 0 from the hip, 1 fully aimed.
  aim = 0;
  reloadLeft = 0;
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
  private wasGround = true;

  get reloading(): boolean {
    return this.reloadLeft > 0;
  }

  viewYaw(): number {
    return this.yaw + this.punchY;
  }

  viewPitch(): number {
    return clamp(this.pitch + this.punchP, -1.55, 1.55);
  }

  eye(): [number, number, number] {
    return [this.body.x, this.body.y + eyeHeight(this.body.crouch), this.body.z];
  }

  look(dyaw: number, dpitch: number): void {
    this.yaw += dyaw;
    this.pitch = clamp(this.pitch + dpitch, -1.5, 1.5);
  }

  place(x: number, y: number, z: number, yaw: number, rc: number): void {
    this.body = newBody(x, y, z);
    this.prev = { x, y, z };
    this.yaw = yaw;
    this.pitch = 0;
    this.punchP = 0;
    this.punchY = 0;
    this.rc = rc;
    this.placed = true;
    this.stepOffset = 0;
  }

  // A new map: forget the old place and take the weapons that map hands out.
  equip(loadout: number[]): void {
    this.loadout = loadout;
    this.weapon = loadout[0];
    this.alive = false;
    this.placed = false;
    this.aim = 0;
    this.refill();
  }

  refill(): void {
    this.mag = WEAPONS.map((w) => w.mag);
    this.reserve = WEAPONS.map((w) => w.reserve);
    this.reloadLeft = 0;
  }

  step(world: World, input: PlayerInput, nowMs: number, dt: number, rnd: () => number): StepResult {
    const res: StepResult = { shots: [], fired: false, reloadStarted: false, jumped: false, slid: false, climbed: false, dry: false, landed: 0 };
    this.prev = { x: this.body.x, y: this.body.y, z: this.body.z };
    this.punchP *= Math.exp(-9 * dt);
    this.punchY *= Math.exp(-9 * dt);
    this.stepOffset *= Math.exp(-14 * dt);
    if (!this.alive || !this.placed) {
      this.aim = 0;
      return res;
    }
    const aiming = input.aim && WEAPONS[this.weapon].zoom.length > 0 && this.reloadLeft === 0 && this.switchLeft === 0;
    this.aim = clamp(this.aim + (aiming ? dt : -dt) / AIM_SECONDS, 0, 1);
    const pace = aiming ? AIM_SPEED : 1;

    const yBefore = this.body.y;
    const groundBefore = this.body.onGround;
    const fall = -this.body.vy;
    const news = stepBody(world, this.body, { fwd: input.fwd * pace, side: input.side * pace, yaw: this.yaw, jump: input.jump, sprint: input.sprint && !aiming, crouch: input.crouch }, dt);
    if (groundBefore && this.body.onGround && this.body.y - yBefore > 0.04) this.stepOffset -= this.body.y - yBefore;
    Object.assign(res, news);
    if (!this.wasGround && this.body.onGround && !news.climbed) res.landed = Math.max(0.1, fall);
    if (groundBefore && this.body.onGround) this.walked += Math.hypot(this.body.x - this.prev.x, this.body.z - this.prev.z);
    this.wasGround = this.body.onGround;

    this.switchLeft = Math.max(0, this.switchLeft - dt);
    if (input.weapon >= 0 && input.weapon !== this.weapon && this.loadout.includes(input.weapon)) {
      this.weapon = input.weapon;
      this.reloadLeft = 0;
      this.switchLeft = 0.35;
      this.aim = 0;
    }
    const w = WEAPONS[this.weapon];
    if (this.reloadLeft > 0) {
      this.reloadLeft -= dt;
      if (this.reloadLeft <= 0) {
        const take = Math.min(w.mag - this.mag[this.weapon], this.reserve[this.weapon]);
        this.mag[this.weapon] += take;
        this.reserve[this.weapon] -= take;
        this.reloadLeft = 0;
      }
    } else if ((input.reload || this.mag[this.weapon] === 0) && this.mag[this.weapon] < w.mag && this.reserve[this.weapon] > 0 && this.switchLeft === 0) {
      this.reloadLeft = w.reload;
      res.reloadStarted = true;
    }

    const wantFire = input.fire && (w.auto || !this.fireHeld);
    res.dry = input.fire && !this.fireHeld && this.mag[this.weapon] === 0 && this.reserve[this.weapon] === 0;
    this.fireHeld = input.fire;
    if (wantFire && this.reloadLeft === 0 && this.switchLeft === 0 && this.mag[this.weapon] > 0 && nowMs - this.lastFireMs >= w.interval * 1000) {
      this.lastFireMs = nowMs;
      this.mag[this.weapon]--;
      const o = this.eye();
      const loose = ((w.hipDeg * Math.PI) / 180) * (this.body.onGround ? 1 - this.aim : 1);
      const turn = rnd() * Math.PI * 2;
      const miss = Math.sqrt(rnd()) * loose;
      res.shots.push({
        n: ++this.shotN & 0xffffff,
        w: this.weapon,
        o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)],
        yaw: Math.round(wrapAngle(this.viewYaw() + Math.cos(turn) * miss) * SHOT_ANGLE),
        pitch: Math.round(clamp(this.viewPitch() + Math.sin(turn) * miss, -1.55, 1.55) * SHOT_ANGLE),
        seed: Math.floor(rnd() * 0xffffffff),
      });
      res.fired = true;
      const kick = (w.recoil * Math.PI) / 180;
      this.punchP += kick * (0.8 + rnd() * 0.4);
      this.punchY += kick * (rnd() - 0.5) * 0.9;
    }
    return res;
  }
}
