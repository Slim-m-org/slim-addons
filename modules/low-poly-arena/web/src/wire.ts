import { readBallot, readPlan, type BallotMsg, type Plan } from './ballot.ts';
import { SHOT_ANGLE, WEAPONS } from './combat.ts';
import { CAMO_MAX } from './camo.ts';
import { MAX_DMG, MAX_SLOTS } from './consts.ts';
import { FUSE_MS, GRENADE_KILL, type GrenadeThrow } from './grenades.ts';
import { MODES } from './modes.ts';
import { KIND_COUNT, parseStreakFrame, type StreakFrame } from './streakwire.ts';
import { parseFrame, parseSave, type SvFrame, type SvSave } from './survival/pack.ts';
import { parseBombFrame, type BombFrame } from './bomb/pack.ts';
import { PROTO_BOMB } from './bomb/mode.ts';
import { PINE_MAP } from './creek.ts';

// Every peer message is hostile input: these parsers return a clean value or null, and never throw.

// `at` is the moment in the host's time that was on the shooter's screen, so the host tests the targets they saw.
export interface ShotClaim { n: number; w: number; o: [number, number, number]; yaw: number; pitch: number; seed: number; at: number }

export interface StateMsg {
  n: number;
  p: [number, number, number, number, number];
  f: number;
  w: number;
  rc: number;
  sh: ShotClaim[];
  // Grenades thrown since the last message, and whether the player hangs from a zipline.
  g?: GrenadeThrow[];
  z?: 0 | 1;
  // This page can play Tramway Square; pages from before it was added leave this out.
  sq?: number;
  // The page knows the 5v5 mode's rooms.
  bz?: number;
  // How many maps the page knows; pages from before Kestrel Junction leave it out and know six.
  mk?: number;
  // The page knows Pine Ridge with its river; pages from before it leave this out.
  pr?: number;
  // Bit 0 is the use key held; the bits above it say which of three offered cards the player is pressing for.
  v?: number;
  // Reloads begun so far; pages from before it was added leave this out.
  rl?: number;
}

// Raised when pages of two versions could no longer follow each other.
export const PROTO = 9;

// A Square run says 11, raised when its streets were laid out anew, which an old page reads as another version and says so; new pages take either.
export const PROTO_SQUARE = 11;

// A room on Kestrel Junction says 13, which a page from before the map reads as another version; new pages take it.
export const PROTO_JUNCTION = 13;

// A room on Pine Ridge says 14 since the river changed its ground, so a page that knows the old valley reads it as another version.
export const PROTO_PINE = 14;

// What a page says about the Pine Ridge it knows: 2 is the valley with the river.
export const PINE_REV = 2;

// The maps a page knows when it does not say: Arena to Quarry Gate.
export const MAPS_BEFORE_MK = 6;

// What a page says about the Square it knows. Pages up to 0.9 say 1, for streets that are no longer there.
export const SQUARE_REV = 2;

// Sent by every page that can read a 5v5 room, so a host knows when the mode would lose somebody.
export const BOMB_REV = 1;

export const sameVersion = (roster: unknown): boolean => {
  const pv = (roster as { pv?: unknown } | null)?.pv;
  const map = (roster as { o?: unknown } | null)?.o;
  // A Pine Ridge room from a host with the old valley would put this page's ground where the host has none.
  if (Array.isArray(map) && map[0] === PINE_MAP) return pv === PROTO_PINE;
  return pv === PROTO || pv === PROTO_SQUARE || pv === PROTO_BOMB || pv === PROTO_JUNCTION;
};

const pair = (v: unknown): [number, number] => {
  const a = tuple(v, 2);
  return [int(a[0], 0, MAX_WEAPON), int(a[1], 0, MAX_WEAPON)];
};

export type CmdMsg = { c: 'stress'; v: 0 | 1 } | { c: 'map' | 'bots' | 'mode' | 'streak' | 'level' | 'buy'; v: number } | { c: 'kit'; p: number; s: number; h?: [number, number] } | { c: 'camo'; v: number } | { c: 'vis'; v: 0 | 1 }
  | { c: 'suggest'; plan: Plan } | { c: 'vote'; id: number; yes: boolean }

export interface EntRec {
  slot: number;
  x: number; y: number; z: number;
  yaw: number; pitch: number;
  flags: number;
  hp: number;
  w: number;
  kills: number;
  deaths: number;
  rc: number;
  // Where the legs are in their stride, in hundredths of a radian.
  ph: number;
}

export type GameEvent =
  | { k: 'kill'; killer: number; victim: number; w: number; head: boolean }
  | { k: 'hit'; shooter: number; victim: number; dmg: number; head: boolean; kill?: boolean; post?: boolean }
  | { k: 'hurt'; victim: number; attacker: number; dmg: number; ox: number; oz: number }
  | { k: 'pickup'; idx: number; slot: number }
  | { k: 'round'; phase: number; winner: number }
  // A killstreak reward: phase 0 called in, 1 destroyed, 2 collected, 3 ran out.
  | { k: 'streak'; slot: number; kind: number; phase: number };

export interface ShotRec { slot: number; w: number; o: [number, number, number]; yaw: number; pitch: number; seed: number }

// A throw the host accepted, with the host's time of it.
export interface ThrowRec { slot: number; th: GrenadeThrow; t: number }

export interface WorldMsg {
  k: number;
  T: number;
  part: number;
  parts: number;
  e: EntRec[];
  ev: GameEvent[];
  sh: ShotRec[];
  gr?: ThrowRec[];
  pk: number;
  m: [number, number, number];
  streaks: StreakFrame;
  // Each team's score, in a team mode.
  ts?: number[];
  // What the game mode adds to each frame.
  z?: SvFrame;
  // The state of a mode of rounds.
  rf?: BombFrame;
}

export interface RosterEntry { slot: number; kind: 0 | 1; ref: string }

export interface RosterMsg {
  k: number;
  s: RosterEntry[];
  m: [number, number, number];
  pt: number[];
  x: 0 | 1;
  // Map, bot setting and mode, so a new host and every page agree on them.
  o: [number, number, number];
  // Bot difficulty; left out when it is normal.
  dl?: number;
  // Sent by a host that knows the Square, and whether a page that cannot play it is in the room.
  nh?: 1;
  ol?: 1;
  // A page in the room cannot play Kestrel Junction, so the next 5v5 match is on Quarry Gate.
  oj?: 1;
  // A page in the room cannot play Pine Ridge, so the room is not taken there.
  op?: 1;
  sv?: SvSave;
  // What a mode of rounds keeps for a host that takes over; its own parser reads it.
  rs?: unknown;
  // In a team mode: each roster entry's team, in the roster's order, and the teams' scores.
  tm?: number[];
  ts?: number[];
  // Who won the round that is being shown (-1 for none), while the end screen is up.
  rw?: number;
  // The vote on what to play next, while there is one.
  bl?: BallotMsg;
  // Each roster entry's weapon camo, in the roster's order; left out when nobody has one.
  cm?: number[];
  // Each roster entry's member key, in the roster's order, and the seats of people who are away.
  mb?: string[];
  // Which host's game this is: each host takes over at one above the newest it found.
  ep?: number;
  // Slots that must wait before suggesting again, and for how long.
  rt?: number[][];
  aw?: Array<[string, string, number, number, number, number]>;
}

export const FLAG_ALIVE = 1;
export const FLAG_CROUCH = 2;
export const FLAG_GROUND = 4;
export const FLAG_PROTECT = 8;
export const FLAG_BOT = 16;
export const FLAG_RELOAD = 32;
// In a world record: the player has not pressed Play yet. In a state message: the player has.
export const FLAG_WATCH = 64;
export const FLAG_PLAYING = 64;
export const FLAG_SCOPE = 128;
// World records only: playing, but waiting for a seat in a duel.
export const FLAG_QUEUE = 256;
// World records only: hanging from a zipline, and the grenades left, in two bits.
export const FLAG_ZIP = 512;
export const GRENADE_SHIFT = 10;

const MAX_COORD = 12000;
const MAX_WEAPON = WEAPONS.length - 1;
const MAX_MAP = 6;
const MAX_MODE = MODES.length - 1;
const MAX_YAW = 4 * SHOT_ANGLE;
const MAX_PITCH = 1.6 * SHOT_ANGLE;

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function int(v: unknown, lo: number, hi: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('num');
  const r = Math.round(v);
  if (r < lo || r > hi) throw new Error('range');
  return r;
}

function arr(v: unknown, max: number): unknown[] {
  if (!Array.isArray(v) || v.length > max) throw new Error('arr');
  return v;
}

function tuple(v: unknown, n: number): unknown[] {
  if (!Array.isArray(v) || v.length !== n) throw new Error('tuple');
  return v;
}

function guard<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

export function parseShot(v: unknown): ShotClaim {
  const a = tuple(v, 9);
  return {
    n: int(a[0], 0, 0xffffff),
    w: int(a[1], 0, MAX_WEAPON),
    o: [int(a[2], -MAX_COORD, MAX_COORD), int(a[3], -2000, 4000), int(a[4], -MAX_COORD, MAX_COORD)],
    yaw: int(a[5], -MAX_YAW, MAX_YAW),
    pitch: int(a[6], -MAX_PITCH, MAX_PITCH),
    seed: int(a[7], 0, 0xffffffff),
    at: int(a[8], 0, 0x7fffffff),
  };
}

function parseThrow(v: unknown): GrenadeThrow {
  const a = tuple(v, 8);
  const speed = (i: number): number => int(a[i], -3000, 3000);
  return {
    n: int(a[0], 0, 0xffffff),
    o: [int(a[1], -MAX_COORD, MAX_COORD), int(a[2], -2000, 4000), int(a[3], -MAX_COORD, MAX_COORD)],
    v: [speed(4), speed(5), speed(6)],
    fuse: int(a[7], 0, FUSE_MS),
  };
}

export function parseState(d: unknown): StateMsg | null {
  return guard(() => {
    if (!isObj(d) || d.t !== 's') throw new Error('t');
    const p = tuple(d.p, 5);
    const sh = d.sh === undefined ? [] : arr(d.sh, 6).map(parseShot);
    const g = d.g === undefined ? [] : arr(d.g, 2).map(parseThrow);
    return {
      n: int(d.n, 0, 0xffffff),
      p: [int(p[0], -MAX_COORD, MAX_COORD), int(p[1], -2000, 4000), int(p[2], -MAX_COORD, MAX_COORD), int(p[3], -20000, 20000), int(p[4], -1600, 1600)],
      f: int(d.f, 0, 255),
      w: int(d.w, 0, MAX_WEAPON),
      rc: int(d.rc, 0, 255),
      sh,
      ...(g.length ? { g } : {}),
      ...(d.z === 1 ? { z: 1 as const } : {}),
      ...(typeof d.sq === 'number' ? { sq: int(d.sq, 0, 99) } : {}),
      ...(typeof d.bz === 'number' ? { bz: int(d.bz, 0, 99) } : {}),
      ...(typeof d.mk === 'number' ? { mk: int(d.mk, 0, 99) } : {}),
      ...(typeof d.pr === 'number' ? { pr: int(d.pr, 0, 99) } : {}),
      ...(d.v === undefined ? {} : { v: int(d.v, 0, 7) }),
      ...(d.rl === undefined ? {} : { rl: int(d.rl, 0, 255) }),
    };
  });
}

export function parseCmd(d: unknown): CmdMsg | null {
  return guard(() => {
    if (!isObj(d) || d.t !== 'c') throw new Error('cmd');
    if (d.c === 'map') return { c: 'map', v: int(d.v, 0, MAX_MAP) };
    if (d.c === 'mode') return { c: 'mode', v: int(d.v, 0, MAX_MODE) };
    if (d.c === 'kit') return { c: 'kit', p: int(d.p, 0, MAX_WEAPON), s: int(d.s, 0, MAX_WEAPON), ...(d.h === undefined ? {} : { h: pair(d.h) }) };
    if (d.c === 'vis') return { c: 'vis', v: int(d.v, 0, 1) as 0 | 1 };
    if (d.c === 'camo') return { c: 'camo', v: int(d.v, 0, CAMO_MAX) };
    if (d.c === 'streak') return { c: 'streak', v: int(d.v, 0, KIND_COUNT - 1) };
    if (d.c === 'bots') return { c: 'bots', v: int(d.v, 0, 2) };
    if (d.c === 'level') return { c: 'level', v: int(d.v, 0, 2) };
    if (d.c === 'buy') return { c: 'buy', v: int(d.v, 0, 31) };
    if (d.c === 'suggest') return { c: 'suggest', plan: readPlan(d.v, int, MAX_MODE, MAX_MAP) };
    if (d.c === 'vote') return { c: 'vote', id: int(d.id, 0, 0xffff), yes: int(d.v, 0, 1) === 1 };
    if (d.c !== 'stress') throw new Error('cmd');
    return { c: 'stress', v: int(d.v, 0, 1) as 0 | 1 };
  });
}

export function parseRecs(v: unknown): EntRec[] {
  return arr(v, MAX_SLOTS).map(parseEnt);
}

function text(v: unknown): string {
  if (typeof v !== 'string' || Array.from(v).length > 16) throw new Error('str');
  return v;
}

// One bad away seat is dropped; the roster that carries it is still good.
function keepAway(v: unknown): Array<[string, string, number, number, number, number]> {
  try {
    return [parseAway(v)];
  } catch {
    return [];
  }
}

function parseAway(v: unknown): [string, string, number, number, number, number] {
  const a = tuple(v, 6);
  return [text(a[0]), text(a[1]), int(a[2], 0, 9999), int(a[3], 0, 9999), int(a[4], 0, 99), int(a[5], -1, 1)];
}

function parseEnt(v: unknown): EntRec {
  const a = tuple(v, 13);
  return {
    slot: int(a[0], 0, MAX_SLOTS - 1),
    x: int(a[1], -MAX_COORD, MAX_COORD), y: int(a[2], -2000, 4000), z: int(a[3], -MAX_COORD, MAX_COORD),
    yaw: int(a[4], -20000, 20000), pitch: int(a[5], -1600, 1600),
    flags: int(a[6], 0, 4095), hp: int(a[7], 0, 100), w: int(a[8], 0, MAX_WEAPON),
    kills: int(a[9], 0, 9999), deaths: int(a[10], 0, 9999), rc: int(a[11], 0, 255), ph: int(a[12], 0, 629),
  };
}

function parseEvent(v: unknown): GameEvent {
  const a = arr(v, 8);
  const slot = (x: unknown): number => int(x, 0, MAX_SLOTS - 1);
  switch (a[0]) {
    case 1: return { k: 'kill', killer: slot(a[1]), victim: slot(a[2]), w: a[4] === 2 ? GRENADE_KILL : int(a[3], 0, MAX_WEAPON), head: a[4] === 1 };
    case 2: return { k: 'hit', shooter: slot(a[1]), victim: slot(a[2]), dmg: int(a[3], 0, MAX_DMG), head: a[4] === 1 || a[4] === 3, ...(a[4] === 2 || a[4] === 3 ? { kill: true } : {}), ...(a[4] === 4 ? { post: true } : {}) };
    case 3: return { k: 'hurt', victim: slot(a[1]), attacker: slot(a[2]), dmg: int(a[3], 0, MAX_DMG), ox: int(a[4], -MAX_COORD, MAX_COORD), oz: int(a[5], -MAX_COORD, MAX_COORD) };
    case 4: return { k: 'pickup', idx: int(a[1], 0, 63), slot: slot(a[2]) };
    case 5: return { k: 'round', phase: int(a[1], 0, 1), winner: int(a[2], -1, MAX_SLOTS - 1) };
    case 6: return { k: 'streak', slot: slot(a[1]), kind: int(a[2], 0, KIND_COUNT - 1), phase: int(a[3], 0, 3) };
    default: throw new Error('ev');
  }
}

function parseShotRec(v: unknown): ShotRec {
  const a = tuple(v, 8);
  return {
    slot: int(a[0], 0, MAX_SLOTS - 1), w: int(a[1], 0, MAX_WEAPON),
    o: [int(a[2], -MAX_COORD, MAX_COORD), int(a[3], -2000, 4000), int(a[4], -MAX_COORD, MAX_COORD)],
    yaw: int(a[5], -MAX_YAW, MAX_YAW), pitch: int(a[6], -MAX_PITCH, MAX_PITCH), seed: int(a[7], 0, 0xffffffff),
  };
}

function parseThrowRec(v: unknown): ThrowRec {
  const a = tuple(v, 10);
  return { slot: int(a[0], 0, MAX_SLOTS - 1), th: parseThrow(a.slice(1, 9)), t: int(a[9], 0, 0x7fffffff) };
}

function parseScores(v: unknown): number[] {
  return arr(v, 2).map((x) => int(x, 0, 9999));
}

function parseMatch(v: unknown): [number, number, number] {
  const m = tuple(v, 3);
  return [int(m[0], 0, 1), int(m[1], 0, 3600000), int(m[2], 0, 100000)];
}

export function parseWorld(d: unknown): WorldMsg | null {
  return guard(() => {
    if (!isObj(d) || d.t !== 'w') throw new Error('t');
    const part = int(d.part ?? 0, 0, 7);
    const parts = int(d.parts ?? 1, 1, 8);
    if (part >= parts) throw new Error('part');
    return {
      k: int(d.k, 0, 0x7fffffff),
      T: int(d.T, 0, 0x7fffffff),
      part,
      parts,
      e: arr(d.e, MAX_SLOTS).map(parseEnt),
      ev: arr(d.ev ?? [], 32).map(parseEvent),
      sh: arr(d.sh ?? [], 48).map(parseShotRec),
      gr: arr(d.gr ?? [], 12).map(parseThrowRec),
      pk: int(d.pk, 0, 0xffffffff),
      m: parseMatch(d.m),
      streaks: parseStreakFrame(d),
      ...(d.ts === undefined ? {} : { ts: parseScores(d.ts) }),
      ...(d.z === undefined ? {} : { z: parseFrame(d.z) }),
      ...(d.rf === undefined ? {} : { rf: parseBombFrame(d.rf) }),
    };
  });
}

export function parseRoster(d: unknown): RosterMsg | null {
  return guard(() => {
    if (!isObj(d) || d.t !== 'r') throw new Error('t');
    const s = arr(d.s, MAX_SLOTS).map((v): RosterEntry => {
      const a = tuple(v, 3);
      const kind = int(a[1], 0, 1) as 0 | 1;
      if (typeof a[2] !== 'string' || a[2].length > 64) throw new Error('ref');
      return { slot: int(a[0], 0, MAX_SLOTS - 1), kind, ref: a[2] };
    });
    const slots = new Set(s.map((e) => e.slot));
    if (slots.size !== s.length) throw new Error('dup');
    const m = tuple(d.m, 3);
    const o = tuple(d.o, 3);
    return {
      k: int(d.k, 0, 0x7fffffff),
      ...(d.ep === undefined ? {} : { ep: int(d.ep, 0, 0xffffff) }),
      s,
      m: [int(m[0], 0, 1), int(m[1], 0, 3600000), int(m[2], 0, 100000)],
      pt: arr(d.pt, 64).map((x) => int(x, 0, 600000)),
      x: int(d.x, 0, 1) as 0 | 1,
      o: [int(o[0], 0, MAX_MAP), int(o[1], 0, 2), int(o[2], 0, MAX_MODE)],
      ...(d.rt === undefined ? {} : { rt: arr(d.rt, MAX_SLOTS).map((v) => { const a = tuple(v, 2); return [int(a[0], 0, MAX_SLOTS - 1), int(a[1], 0, 60000)]; }) }),
      ...(d.dl === undefined ? {} : { dl: int(d.dl, 0, 2) }),
      ...(d.nh === 1 ? { nh: 1 as const } : {}),
      ...(d.ol === 1 ? { ol: 1 as const } : {}),
      ...(d.oj === 1 ? { oj: 1 as const } : {}),
      ...(d.op === 1 ? { op: 1 as const } : {}),
      ...(d.rw === undefined ? {} : { rw: int(d.rw, -1, MAX_SLOTS - 1) }),
      ...(d.bl === undefined ? {} : { bl: readBallot(d.bl, int, MAX_MODE, MAX_MAP) }),
      ...(d.sv === undefined ? {} : { sv: parseSave(d.sv) }),
      ...(d.rs === undefined ? {} : { rs: d.rs }),
      ...(d.tm === undefined ? {} : { tm: arr(d.tm, MAX_SLOTS).map((x) => int(x, 0, 1)) }),
      ...(d.ts === undefined ? {} : { ts: parseScores(d.ts) }),
      ...(d.cm === undefined ? {} : { cm: arr(d.cm, MAX_SLOTS).map((x) => int(x, 0, CAMO_MAX)) }),
      ...(d.mb === undefined ? {} : { mb: arr(d.mb, MAX_SLOTS).map(text) }),
      ...(d.aw === undefined ? {} : { aw: arr(d.aw, 8).flatMap(keepAway) }),
    };
  });
}

export function encode(msg: unknown): string {
  return JSON.stringify(msg);
}

export function claimToWire(s: ShotClaim): number[] {
  return [s.n, s.w, s.o[0], s.o[1], s.o[2], s.yaw, s.pitch, s.seed, s.at];
}

export function shotToWire(s: ShotRec): number[] {
  return [s.slot, s.w, s.o[0], s.o[1], s.o[2], s.yaw, s.pitch, s.seed];
}

export function throwToWire(slot: number, th: GrenadeThrow, t: number): number[] {
  return [slot, th.n, th.o[0], th.o[1], th.o[2], th.v[0], th.v[1], th.v[2], th.fuse, Math.round(t)];
}

export function throwClaimToWire(th: GrenadeThrow): number[] {
  return [th.n, th.o[0], th.o[1], th.o[2], th.v[0], th.v[1], th.v[2], th.fuse];
}
