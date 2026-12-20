import { clamp } from '../../../../web-shared/src/util.ts';

// What every page ran at before the faster karts; a room with an older page in it still races at this.
export const LEGACY_TOP_SPEED = 34;
export const TOP_SPEED = 46;
export const REVERSE_SPEED = 9;
export const KART_R = 1.15;
export const VERGE = 6;
export const DRIFT_T1 = 0.7;
export const DRIFT_T2 = 1.5;
// The charge that fills the meter; held longer than T2 the orange boost keeps growing up to here.
export const DRIFT_T3 = 3;
export const DRIFT_START_SPEED = 10;
export const DRIFT_FLIP_S = 0.22;
export const OFFROAD_TOP = 0.7;
export const BOOST_ITEM_S = 1.8;
export const BOOST_PAD_S = 1.0;
export const SPIN_S = 1.3;
export const SHIELD_S = 7;
export const SLICK_R = 2.4;
export const BOX_R = 2.6;
const ACCEL = 24;
// Pages from before the faster karts send no version; this one and later do.
export const RULES_VERSION = 2;

export interface Kart {
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  y: number;
  pitch: number;
  // Smoothed steering for the wheels and body roll, -1 left to 1 right.
  steerV: number;
  // 0 when not drifting, otherwise -1 (left) or 1 (right).
  drift: number;
  driftT: number;
  // How long the stick has pointed against the drift, for a quick swap in a chicane.
  flipT: number;
  boostT: number;
  boostMul: number;
  spinT: number;
  shieldT: number;
  offroad: boolean;
  wheel: number;
  // The room's top speed in metres a second; every speed in the physics scales with it.
  top: number;
}

export interface Controls { throttle: number; steer: number; drift: boolean }

// What the road is doing under the kart: where it is across the road, how wide it is and which way it runs.
export interface Ground { lat: number; hw: number; nx: number; nz: number; y: number; slope: number }

export interface KartEvents {
  // Speed into a wall, when one was hit this step.
  wall: number;
  driftStarted: boolean;
  // 0 none, 1 small, 2 big mini turbo released this step.
  turbo: number;
}

export const newKart = (x = 0, z = 0, yaw = 0, y = 0, top = TOP_SPEED): Kart => ({
  x, z, yaw, vx: 0, vz: 0, y, pitch: 0, steerV: 0, drift: 0, driftT: 0, flipT: 0, boostT: 0, boostMul: 1, spinT: 0, shieldT: 0, offroad: false, wheel: 0, top,
});

export const speedOf = (k: Kart): number => Math.hypot(k.vx, k.vz);
export const forwardSpeed = (k: Kart): number => k.vx * Math.sin(k.yaw) + k.vz * Math.cos(k.yaw);
export const driftLevel = (k: Kart): number => (k.drift === 0 ? 0 : k.driftT >= DRIFT_T2 ? 2 : k.driftT >= DRIFT_T1 ? 1 : 0);

export function giveBoost(k: Kart, seconds: number, mul: number): void {
  k.boostMul = Math.max(k.boostT > 0 ? k.boostMul : 1, mul);
  k.boostT = Math.max(k.boostT, seconds);
}

export function spinOut(k: Kart): void {
  if (k.spinT > 0) return;
  k.spinT = SPIN_S;
  k.drift = 0;
  k.driftT = 0;
  k.vx *= 0.35;
  k.vz *= 0.35;
}

const EV: KartEvents = { wall: 0, driftStarted: false, turbo: 0 };

// One physics step of a kart. The kart is arcade-simple: a forward speed and a sideways slip that grip eats.
export function stepKart(k: Kart, c: Controls, dt: number, g: Ground): KartEvents {
  EV.wall = 0;
  EV.driftStarted = false;
  EV.turbo = 0;
  const spinning = k.spinT > 0;
  const throttle = spinning ? 0 : clamp(c.throttle, -1, 1);
  const steerIn = spinning ? 0 : clamp(c.steer, -1, 1);
  const sinY = Math.sin(k.yaw);
  const cosY = Math.cos(k.yaw);
  let vf = k.vx * sinY + k.vz * cosY;
  const absLat = Math.abs(g.lat);
  k.offroad = absLat > g.hw;
  if (k.boostT > 0) {
    k.boostT = Math.max(0, k.boostT - dt);
    if (k.boostT === 0) k.boostMul = 1;
  }
  if (k.shieldT > 0) k.shieldT = Math.max(0, k.shieldT - dt);
  if (spinning) k.spinT = Math.max(0, k.spinT - dt);

  // Drift: hold the button while turning at speed; the longer it is held the bigger the boost on release.
  if (c.drift && k.drift === 0 && vf > DRIFT_START_SPEED && Math.abs(steerIn) > 0.1 && !spinning) {
    k.drift = steerIn > 0 ? 1 : -1;
    k.driftT = 0;
    EV.driftStarted = true;
  }
  if (k.drift !== 0) {
    if (!c.drift || vf < 8 || spinning) {
      EV.turbo = k.driftT >= DRIFT_T2 ? 2 : k.driftT >= DRIFT_T1 ? 1 : 0;
      if (EV.turbo === 2) giveBoost(k, 1.4 + clamp((k.driftT - DRIFT_T2) / (DRIFT_T3 - DRIFT_T2), 0, 1), 1.4);
      else if (EV.turbo === 1) giveBoost(k, 0.9, 1.3);
      k.drift = 0;
      k.driftT = 0;
      k.flipT = 0;
    } else if (steerIn * k.drift < -0.5) {
      k.flipT += dt;
      if (k.flipT > DRIFT_FLIP_S) {
        k.drift = -k.drift;
        k.driftT *= 0.5;
        k.flipT = 0;
        EV.driftStarted = true;
      }
    } else {
      k.flipT = 0;
    }
    if (k.drift !== 0 && !k.offroad) {
      const inward = steerIn * k.drift;
      k.driftT = Math.min(DRIFT_T3, k.driftT + dt * (0.85 + 0.45 * Math.max(0, inward) - 0.35 * Math.max(0, -inward)));
    }
  }

  // Steering: slower to bite at a crawl, a little less sharp at speed, and a fixed lean into a drift.
  const reach = k.top / LEGACY_TOP_SPEED;
  const speedFrac = clamp(Math.abs(vf) / k.top, 0, 1);
  const bite = Math.min(1, Math.abs(vf) / 6);
  let steer = steerIn;
  if (k.drift !== 0) steer = k.drift * (0.62 + 0.38 * steerIn * k.drift);
  const rate = (2.4 - 0.8 * speedFrac) * bite * (k.drift !== 0 ? 1.25 : 1) * (vf < -0.5 ? -1 : 1);
  k.yaw -= steer * rate * dt;
  k.steerV += (steerIn - k.steerV) * Math.min(1, dt * 12);

  const sinN = Math.sin(k.yaw);
  const cosN = Math.cos(k.yaw);
  vf = k.vx * sinN + k.vz * cosN;
  let vl = k.vx * cosN - k.vz * sinN;

  // Speed along the kart: accelerate towards the top speed, which the grass and the boost change.
  const boosting = k.boostT > 0;
  const dirt = k.offroad && !boosting;
  const top = k.top * (boosting ? k.boostMul : 1) * (dirt ? OFFROAD_TOP : 1);
  if (throttle > 0) {
    const gap = 1 - Math.max(0, vf) / top;
    const a = boosting ? 60 * reach * gap : ACCEL * reach * gap * (1 + 0.8 * gap);
    vf += Math.max(a, vf > top ? 0 : 1.5 * reach) * throttle * dt;
  } else if (throttle < 0) {
    vf -= (vf > 0 ? 42 : 16) * reach * -throttle * dt;
    vf = Math.max(vf, -REVERSE_SPEED);
  } else {
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), (3 + 0.05 * Math.abs(vf)) * dt);
  }
  if (boosting && throttle >= 0) vf = Math.max(vf, Math.min(top, vf + 40 * reach * dt));
  if (vf > top) vf -= (vf - top) * Math.min(1, (dirt ? 3.2 : 1.4) * dt);
  if (dirt) vf -= vf * 0.08 * dt;

  // Grip pulls the sideways slip away, and hands some of it back as forward speed. A drift keeps more slip, up to a limit.
  const slip = Math.abs(vl) / Math.max(4, Math.abs(vf));
  const grip = k.drift !== 0 ? 3.6 + 16 * Math.max(0, slip - 0.45) : spinning ? 2.5 : k.offroad ? 6 : 9;
  const vlKept = vl * Math.exp(-grip * dt);
  const forward = Math.sqrt(Math.max(0, vf * vf + vl * vl - vlKept * vlKept)) * Math.sign(vf || 1);
  vf = forward * (1 - (k.drift !== 0 ? 0.03 : 0.07) * Math.abs(steer) * dt);
  vl = vlKept;

  k.vx = vf * sinN + vl * cosN;
  k.vz = vf * cosN - vl * sinN;
  k.x += k.vx * dt;
  k.z += k.vz * dt;
  // The wall is judged where the kart ends up this step, so a fast kart is stopped at it and never a step late.
  const latNow = g.lat + k.vx * dt * g.nx + k.vz * dt * g.nz;
  k.wheel += vf * dt;

  // The wall at the edge of the verge turns the kart back.
  const limit = g.hw + VERGE;
  const over = Math.abs(latNow) - limit;
  if (over > 0) {
    const side = latNow > 0 ? 1 : -1;
    k.x -= g.nx * over * side;
    k.z -= g.nz * over * side;
    const vn = (k.vx * g.nx + k.vz * g.nz) * side;
    if (vn > 0) {
      k.vx -= g.nx * side * vn * 1.3;
      k.vz -= g.nz * side * vn * 1.3;
      k.vx *= 0.94;
      k.vz *= 0.94;
      EV.wall = vn;
      if (vn > 9 * reach) k.drift = 0;
    }
  }
  k.y += (g.y - k.y) * Math.min(1, dt * 18);
  k.pitch += (Math.atan(g.slope) - k.pitch) * Math.min(1, dt * 8);
  return EV;
}

// Pushes `a` away from another kart it overlaps, and trades some of their speed. True when they touched.
export function bump(a: Kart, bx: number, bz: number, bvx: number, bvz: number, share = 0.5): boolean {
  const dx = a.x - bx;
  const dz = a.z - bz;
  const d2 = dx * dx + dz * dz;
  const min = KART_R * 2;
  if (d2 >= min * min || d2 === 0) return false;
  const d = Math.sqrt(d2);
  const nx = dx / d;
  const nz = dz / d;
  const push = (min - d) * share;
  a.x += nx * push;
  a.z += nz * push;
  const rv = (a.vx - bvx) * nx + (a.vz - bvz) * nz;
  if (rv < 0) {
    a.vx -= nx * rv * 1.05;
    a.vz -= nz * rv * 1.05;
    a.vx *= 0.985;
    a.vz *= 0.985;
  }
  return true;
}
