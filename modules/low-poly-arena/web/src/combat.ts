import { EYE_CROUCH, EYE_STAND, SPRINT } from './consts.ts';
import { rayBox } from './rays.ts';
import { dirFrom } from './util.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import type { World } from './world.ts';

export interface WeaponDef {
  name: string;
  damage: number;
  pellets: number;
  spreadDeg: number;
  interval: number;
  mag: number;
  reserve: number;
  reload: number;
  range: number;
  headMul: number;
  // Degrees the view climbs per shot, how much that grows through a burst, and how far it wanders sideways.
  kick: number;
  climb: number;
  sway: number;
  auto: boolean;
  // Vertical magnification steps when aiming; empty means the weapon cannot aim down sights.
  zoom: number[];
  // Extra aim error in degrees for a scoped weapon fired from the hip.
  hipDeg: number;
  // Extra aim error in degrees at a full run, and the same again in the air.
  moveDeg: number;
  // A blade: it needs no ammo and only reaches as far as `range`.
  melee?: boolean;
  // For a blow: the half angle, in degrees, of the cone in front of the swinger that it can land in.
  arc?: number;
  // A press fires `burst` shots `burstGap` seconds apart; `interval` is then the wait after the last of them.
  burst?: number;
  burstGap?: number;
  // A held trigger starts `slow` seconds apart and speeds up to `interval` over `steps` shots.
  spool?: { slow: number; steps: number };
  // Seconds to load each round when they go in one at a time, so a part-empty magazine fills sooner and a shot can cut it short.
  shell?: number;
  // A shot nobody much hears and that leaves no flash.
  quiet?: boolean;
  // Handling: speed on foot while held, seconds to bring the sights up, and seconds to draw it.
  pace?: number;
  aimSecs?: number;
  draw?: number;
  // A held trigger settles: kick and sway fall by `cut` over `steps` shots.
  steady?: { steps: number; cut: number };
  // Kick halves when the last shot was this many seconds ago and grows by half when it was sooner.
  calm?: number;
  // Degrees the sight drifts when aimed, until the breath is held.
  breath?: number;
  // Metres where a blast is at full strength, at `FALL_MID` of it, and at `FALL_END` of it.
  fall?: [number, number, number];
  // A bullet's falloff: full damage to the first distance, easing down to the share `floor` of it at the second and staying there.
  drop?: [number, number, number];
  // What an arm or leg hit is worth against a body hit.
  limbMul?: number;
  // Seconds a reload from an empty magazine adds for working the action; the host never waits for it.
  empty?: number;
  // How many shots of a held trigger follow the weapon's own learnable climb before the kick scatters in a cone.
  pattern?: number;
  // How quickly, per second, the view settles back after the shooting stops.
  recover?: number;
}

export const WEAPONS: WeaponDef[] = [
  { name: '7.62 Assault Rifle', damage: 15, pellets: 1, spreadDeg: 0.12, interval: 0.11, mag: 30, reserve: 150, reload: 1.7, range: 140, headMul: 2, kick: 0.42, climb: 0.05, sway: 0.3, auto: true, zoom: [1.35], hipDeg: 0.3, moveDeg: 0.7, drop: [35, 100, 0.75], limbMul: 0.8, empty: 0.4, pattern: 12, recover: 7, pace: 1, aimSecs: 0.16, draw: 0.35 },
  { name: '12-Gauge Pump', damage: 12, pellets: 14, spreadDeg: 2.7, interval: 0.6, mag: 6, reserve: 42, reload: 2, range: 40, headMul: 1.4, kick: 5, climb: 0, sway: 0.9, auto: false, zoom: [1.15], hipDeg: 0.3, moveDeg: 0.6, shell: 0.3, fall: [6, 11, 18], limbMul: 1, pattern: 1, recover: 5, pace: 0.98, aimSecs: 0.18, draw: 0.4 },
  { name: '.338 Bolt Sniper', damage: 105, pellets: 1, spreadDeg: 0, interval: 1.25, mag: 5, reserve: 20, reload: 2.6, range: 400, headMul: 2, kick: 4.2, climb: 0, sway: 0.5, auto: false, zoom: [4, 8], hipDeg: 8, moveDeg: 2.5, breath: 1.4, draw: 0.5, limbMul: 0.75, empty: 0.5, pattern: 1, recover: 4, pace: 0.9, aimSecs: 0.28 },
  { name: '9mm Pistol', damage: 20, pellets: 1, spreadDeg: 0.15, interval: 0.2, mag: 12, reserve: 84, reload: 1.3, range: 90, headMul: 2, kick: 1.15, climb: 0.1, sway: 0.35, auto: false, zoom: [1.2], hipDeg: 0.5, moveDeg: 0.9, pace: 1.05, aimSecs: 0.1, draw: 0.12, drop: [12, 45, 0.6], limbMul: 0.8, empty: 0.25, pattern: 4, recover: 9 },
  { name: '9mm SMG', damage: 11, pellets: 1, spreadDeg: 0.7, interval: 0.065, mag: 45, reserve: 225, reload: 1.2, range: 60, headMul: 1.7, kick: 0.22, climb: 0.03, sway: 0.35, auto: true, zoom: [1.2], hipDeg: 0.4, moveDeg: 0.65, pace: 1.12, aimSecs: 0.1, draw: 0.2, drop: [14, 35, 0.55], limbMul: 0.85, empty: 0.3, pattern: 15, recover: 8 },
  { name: '7.62 Marksman Rifle', damage: 46, pellets: 1, spreadDeg: 0.03, interval: 0.32, mag: 10, reserve: 50, reload: 2, range: 220, headMul: 2, kick: 1.4, climb: 0, sway: 0.4, auto: false, zoom: [2.2], hipDeg: 2, moveDeg: 1.6, calm: 0.55, drop: [60, 200, 0.8], limbMul: 0.8, empty: 0.4, pattern: 4, recover: 6, pace: 0.95, aimSecs: 0.22, draw: 0.45 },
  { name: 'Belt-fed LMG', damage: 17, pellets: 1, spreadDeg: 0.5, interval: 0.14, mag: 80, reserve: 240, reload: 4.2, range: 110, headMul: 1.5, kick: 0.55, climb: 0.09, sway: 0.7, auto: true, zoom: [1.2], hipDeg: 1.2, moveDeg: 2, pace: 0.88, aimSecs: 0.3, draw: 0.75, steady: { steps: 18, cut: 0.55 }, drop: [40, 110, 0.8], limbMul: 0.8, empty: 0.6, pattern: 20, recover: 5 },
  { name: 'Combat Knife', damage: 60, pellets: 1, spreadDeg: 0, interval: 0.45, mag: 1, reserve: 0, reload: 0, range: 2.7, headMul: 1, kick: 2.2, climb: 0, sway: 0.5, auto: false, zoom: [], hipDeg: 0, moveDeg: 0, melee: true, arc: 46 },
  // Fired by a sentry; no player can hold it.
  { name: 'Sentry Gun', damage: 7, pellets: 1, spreadDeg: 1.1, interval: 0.2, mag: 1, reserve: 0, reload: 0, range: 45, headMul: 1, kick: 0, climb: 0, sway: 0, auto: true, zoom: [], hipDeg: 0, moveDeg: 0 },
  // The quick strike on its own key, available whatever is in hand. Never carried: only its shots exist.
  { name: 'Quick Strike', damage: 55, pellets: 1, spreadDeg: 0, interval: 0.6, mag: 1, reserve: 0, reload: 0, range: 2.5, headMul: 1, kick: 0, climb: 0, sway: 0, auto: false, zoom: [], hipDeg: 0, moveDeg: 0, melee: true, arc: 38 },
  // The blade's heavy thrust on the aim button: slower, a little longer, and it kills.
  { name: 'Knife Thrust', damage: 150, pellets: 1, spreadDeg: 0, interval: 0.95, mag: 1, reserve: 0, reload: 0, range: 3, headMul: 1, kick: 0, climb: 0, sway: 0, auto: false, zoom: [], hipDeg: 0, moveDeg: 0, melee: true, arc: 40 },
  { name: '5.56 Burst Carbine', damage: 18, pellets: 1, spreadDeg: 0.25, interval: 0.34, mag: 24, reserve: 144, reload: 1.9, range: 150, headMul: 1.9, kick: 0.8, climb: 0.25, sway: 0.25, auto: false, zoom: [1.6], hipDeg: 0.7, moveDeg: 1.2, burst: 3, burstGap: 0.07, drop: [25, 90, 0.7], limbMul: 0.8, empty: 0.35, pattern: 6, recover: 8, pace: 1, aimSecs: 0.16, draw: 0.35 },
  { name: '.50 Hand Cannon', damage: 50, pellets: 1, spreadDeg: 0.05, interval: 0.62, mag: 6, reserve: 36, reload: 2.4, range: 130, headMul: 2, kick: 5.4, climb: 0, sway: 0.9, auto: false, zoom: [1.3], hipDeg: 0.7, moveDeg: 1.5, drop: [12, 50, 0.6], limbMul: 0.8, pattern: 2, recover: 4, pace: 1.03, aimSecs: 0.14, draw: 0.3 },
  { name: 'Crossbow', damage: 85, pellets: 1, spreadDeg: 0, interval: 0.7, mag: 1, reserve: 24, reload: 0.6, range: 170, headMul: 2, kick: 1.4, climb: 0, sway: 0.2, auto: false, zoom: [2.2], hipDeg: 1.6, moveDeg: 1.4, quiet: true, limbMul: 0.8, pattern: 1, recover: 6, pace: 1, aimSecs: 0.2, draw: 0.35 },
  { name: 'Rotary Chaingun', damage: 12, pellets: 1, spreadDeg: 1.2, interval: 0.045, mag: 120, reserve: 240, reload: 4.6, range: 80, headMul: 1.4, kick: 0.22, climb: 0.02, sway: 1.1, auto: true, zoom: [1.25], hipDeg: 1.7, moveDeg: 3, spool: { slow: 0.15, steps: 9 }, drop: [15, 60, 0.55], limbMul: 0.8, pattern: 24, recover: 5, pace: 0.9, aimSecs: 0.3, draw: 0.7 },
  // Three guns that no wall and no kit has: only the mystery crate gives them.
  { name: 'Auto Shotgun', damage: 13, pellets: 11, spreadDeg: 3, interval: 0.3, mag: 14, reserve: 98, reload: 2.2, range: 40, headMul: 1.4, kick: 3, climb: 0.1, sway: 0.7, auto: true, zoom: [1.15], hipDeg: 0.4, moveDeg: 0.6, fall: [7, 12, 20], limbMul: 1, pattern: 3, recover: 5, pace: 0.97, aimSecs: 0.18, draw: 0.45 },
  { name: '.50 Heavy Rifle', damage: 190, pellets: 1, spreadDeg: 0, interval: 0.6, mag: 10, reserve: 70, reload: 2.1, range: 300, headMul: 2.2, kick: 3, climb: 0, sway: 0.3, auto: false, zoom: [2], hipDeg: 0.6, moveDeg: 1, limbMul: 0.8, empty: 0.5, pattern: 1, recover: 4, pace: 0.92, aimSecs: 0.24, draw: 0.5 },
  { name: 'Energy Rifle', damage: 34, pellets: 1, spreadDeg: 0.2, interval: 0.095, mag: 70, reserve: 350, reload: 2, range: 140, headMul: 1.8, kick: 0.26, climb: 0.02, sway: 0.25, auto: true, zoom: [1.35], hipDeg: 0.4, moveDeg: 0.7, drop: [50, 140, 0.8], limbMul: 0.8, pattern: 12, recover: 8, pace: 1, aimSecs: 0.16, draw: 0.35 },
];

export const RIFLE = 0;
export const SHOTGUN = 1;
export const SNIPER = 2;
export const PISTOL = 3;
export const SMG = 4;
export const MARKSMAN = 5;
export const LMG = 6;
export const BLADE = 7;
export const SENTRY_GUN = 8;
export const MELEE = 9;
export const STAB = 10;
export const TRIAD = 11;
export const ANVIL = 12;
export const HUSH = 13;
export const SPINDLE = 14;
export const CINDER = 15;
export const COMET = 16;
export const SUNLANCE = 17;
// The three that hit in an arc; a strike and a thrust are claimed under their own id but held as the blade.
export const MELEE_KINDS: readonly number[] = [BLADE, MELEE, STAB];

// Claimed shot angles travel in these steps: a thousandth of a radian would miss by 20 cm at 200 m.
export const SHOT_ANGLE = 100000;

export function eyeHeight(crouch: boolean): number {
  return crouch ? EYE_CROUCH : EYE_STAND;
}

export interface RayHit { t: number; nx: number; ny: number; nz: number }

export function raycastWorld(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number): RayHit | null {
  let best = maxT;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  if (w.terrain) {
    const t = w.terrain.raycast(ox, oy, oz, dx, dy, dz, maxT);
    if (t < best) {
      best = t;
      [nx, ny, nz] = w.terrain.normal(ox + dx * t, oz + dz * t);
    }
  } else if (dy < -1e-9 && oy > 0) {
    const t = -oy / dy;
    if (t < best) {
      best = t;
      ny = 1;
    }
  }
  for (const b of w.queryRay(ox, oz, dx, dz, best)) {
    if (b.open) continue;
    const t = rayBox(ox, oy, oz, dx, dy, dz, b.x0, b.y0, b.z0, b.x1, b.y1, b.z1);
    if (t < best) {
      best = t;
      const px = ox + dx * t;
      const py = oy + dy * t;
      const pz = oz + dz * t;
      const e = 0.002;
      nx = Math.abs(px - b.x0) < e ? -1 : Math.abs(px - b.x1) < e ? 1 : 0;
      ny = Math.abs(py - b.y0) < e ? -1 : Math.abs(py - b.y1) < e ? 1 : 0;
      nz = Math.abs(pz - b.z0) < e ? -1 : Math.abs(pz - b.z1) < e ? 1 : 0;
    }
  }
  return best < maxT ? { t: best, nx, ny, nz } : null;
}

export function lineOfSight(w: World, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return true;
  return raycastWorld(w, ax, ay, az, dx / len, dy / len, dz / len, len - 0.05) === null;
}

// Pellets sit in a pattern, a centre pellet then rings, turned and nudged a little by the claimed seed so host and shooter agree on it.
export function pelletDirs(yaw: number, pitch: number, seed: number, w: WeaponDef): Array<[number, number, number]> {
  const rnd = mulberry32(seed);
  const out: Array<[number, number, number]> = [];
  const spread = (w.spreadDeg * Math.PI) / 180;
  if (w.pellets === 1) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * spread;
    return [dirFrom(yaw + Math.cos(a) * r, pitch + Math.sin(a) * r)];
  }
  const inner = Math.min(5, w.pellets - 1);
  const turn = rnd() * Math.PI * 2;
  for (let i = 0; i < w.pellets; i++) {
    if (i === 0) {
      out.push(dirFrom(yaw, pitch));
      continue;
    }
    const ring = i <= inner ? 0 : 1;
    const count = ring === 0 ? inner : w.pellets - 1 - inner;
    const k = ring === 0 ? i - 1 : i - 1 - inner;
    const step = (Math.PI * 2) / count;
    const a = turn * (ring + 1) + k * step + (rnd() - 0.5) * step * 0.4;
    const r = spread * (ring === 0 ? 0.5 : 1) * (0.9 + rnd() * 0.2);
    out.push(dirFrom(yaw + Math.cos(a) * r, pitch + Math.sin(a) * r));
  }
  return out;
}

// A crouched shooter on the ground holds this share of the aim error.
export const CROUCH_SPREAD = 0.7;

// How far from the crosshair a shot may land, in degrees, before the weapon's own spread. The crosshair draws the same number.
export function looseness(w: WeaponDef, aim: number, speed: number, onGround: boolean, crouch = false): number {
  const hip = w.hipDeg * (onGround ? 1 - aim : 1);
  const move = w.moveDeg * (Math.min(1, speed / SPRINT) * (1 - 0.7 * aim) + (onGround ? 0 : 1));
  return (hip + move) * (crouch && onGround ? CROUCH_SPREAD : 1);
}

// A swing lands on whatever is near the line of sight, so it is tested along a small cross of rays and counted once.
const STRIKE_SPREAD = 0.1;

export function strikeDirs(yaw: number, pitch: number): Array<[number, number, number]> {
  return [[0, 0], [STRIKE_SPREAD, 0], [-STRIKE_SPREAD, 0], [0, STRIKE_SPREAD], [0, -STRIKE_SPREAD]].map(([dy, dp]) => dirFrom(yaw + dy, pitch + dp));
}

const FALL_MID = 0.45;
const FALL_END = 0.06;

// A blast keeps its full punch to the first distance, is under half by the second and is a sting by the third; a bullet eases to its floor.
export function damageAt(w: WeaponDef, dist: number): number {
  if (w.drop && !w.fall) {
    const [full, far, floor] = w.drop;
    return w.damage * (dist <= full ? 1 : dist >= far ? floor : 1 - ((1 - floor) * (dist - full)) / (far - full));
  }
  if (!w.fall || dist <= w.fall[0]) return w.damage;
  const [full, mid, end] = w.fall;
  if (dist <= mid) return w.damage * (1 - ((1 - FALL_MID) * (dist - full)) / (mid - full));
  return w.damage * Math.max(FALL_END, FALL_MID - ((FALL_MID - FALL_END) * (dist - mid)) / (end - mid));
}

// Seconds between shots of a held trigger, on average: what the host holds a player to.
export function cadence(w: WeaponDef): number {
  const n = w.burst ?? 1;
  return n > 1 ? ((n - 1) * (w.burstGap ?? 0) + w.interval) / n : w.interval;
}

// The wait after a shot, given how many have gone off in a row.
export function shotGap(w: WeaponDef, inRow: number, leftInBurst: number): number {
  if (w.burst && leftInBurst > 0) return w.burstGap ?? w.interval;
  if (!w.spool) return w.interval;
  return w.interval + (w.spool.slow - w.interval) * Math.max(0, 1 - inRow / w.spool.steps);
}

// Seconds before the first round of a one-at-a-time reload goes in.
export const SHELL_LEAD = 0.35;

// How long a reload takes with `have` rounds still in, as the host holds anyone to: a tactical reload.
export function reloadSeconds(w: WeaponDef, have: number): number {
  return w.shell ? Math.min(w.reload, SHELL_LEAD + (w.mag - have) * w.shell) : w.reload;
}

// What the shooter's own reload takes: an empty magazine also has the action worked, which the host does not wait for so older pages keep up.
export function reloadFor(w: WeaponDef, have: number): number {
  return reloadSeconds(w, have) + (empties(w, have) ? w.empty ?? 0 : 0);
}

export const empties = (w: WeaponDef, have: number): boolean => have === 0 && !w.shell && (w.empty ?? 0) > 0;

// What a hit on each part of a body is worth.
export function partMul(w: WeaponDef, part: 'head' | 'body' | 'limb'): number {
  return part === 'head' ? w.headMul : part === 'limb' ? w.limbMul ?? 1 : 1;
}

// Rounds already in when a shot cuts a one-at-a-time reload short.
export function loadedBy(w: WeaponDef, have: number, elapsed: number): number {
  return w.shell ? Math.max(0, Math.min(w.mag - have, Math.floor((elapsed - SHELL_LEAD) / w.shell))) : 0;
}

// How steady a scoped weapon is: loose until the sights have been up for a moment, held for a few seconds, then it drifts again.
export const BREATH_SETTLE = 0.6;
export const BREATH_HOLD = 3;

export function breathSteady(aimedFor: number): number {
  if (aimedFor <= 0.2) return 0;
  if (aimedFor < BREATH_SETTLE) return (aimedFor - 0.2) / (BREATH_SETTLE - 0.2);
  return aimedFor < BREATH_SETTLE + BREATH_HOLD ? 1 : Math.max(0, 1 - (aimedFor - BREATH_SETTLE - BREATH_HOLD) / 1.2);
}

// Where a scoped weapon's sight has wandered to, in radians (yaw, pitch): the view itself moves, so the reticle and the shot never part.
export function breathSway(w: WeaponDef, aim: number, steady: number, clock: number): [number, number] {
  const amp = (((w.breath ?? 0) * aim * (1 - steady)) * Math.PI) / 180;
  return [amp * Math.sin(clock * 2.3 + 0.6), amp * Math.sin(clock * 1.7)];
}

// Scales a shot's kick for the handling the weapon asks for: a settled trigger, or a measured pace.
export function kickScale(w: WeaponDef, inRow: number, sinceLast: number): number {
  let k = 1;
  if (w.steady) k *= 1 - w.steady.cut * Math.min(1, inRow / w.steady.steps);
  if (w.calm) k *= sinceLast >= w.calm ? 0.5 : 1.5;
  return k;
}
