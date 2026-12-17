import {
  AIR_ACCEL, COYOTE, CROUCH_H, CROUCH_SPEED, GRAVITY, GROUND_ACCEL, GROUND_BRAKE, JUMP_BUFFER, JUMP_V, MANTLE_REACH, MANTLE_SPEED, PLAYER_R, SLIDE_DRAG, SLIDE_END, SLIDE_FROM,
  SLIDE_SPEED, SLIDE_WAIT, SPRINT, STAND_H, STEP_H, WALK,
} from './consts.ts';
import { groundAt, type World } from './world.ts';

export interface Body {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  onGround: boolean;
  crouch: boolean;
  sliding: boolean;
  slideWait: number;
  // Seconds left in which a jump still counts: since leaving the ground, and since pressing the key.
  coyote: number;
  buffer: number;
  jumpHeld: boolean;
  // Height of the ledge being climbed, and the way onto it.
  climb: { top: number; dx: number; dz: number } | null;
}

export interface MoveInput {
  fwd: number;
  side: number;
  yaw: number;
  jump: boolean;
  sprint: boolean;
  crouch: boolean;
}

const EPS = 0.001;

export function newBody(x: number, y: number, z: number): Body {
  return { x, y, z, vx: 0, vy: 0, vz: 0, onGround: true, crouch: false, sliding: false, slideWait: 0, coyote: 0, buffer: 0, jumpHeld: false, climb: null };
}

export function bodyHeight(b: { crouch: boolean }): number {
  return b.crouch ? CROUCH_H : STAND_H;
}

export function overlapping(w: World, x: number, y: number, z: number, h: number): boolean {
  for (const b of w.query(x - PLAYER_R, z - PLAYER_R, x + PLAYER_R, z + PLAYER_R)) {
    if (b.x0 < x + PLAYER_R && b.x1 > x - PLAYER_R && b.z0 < z + PLAYER_R && b.z1 > z - PLAYER_R && b.y0 < y + h - EPS && b.y1 > y + EPS) return true;
  }
  return false;
}

// Highest top at or below y, within `drop`, that the body could stand on.
function supportBelow(w: World, x: number, y: number, z: number, drop: number): number {
  const g = groundAt(w, x, z);
  let best = y - drop <= g ? g : -Infinity;
  for (const b of w.query(x - PLAYER_R, z - PLAYER_R, x + PLAYER_R, z + PLAYER_R)) {
    if (b.x0 < x + PLAYER_R && b.x1 > x - PLAYER_R && b.z0 < z + PLAYER_R && b.z1 > z - PLAYER_R && b.y1 <= y + EPS && b.y1 >= y - drop && b.y1 > best) best = b.y1;
  }
  return best;
}

// Tallest top that blocks a horizontal move, when every blocker is low enough to step onto.
function stepTop(w: World, x: number, y: number, z: number, h: number): number {
  let top = -Infinity;
  for (const b of w.query(x - PLAYER_R, z - PLAYER_R, x + PLAYER_R, z + PLAYER_R)) {
    if (b.x0 < x + PLAYER_R && b.x1 > x - PLAYER_R && b.z0 < z + PLAYER_R && b.z1 > z - PLAYER_R && b.y0 < y + h - EPS && b.y1 > y + EPS) {
      if (b.y1 - y > STEP_H) return Infinity;
      if (b.y1 > top) top = b.y1;
    }
  }
  return top;
}

function moveHorizontal(w: World, b: Body, axis: 'x' | 'z', delta: number, h: number): void {
  if (delta === 0) return;
  const nx = axis === 'x' ? b.x + delta : b.x;
  const nz = axis === 'z' ? b.z + delta : b.z;
  if (!overlapping(w, nx, b.y, nz, h)) {
    b.x = nx;
    b.z = nz;
    return;
  }
  if (b.onGround) {
    const top = stepTop(w, nx, b.y, nz, h);
    if (Number.isFinite(top) && !overlapping(w, nx, top, nz, h)) {
      b.x = nx;
      b.z = nz;
      b.y = top;
      return;
    }
  }
  if (axis === 'x') b.vx = 0;
  else b.vz = 0;
}

function accelerate(b: Body, tx: number, tz: number, accel: number, dt: number): void {
  const dx = tx - b.vx;
  const dz = tz - b.vz;
  const len = Math.hypot(dx, dz);
  const max = accel * dt;
  if (len <= max) {
    b.vx = tx;
    b.vz = tz;
  } else {
    b.vx += (dx / len) * max;
    b.vz += (dz / len) * max;
  }
}

function moveVertical(w: World, b: Body, h: number, dt: number): void {
  b.vy -= GRAVITY * dt;
  let ny = b.y + b.vy * dt;
  b.onGround = false;
  if (b.vy > 0) {
    if (overlapping(w, b.x, ny, b.z, h)) {
      let ceil = Infinity;
      for (const bx of w.query(b.x - PLAYER_R, b.z - PLAYER_R, b.x + PLAYER_R, b.z + PLAYER_R)) {
        if (bx.x0 < b.x + PLAYER_R && bx.x1 > b.x - PLAYER_R && bx.z0 < b.z + PLAYER_R && bx.z1 > b.z - PLAYER_R && bx.y0 >= b.y + h - EPS && bx.y0 < ny + h) ceil = Math.min(ceil, bx.y0);
      }
      ny = Number.isFinite(ceil) ? ceil - h - EPS : b.y;
      b.vy = 0;
    }
    b.y = ny;
    return;
  }
  const support = supportBelow(w, b.x, b.y, b.z, b.y - ny + EPS);
  if (support > -Infinity && support >= ny - EPS) {
    b.y = support;
    b.vy = 0;
    b.onGround = true;
  } else {
    b.y = ny;
  }
}

// Uphill the ground rises past the feet, and a body placed from rounded wire numbers can start a hair under it.
function liftToGround(w: World, b: Body): void {
  const g = groundAt(w, b.x, b.z);
  if (b.y >= g) return;
  b.y = g;
  b.vy = 0;
  b.onGround = true;
}

// In the air the keys steer without braking: speed gained from a slide is only given up by pushing against it.
function steerInAir(b: Body, wx: number, wz: number, dt: number): void {
  const want = Math.hypot(wx, wz);
  if (want < 0.01) return;
  const before = Math.hypot(b.vx, b.vz);
  b.vx += wx * AIR_ACCEL * dt;
  b.vz += wz * AIR_ACCEL * dt;
  const cap = Math.max(before, SPRINT * want * 0.9);
  const now = Math.hypot(b.vx, b.vz);
  if (now > cap) {
    b.vx *= cap / now;
    b.vz *= cap / now;
  }
}

// Sliding bleeds speed, less downhill, and can be steered a little.
function slide(w: World, b: Body, wx: number, wz: number, dt: number): void {
  const speed = Math.hypot(b.vx, b.vz);
  let drag = SLIDE_DRAG;
  if (w.terrain && speed > 0.1) {
    const ahead = groundAt(w, b.x + b.vx / speed, b.z + b.vz / speed) - groundAt(w, b.x, b.z);
    drag += Math.max(-9, Math.min(9, ahead * 16));
  }
  const next = Math.min(SLIDE_SPEED * 1.1, Math.max(0, speed - drag * dt));
  const ux = b.vx / Math.max(speed, 0.01) + wx * 1.1 * dt;
  const uz = b.vz / Math.max(speed, 0.01) + wz * 1.1 * dt;
  const l = Math.hypot(ux, uz) || 1;
  b.vx = (ux / l) * next;
  b.vz = (uz / l) * next;
}

// A ledge straight ahead that is too high to step on but within reach of the arms.
function findLedge(w: World, b: Body, wx: number, wz: number): Body['climb'] {
  const l = Math.hypot(wx, wz);
  if (l < 0.3 || b.vy < -9) return null;
  const along = Math.abs(wx) > Math.abs(wz);
  const dx = along ? Math.sign(wx) : 0;
  const dz = along ? 0 : Math.sign(wz);
  const nx = b.x + dx * 0.14;
  const nz = b.z + dz * 0.14;
  let top = -Infinity;
  for (const bx of w.query(nx - PLAYER_R, nz - PLAYER_R, nx + PLAYER_R, nz + PLAYER_R)) {
    if (bx.x0 < nx + PLAYER_R && bx.x1 > nx - PLAYER_R && bx.z0 < nz + PLAYER_R && bx.z1 > nz - PLAYER_R && bx.y1 > b.y + EPS && bx.y0 < b.y + STAND_H) top = Math.max(top, bx.y1);
  }
  const rise = top - b.y;
  if (rise < 0.2 || rise > MANTLE_REACH) return null;
  if (overlapping(w, nx, top + EPS, nz, CROUCH_H) || overlapping(w, b.x, top + EPS, b.z, CROUCH_H)) return null;
  return { top, dx, dz };
}

function climbOn(w: World, b: Body, dt: number): void {
  const c = b.climb!;
  b.vx = b.vz = 0;
  b.vy = MANTLE_SPEED;
  b.y = Math.min(c.top, b.y + MANTLE_SPEED * dt);
  if (b.y < c.top) return;
  b.climb = null;
  b.vy = 0;
  const nx = b.x + c.dx * 0.16;
  const nz = b.z + c.dz * 0.16;
  if (!overlapping(w, nx, b.y, nz, bodyHeight(b))) {
    b.x = nx;
    b.z = nz;
  }
  b.vx = c.dx * WALK * 0.75;
  b.vz = c.dz * WALK * 0.75;
  b.onGround = supportBelow(w, b.x, b.y, b.z, 0.05) > -Infinity;
}

export interface StepNews { jumped: boolean; slid: boolean; climbed: boolean }

export function stepBody(w: World, b: Body, inp: MoveInput, dt: number): StepNews {
  const news: StepNews = { jumped: false, slid: false, climbed: false };
  if (w.terrain) liftToGround(w, b);
  const sy = Math.sin(inp.yaw);
  const cy = Math.cos(inp.yaw);
  let wx = -sy * inp.fwd + cy * inp.side;
  let wz = -cy * inp.fwd - sy * inp.side;
  const wl = Math.hypot(wx, wz);
  if (wl > 1) {
    wx /= wl;
    wz /= wl;
  }

  b.slideWait = Math.max(0, b.slideWait - dt);
  b.coyote = b.onGround ? COYOTE : Math.max(0, b.coyote - dt);
  b.buffer = inp.jump && !b.jumpHeld ? JUMP_BUFFER : Math.max(0, b.buffer - dt);
  b.jumpHeld = inp.jump;

  if (b.climb) {
    if (!overlapping(w, b.x, b.climb.top, b.z, STAND_H)) b.crouch = inp.crouch;
    else b.crouch = true;
    if (overlapping(w, b.x, b.y, b.z, bodyHeight(b))) b.crouch = true;
    climbOn(w, b, dt);
    return news;
  }

  const speedNow = Math.hypot(b.vx, b.vz);
  const fast = speedNow > SLIDE_FROM;
  if (inp.crouch && !b.sliding && b.onGround && b.slideWait <= 0 && fast && (inp.sprint || speedNow > WALK + 1.2)) {
    b.sliding = true;
    news.slid = true;
    const k = Math.max(speedNow, SLIDE_SPEED) / speedNow;
    b.vx *= k;
    b.vz *= k;
  }
  if (b.sliding && (!inp.crouch || !b.onGround || speedNow < SLIDE_END)) {
    b.sliding = false;
    b.slideWait = SLIDE_WAIT;
  }
  if (inp.crouch) b.crouch = true;
  else if (b.crouch && !overlapping(w, b.x, b.y, b.z, STAND_H)) b.crouch = false;
  const h = bodyHeight(b);

  if (b.sliding) slide(w, b, wx, wz, dt);
  else if (b.onGround) {
    const speed = b.crouch ? CROUCH_SPEED : inp.sprint && inp.fwd > 0.1 ? SPRINT : WALK;
    accelerate(b, wx * speed, wz * speed, wl > 0.01 ? GROUND_ACCEL : GROUND_BRAKE, dt);
  } else steerInAir(b, wx, wz, dt);

  const wasGround = b.onGround;
  if ((b.buffer > 0 || inp.jump) && (b.onGround || (b.coyote > 0 && b.vy <= 0 && b.buffer > 0))) {
    b.vy = JUMP_V;
    b.onGround = false;
    b.coyote = b.buffer = 0;
    if (b.sliding) {
      b.sliding = false;
      b.slideWait = SLIDE_WAIT;
    }
    news.jumped = true;
  }

  const hitX = b.vx;
  const hitZ = b.vz;
  moveHorizontal(w, b, 'x', b.vx * dt, h);
  moveHorizontal(w, b, 'z', b.vz * dt, h);
  const stopped = (b.vx === 0 && hitX !== 0) || (b.vz === 0 && hitZ !== 0);
  if (!b.onGround && stopped && inp.fwd > 0.1) {
    b.climb = findLedge(w, b, wx, wz);
    if (b.climb) {
      news.climbed = true;
      return news;
    }
  }
  if (w.terrain && b.vy <= 0) liftToGround(w, b);

  if (wasGround && !news.jumped) {
    const s = supportBelow(w, b.x, b.y, b.z, STEP_H + EPS);
    if (s > -Infinity && !overlapping(w, b.x, s, b.z, h)) {
      b.y = s;
      b.vy = 0;
      b.onGround = true;
      return news;
    }
  }
  moveVertical(w, b, h, dt);
  if (b.y < -20) {
    b.y = 0;
    b.vy = 0;
  }
  return news;
}
