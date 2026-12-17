import { WEAPONS, eyeHeight } from './combat.ts';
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
}

export const IDLE_INPUT: PlayerInput = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1 };

export interface StepResult { shots: ShotClaim[]; fired: boolean; reloadStarted: boolean; landed: boolean }

export class LocalPlayer {
  body: Body = newBody(0, 0, 0);
  prev = { x: 0, y: 0, z: 0 };
  yaw = 0;
  pitch = 0;
  punchP = 0;
  punchY = 0;
  weapon = 0;
  mag = [WEAPONS[0].mag, WEAPONS[1].mag];
  reserve = [WEAPONS[0].reserve, WEAPONS[1].reserve];
  reloadLeft = 0;
  switchLeft = 0;
  lastFireMs = -1e9;
  alive = false;
  placed = false;
  rc = 0;
  stepOffset = 0;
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

  refill(): void {
    this.mag = [WEAPONS[0].mag, WEAPONS[1].mag];
    this.reserve = [WEAPONS[0].reserve, WEAPONS[1].reserve];
    this.reloadLeft = 0;
  }

  step(world: World, input: PlayerInput, nowMs: number, dt: number, rnd: () => number): StepResult {
    const res: StepResult = { shots: [], fired: false, reloadStarted: false, landed: false };
    this.prev = { x: this.body.x, y: this.body.y, z: this.body.z };
    this.punchP *= Math.exp(-9 * dt);
    this.punchY *= Math.exp(-9 * dt);
    this.stepOffset *= Math.exp(-14 * dt);
    if (!this.alive || !this.placed) return res;

    const yBefore = this.body.y;
    const groundBefore = this.body.onGround;
    stepBody(world, this.body, { fwd: input.fwd, side: input.side, yaw: this.yaw, jump: input.jump, sprint: input.sprint, crouch: input.crouch }, dt);
    if (groundBefore && this.body.onGround && this.body.y - yBefore > 0.04) this.stepOffset -= this.body.y - yBefore;
    res.landed = !this.wasGround && this.body.onGround;
    this.wasGround = this.body.onGround;

    this.switchLeft = Math.max(0, this.switchLeft - dt);
    if (input.weapon >= 0 && input.weapon !== this.weapon && input.weapon < WEAPONS.length) {
      this.weapon = input.weapon;
      this.reloadLeft = 0;
      this.switchLeft = 0.35;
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
    this.fireHeld = input.fire;
    if (wantFire && this.reloadLeft === 0 && this.switchLeft === 0 && this.mag[this.weapon] > 0 && nowMs - this.lastFireMs >= w.interval * 1000) {
      this.lastFireMs = nowMs;
      this.mag[this.weapon]--;
      const o = this.eye();
      res.shots.push({
        n: ++this.shotN & 0xffffff,
        w: this.weapon,
        o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)],
        yaw: Math.round(wrapAngle(this.viewYaw()) * 1000),
        pitch: Math.round(this.viewPitch() * 1000),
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
