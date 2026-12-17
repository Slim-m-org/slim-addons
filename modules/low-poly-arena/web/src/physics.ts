import {
  AIR_ACCEL, CROUCH_H, CROUCH_SPEED, GRAVITY, GROUND_ACCEL, JUMP_V, PLAYER_R, SPRINT, STAND_H, STEP_H, WALK,
} from './consts.ts';
import { groundAt, type World } from './world.ts';

export interface Body {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  onGround: boolean;
  crouch: boolean;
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
  return { x, y, z, vx: 0, vy: 0, vz: 0, onGround: true, crouch: false };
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

export function stepBody(w: World, b: Body, inp: MoveInput, dt: number): void {
  if (w.terrain) liftToGround(w, b);
  if (inp.crouch) b.crouch = true;
  else if (b.crouch && !overlapping(w, b.x, b.y, b.z, STAND_H)) b.crouch = false;
  const h = bodyHeight(b);

  const sy = Math.sin(inp.yaw);
  const cy = Math.cos(inp.yaw);
  let wx = -sy * inp.fwd + cy * inp.side;
  let wz = -cy * inp.fwd - sy * inp.side;
  const wl = Math.hypot(wx, wz);
  if (wl > 1) {
    wx /= wl;
    wz /= wl;
  }
  const speed = b.crouch ? CROUCH_SPEED : inp.sprint && inp.fwd > 0.1 ? SPRINT : WALK;
  accelerate(b, wx * speed, wz * speed, b.onGround ? GROUND_ACCEL : AIR_ACCEL, dt);

  const wasGround = b.onGround;
  let jumped = false;
  if (inp.jump && b.onGround) {
    b.vy = JUMP_V;
    b.onGround = false;
    jumped = true;
  }

  moveHorizontal(w, b, 'x', b.vx * dt, h);
  moveHorizontal(w, b, 'z', b.vz * dt, h);
  if (w.terrain && b.vy <= 0) liftToGround(w, b);

  if (wasGround && !jumped) {
    const s = supportBelow(w, b.x, b.y, b.z, STEP_H + EPS);
    if (s > -Infinity && !overlapping(w, b.x, s, b.z, h)) {
      b.y = s;
      b.vy = 0;
      b.onGround = true;
      return;
    }
  }
  moveVertical(w, b, h, dt);
  if (b.y < -20) {
    b.y = 0;
    b.vy = 0;
  }
}
