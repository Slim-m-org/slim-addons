import { FIELD_HALF, GATES, OPENINGS } from './layout.ts';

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
  // Counts up each time they buy ammo, so their page knows to refill.
  tick: number;
}

export interface SvFrame {
  wave: number;
  phase: number;
  // Foes still to come plus those alive.
  left: number;
  // Milliseconds until the next wave while in the break.
  breakMs: number;
  kills: number;
  earned: number;
  boards: number[];
  doors: number;
  foes: FoeRec[];
  players: SvPlayer[];
}

export interface SvSave extends Omit<SvFrame, 'foes' | 'left'> {
  queue: [number, number, number];
  players: Array<SvPlayer & { earned: number; kills: number }>;
}

const YAW_STEPS = 128;
const CM = 100;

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
  const x = clampInt((f.x + FIELD_HALF) * CM, 0, 8191);
  const z = clampInt((f.z + FIELD_HALF) * CM, 0, 8191);
  const y = clampInt(f.y / 0.05, 0, 15);
  const m = f.kind | (f.state << 2) | (yawToStep(f.yaw) << 5) | (clampInt(f.hp, 0, 15) << 12) | (f.id << 16) | (clampInt(f.ph, 0, 15) << 21);
  return [(x << 17) | (z << 4) | y, m];
}

export function unpackFoe(p: number, m: number): FoeRec {
  return {
    id: (m >> 16) & 31, kind: m & 3, state: (m >> 2) & 7, yaw: stepToYaw((m >> 5) & 127), hp: (m >> 12) & 15, ph: (m >> 21) & 15,
    x: ((p >> 17) & 8191) / CM - FIELD_HALF, z: ((p >> 4) & 8191) / CM - FIELD_HALF, y: (p & 15) * 0.05,
  };
}

export const packBoards = (b: number[]): number => b.reduce((acc, n, i) => acc | (clampInt(n, 0, 7) << (3 * i)), 0);
export const unpackBoards = (v: number): number[] => OPENINGS.map((_, i) => (v >> (3 * i)) & 7);
export const packOwned = (owned: number, upg: number, tick: number): number => (owned & 7) | ((upg & 15) << 3) | ((tick & 15) << 7);

export function frameToWire(f: SvFrame): unknown {
  return {
    w: f.wave, ph: f.phase, n: f.left, tm: Math.round(f.breakMs), k: f.kills, ea: f.earned, bd: packBoards(f.boards), dr: f.doors,
    f: f.foes.map((r) => packFoe(r)),
    p: f.players.map((p) => [p.slot, p.points, p.st, p.rem, p.prog, packOwned(p.owned, p.upg, p.tick)]),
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

function parsePlayer(v: unknown): SvPlayer {
  const a = tuple(v, 6);
  const bits = int(a[5], 0, 0x7ff);
  return { slot: int(a[0], 0, 47), points: int(a[1], 0, 99999999), st: int(a[2], 0, 2), rem: int(a[3], 0, 120), prog: int(a[4], 0, 100), owned: bits & 7, upg: (bits >> 3) & 15, tick: (bits >> 7) & 15 };
}

export function parseFrame(d: unknown): SvFrame {
  if (!isObj(d)) throw new Error('z');
  const foes = list(d.f, MAX_FOES).map((v): FoeRec => {
    const a = tuple(v, 2);
    return unpackFoe(int(a[0], 0, 0x3fffffff), int(a[1], 0, 0x1ffffff));
  });
  if (new Set(foes.map((f) => f.id)).size !== foes.length) throw new Error('dup');
  return {
    wave: int(d.w, 0, 9999), phase: int(d.ph, 0, 2), left: int(d.n, 0, 9999), breakMs: int(d.tm, 0, 600000), kills: int(d.k, 0, 999999), earned: int(d.ea, 0, 99999999),
    boards: unpackBoards(int(d.bd, 0, 0xffffff)), doors: int(d.dr, 0, (1 << 2) - 1), foes, players: list(d.p, 12).map(parsePlayer),
  };
}

export function saveToWire(s: SvSave): unknown {
  return {
    w: s.wave, ph: s.phase, tm: Math.round(s.breakMs), k: s.kills, ea: s.earned, bd: packBoards(s.boards), dr: s.doors, q: s.queue,
    p: s.players.map((p) => [p.slot, p.points, p.st, p.rem, p.prog, packOwned(p.owned, p.upg, p.tick), p.earned, p.kills]),
  };
}

export function parseSave(d: unknown): SvSave {
  if (!isObj(d)) throw new Error('sv');
  const q = tuple(d.q, 3);
  return {
    wave: int(d.w, 0, 9999), phase: int(d.ph, 0, 2), breakMs: int(d.tm, 0, 600000), kills: int(d.k, 0, 999999), earned: int(d.ea, 0, 99999999),
    boards: unpackBoards(int(d.bd, 0, 0xffffff)), doors: int(d.dr, 0, (1 << 2) - 1), queue: [int(q[0], 0, 999), int(q[1], 0, 999), int(q[2], 0, 999)],
    players: list(d.p, 12).map((v) => {
      const a = list(v, 8);
      if (a.length !== 8) throw new Error('tuple');
      return { ...parsePlayer(a.slice(0, 6)), earned: int(a[6], 0, 99999999), kills: int(a[7], 0, 999999) };
    }),
  };
}

export const GATE_COUNT = GATES;
