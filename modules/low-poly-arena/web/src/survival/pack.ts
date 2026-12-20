import { BOX_NONE, BOX_ROLLING, FORGE_BASE } from './shop.ts';
import { unpackOffer, packOffer } from './cards.ts';
import { FOES } from './foes.ts';
import { FIELD_HALF, OPENINGS, STRIKE_NONE } from './layout.ts';

const KIND_COUNT = FOES.length;

// Everything the survival mode puts on the wire. Foes travel as two integers each, and every parser here throws on anything odd:
// wire.ts catches it and drops the whole message.

export const MAX_FOES = 32;
export const PHASE_PREP = 0;
export const PHASE_ON = 1;
export const PHASE_OVER = 2;

export interface FoeRec { id: number; kind: number; state: number; x: number; y: number; z: number; yaw: number; hp: number; ph: number }

export interface SvPlayer {
  slot: number;
  points: number;
  // 0 on their feet, 1 down and waiting for a hand, 2 out until the next wave.
  st: number;
  // Seconds left before a downed player is out, and how far a reviver has got in percent.
  rem: number;
  prog: number;
  owned: number;
  upg: number;
  // Three bits for each weapon: how far it has been sharpened at the forge, 0 to 5.
  wl: number;
  // Counts up each time they buy ammo, so their page knows to refill.
  tick: number;
  // Reward cards held as bits, the three on offer, Last Stands left, and whether they have asked to start the next wave.
  cards: number;
  offer: number[];
  lives: number;
  ready: boolean;
  // What the mystery crate holds out to them (see shop.ts), and the whole seconds before it shuts.
  box: number;
  boxSec: number;
  // For the end screen.
  kills: number;
  dmg: number;
  revives: number;
  repairs: number;
  downs: number;
}

// A timed gift for the whole team, and one lying on the floor waiting to be walked over.
export interface Buff { type: number; sec: number }
export interface Drop { type: number; x: number; z: number; sec: number }

export const MAX_DROPS = 6;
export const BUFF_TYPES = 4;

export interface SvFrame {
  // 0 an ordinary wave, 1 a whiteout, 2 a blackout, 3 a rush.
  special: number;
  // The sled is waiting outside the garage gate, how far the team's stand on its pad has got in percent, and whether the run was won.
  exit: number;
  pad: number;
  won: boolean;
  // The three floor traps (see Traps.frame), and whether the boards are strapped with iron.
  traps: number[];
  iron: boolean;
  buffs: Buff[];
  drops: Drop[];
  wave: number;
  phase: number;
  // Foes still to come plus those alive.
  left: number;
  // Milliseconds until the next wave while in the break.
  breakMs: number;
  kills: number;
  earned: number;
  // Tenths of a second since the first wave began, 0 from a host that does not count them, and the most players the run has had at once.
  time: number;
  crew: number;
  boards: number[];
  doors: number;
  // 0 dark, 1 the generator runs, 2 the lamp is lit; and where its beam points in hundredths of a radian.
  power: number;
  beam: number;
  // Tenths of a second until the clock strikes, negative once it has; STRIKE_NONE when no strike is due.
  strike: number;
  // The red lanterns that are out, as bits; whether the bell still tolls, is stopped or it is dawn; and how far the rope has been held, in percent.
  lanterns: number;
  bell: number;
  rope: number;
  foes: FoeRec[];
  players: SvPlayer[];
}

export interface SvStash { key: string; p: SvPlayer & { earned: number } }

export interface SvSave extends Omit<SvFrame, 'foes' | 'left'> {
  queue: number[];
  players: Array<SvPlayer & { earned: number }>;
  stash?: SvStash[];
  // The member key (or name) of each player in `players`, in the same order.
  keys?: string[];
}

const YAW_STEPS = 128;
// A day of play, in tenths of a second.
const MAX_TIME = 864000;
const CM = 48;

const clampInt = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, Math.round(v)));

export const yawToStep = (yaw: number): number => ((Math.round((yaw / (Math.PI * 2)) * YAW_STEPS) % YAW_STEPS) + YAW_STEPS) % YAW_STEPS;
export const stepToYaw = (s: number): number => {
  const y = (s / YAW_STEPS) * Math.PI * 2;
  return y > Math.PI ? y - Math.PI * 2 : y;
};

// What a foe looks like once it has been through the wire, so the host can test shots against what pages draw.
export function quantize(f: { x: number; y: number; z: number; yaw: number }): { x: number; y: number; z: number; yaw: number } {
  const [p, m] = packFoe({ id: 0, kind: 0, state: 0, ...f, hp: 0, ph: 0 });
  const r = unpackFoe(p, m);
  return { x: r.x, y: r.y, z: r.z, yaw: r.yaw };
}

export function packFoe(f: Pick<FoeRec, 'id' | 'kind' | 'state' | 'x' | 'y' | 'z' | 'yaw' | 'hp' | 'ph'>): [number, number] {
  const x = clampInt((f.x + FIELD_HALF) * CM, 0, 4095);
  const z = clampInt((f.z + FIELD_HALF) * CM, 0, 4095);
  const y = clampInt(f.y / 0.05, 0, 127);
  const m = (f.kind & 3) | ((f.state & 7) << 2) | (yawToStep(f.yaw) << 5) | (clampInt(f.hp, 0, 15) << 12) | (f.id << 16) | (clampInt(f.ph, 0, 15) << 21) | ((f.kind >> 2) << 25) | ((f.state >> 3) << 27);
  return [(x << 19) | (z << 7) | y, m];
}

export function unpackFoe(p: number, m: number): FoeRec {
  return {
    id: (m >> 16) & 31, kind: (m & 3) | (((m >> 25) & 3) << 2), state: ((m >> 2) & 7) | (((m >> 27) & 3) << 3), yaw: stepToYaw((m >> 5) & 127), hp: (m >> 12) & 15, ph: (m >> 21) & 15,
    x: ((p >> 19) & 4095) / CM - FIELD_HALF, z: ((p >> 7) & 4095) / CM - FIELD_HALF, y: (p & 127) * 0.05,
  };
}

// Eight openings to a number, three bits each.
const PER_INT = 8;
// A page last on the other map still reads a roster whose gates are numbered for the layout that sent it.
const MAX_DOOR_MASK = (1 << 16) - 1;

const boardInts = (): number => Math.ceil(OPENINGS.length / PER_INT);
export const packBoards = (b: number[]): number[] => Array.from({ length: boardInts() }, (_, k) => b.slice(k * PER_INT, (k + 1) * PER_INT).reduce((acc, n, i) => acc | (clampInt(n, 0, 7) << (3 * i)), 0));
export const unpackBoards = (v: number[]): number[] => OPENINGS.map((_, i) => ((v[Math.floor(i / PER_INT)] ?? 0) >> (3 * (i % PER_INT))) & 7);
// The page may still be on another map when a frame names its boards, so the length comes from the frame, not the layout.
const MAX_BOARD_INTS = 16;
const parseBoards = (v: unknown): number[] => {
  const ints = list(v, MAX_BOARD_INTS).map((n) => int(n, 0, 0xffffff));
  if (ints.length === boardInts()) return unpackBoards(ints);
  return Array.from({ length: Math.max(ints.length, 1) * PER_INT }, (_, i) => ((ints[Math.floor(i / PER_INT)] ?? 0) >> (3 * (i % PER_INT))) & 7);
};
// Eighteen bits for the weapons, then the five upgrades and the four ticks. A save from before the crate's own guns has fifteen.
export const OWNED_BITS = 18;
const OLD_OWNED_BITS = 15;
export const packOwned = (owned: number, upg: number, tick: number): number => (owned & ((1 << OWNED_BITS) - 1)) | ((upg & 31) << OWNED_BITS) | ((tick & 15) << (OWNED_BITS + 5));

const DROP_MAX = FIELD_HALF * 20;
const packDrop = (d: Drop): number[] => [d.type, clampInt((d.x + FIELD_HALF) * 10, 0, DROP_MAX), clampInt((d.z + FIELD_HALF) * 10, 0, DROP_MAX), clampInt(d.sec, 0, 99)];
const packBuff = (b: Buff): number[] => [b.type, clampInt(b.sec, 0, 99)];

// A member key or name is cut by code points, so the cut never splits an emoji and the relay never sees a lone surrogate.
export const KEY_MAX = 16;
export const cutKey = (key: string): string => Array.from(key).slice(0, KEY_MAX).join('');

const packPlayer = (p: SvPlayer): number[] => [
  p.slot, clampInt(p.points, 0, 99999999), p.st, p.rem, p.prog, packOwned(p.owned, p.upg, p.tick), p.wl, (p.cards & 255) | ((p.lives & 7) << 8) | (p.ready ? 1 << 11 : 0) | ((p.box + 1) << 12) | (clampInt(p.boxSec, 0, 15) << 17), packOffer(p.offer),
  clampInt(p.kills, 0, 999999), clampInt(Math.round(p.dmg / 10), 0, 9999999), clampInt(p.revives, 0, 99999), clampInt(p.repairs, 0, 99999), clampInt(p.downs, 0, 99999),
];

export function frameToWire(f: SvFrame): unknown {
  return {
    sp: f.special, bf: f.buffs.map(packBuff), dp: f.drops.map(packDrop), w: f.wave, ph: f.phase, n: f.left, tm: Math.round(f.breakMs), k: f.kills, ea: f.earned, rt: clampInt(f.time, 0, MAX_TIME), cr: f.crew, bd: packBoards(f.boards), dr: f.doors,
    f: f.foes.map((r) => packFoe(r)), p: f.players.map(packPlayer),
    ex: f.exit | (f.won ? 2 : 0) | (f.iron ? 4 : 0) | (f.power << 3), bm: f.beam, sk: f.strike, pd: f.pad, tr: f.traps, qu: f.lanterns | (f.bell << 3), rp: f.rope,
  };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function int(v: unknown, lo: number, hi: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('num');
  const r = Math.round(v);
  if (r < lo || r > hi) throw new Error('range');
  return r;
}

function list(v: unknown, max: number): unknown[] {
  if (!Array.isArray(v) || v.length > max) throw new Error('arr');
  return v;
}

function tuple(v: unknown, n: number): unknown[] {
  if (!Array.isArray(v) || v.length !== n) throw new Error('tuple');
  return v;
}

const boxOf = (n: number): number => (n === BOX_ROLLING || n < OWNED_BITS ? n : BOX_NONE);

function parsePlayer(v: unknown, width = OWNED_BITS): SvPlayer {
  const a = tuple(v, 14);
  const bits = int(a[5], 0, 2 ** (width + 9) - 1);
  const flags = int(a[7], 0, 0x1fffff);
  const offer = unpackOffer(int(a[8], 0, 0x7ff));
  return {
    slot: int(a[0], 0, 47), points: int(a[1], 0, 99999999), st: int(a[2], 0, 2), rem: int(a[3], 0, 120), prog: int(a[4], 0, 100), owned: bits & ((1 << width) - 1), upg: (bits >> width) & 31, tick: (bits >> (width + 5)) & 15, wl: int(a[6], 0, FORGE_BASE ** OWNED_BITS),
    cards: flags & 255, lives: (flags >> 8) & 7, ready: (flags & (1 << 11)) !== 0, box: boxOf(((flags >> 12) & 31) - 1), boxSec: (flags >> 17) & 15, offer, kills: int(a[9], 0, 999999), dmg: int(a[10], 0, 9999999) * 10, revives: int(a[11], 0, 99999), repairs: int(a[12], 0, 99999), downs: int(a[13], 0, 99999),
  };
}

// A page still on the other map reads a roster with another number of traps.
const MAX_TRAPS = 8;
const parseTraps = (v: unknown): number[] => list(v, MAX_TRAPS).map((n) => int(n, 0, 199));

function parseBuffs(v: unknown): Buff[] {
  return list(v, BUFF_TYPES).map((b) => {
    const a = tuple(b, 2);
    return { type: int(a[0], 0, BUFF_TYPES - 1), sec: int(a[1], 0, 99) };
  });
}

function parseDrops(v: unknown): Drop[] {
  return list(v, MAX_DROPS).map((b) => {
    const a = tuple(b, 4);
    return { type: int(a[0], 0, BUFF_TYPES - 1), x: int(a[1], 0, DROP_MAX) / 10 - FIELD_HALF, z: int(a[2], 0, DROP_MAX) / 10 - FIELD_HALF, sec: int(a[3], 0, 99) };
  });
}

function parseQuest(d: Record<string, unknown>): Pick<SvFrame, 'lanterns' | 'bell' | 'rope'> {
  const qu = int(d.qu ?? 0, 0, 23);
  return { lanterns: qu & 7, bell: qu >> 3, rope: int(d.rp ?? 0, 0, 100) };
}

export function parseFrame(d: unknown): SvFrame {
  if (!isObj(d)) throw new Error('z');
  const foes = list(d.f, MAX_FOES).map((v): FoeRec => {
    const a = tuple(v, 2);
    return unpackFoe(int(a[0], 0, 0x7fffffff), int(a[1], 0, 0x1fffffff));
  });
  if (foes.some((f) => f.kind >= KIND_COUNT)) throw new Error('kind');
  if (new Set(foes.map((f) => f.id)).size !== foes.length) throw new Error('dup');
  const ex = int(d.ex, 0, 31);
  return {
    ...parseQuest(d),
    special: int(d.sp, 0, 3), buffs: parseBuffs(d.bf), drops: parseDrops(d.dp), exit: ex & 1, won: (ex & 2) !== 0, iron: (ex & 4) !== 0, power: Math.min(2, ex >> 3), beam: int(d.bm ?? 0, 0, 629), strike: int(d.sk ?? STRIKE_NONE, -200, STRIKE_NONE), pad: int(d.pd, 0, 100), traps: parseTraps(d.tr),
    wave: int(d.w, 0, 9999), phase: int(d.ph, 0, 2), left: int(d.n, 0, 9999), breakMs: int(d.tm, 0, 600000), kills: int(d.k, 0, 999999), earned: int(d.ea, 0, 99999999), time: int(d.rt ?? 0, 0, MAX_TIME), crew: int(d.cr ?? 0, 0, 12),
    boards: parseBoards(d.bd), doors: int(d.dr, 0, MAX_DOOR_MASK), foes, players: list(d.p, 12).map((p) => parsePlayer(p)),
  };
}

export function saveToWire(s: SvSave): unknown {
  return {
    sp: s.special, bf: s.buffs.map(packBuff), dp: s.drops.map(packDrop), w: clampInt(s.wave, 0, 9999), ph: s.phase, tm: clampInt(s.breakMs, 0, 600000), k: clampInt(s.kills, 0, 999999), ea: clampInt(s.earned, 0, 99999999), rt: clampInt(s.time, 0, MAX_TIME), cr: s.crew, bd: packBoards(s.boards), dr: s.doors, q: s.queue,
    ow: OWNED_BITS, p: s.players.map((p) => [...packPlayer(p), clampInt(p.earned, 0, 99999999)]),
    ...(s.keys && s.keys.length > 0 ? { pk: s.keys.map(cutKey) } : {}), ex: s.exit | (s.won ? 2 : 0) | (s.iron ? 4 : 0) | (s.power << 3), pd: s.pad, tr: s.traps, sk: s.strike, qu: s.lanterns | (s.bell << 3),
    ...(s.stash && s.stash.length > 0 ? { sh: s.stash.map((e) => [cutKey(e.key), ...packPlayer(e.p), clampInt(e.p.earned, 0, 99999999)]) } : {}),
  };
}

export function parseSave(d: unknown): SvSave {
  if (!isObj(d)) throw new Error('sv');
  const q = tuple(d.q, KIND_COUNT);
  const width = d.ow === OWNED_BITS ? OWNED_BITS : OLD_OWNED_BITS;
  const ex = int(d.ex, 0, 31);
  return {
    ...parseQuest(d),
    special: int(d.sp, 0, 3), buffs: parseBuffs(d.bf), drops: parseDrops(d.dp), exit: ex & 1, won: (ex & 2) !== 0, iron: (ex & 4) !== 0, power: Math.min(2, ex >> 3), beam: int(d.bm ?? 0, 0, 629), strike: int(d.sk ?? STRIKE_NONE, -200, STRIKE_NONE), pad: int(d.pd, 0, 100), traps: parseTraps(d.tr),
    wave: int(d.w, 0, 9999), phase: int(d.ph, 0, 2), breakMs: int(d.tm, 0, 600000), kills: int(d.k, 0, 999999), earned: int(d.ea, 0, 99999999), time: int(d.rt ?? 0, 0, MAX_TIME), crew: int(d.cr ?? 0, 0, 12),
    boards: parseBoards(d.bd), doors: int(d.dr, 0, MAX_DOOR_MASK), queue: q.map((n) => int(n, 0, 999)),
    players: list(d.p, 12).map((v) => {
      const a = list(v, 15);
      if (a.length !== 15) throw new Error('tuple');
      return { ...parsePlayer(a.slice(0, 14), width), earned: int(a[14], 0, 99999999) };
    }),
    keys: list(d.pk ?? [], 12).map((k) => (typeof k === 'string' ? cutKey(k) : '')),
    stash: list(d.sh ?? [], 8).map((v) => {
      const a = list(v, 16);
      if (a.length !== 16 || typeof a[0] !== 'string') throw new Error('stash');
      return { key: cutKey(a[0]), p: { ...parsePlayer(a.slice(1, 15), width), earned: int(a[15], 0, 99999999) } };
    }),
  };
}
