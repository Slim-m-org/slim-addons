// Weapon camos: what each one looks like, how it is earned, and how the daily crate picks. No rendering here.

export type PatternKind = 'flat' | 'blotch' | 'stripe' | 'check' | 'cells' | 'bands' | 'dots';
export type Tier = 'common' | 'uncommon' | 'rare';

export interface CamoDef {
  id: number;
  name: string;
  track: 'career' | 'crate';
  // Career camos: kills needed. Crate camos: 0.
  need: number;
  tier?: Tier;
  kind: PatternKind;
  // Colours the pattern picks between, as sRGB hex.
  colors: number[];
}

// Four bot kills count as one, so playing alone still gets somewhere but a lobby of people gets there faster.
export const BOTS_PER_KILL = 4;
export const DAY_MS = 86400000;
export const TIER_WEIGHT: Record<Tier, number> = { common: 10, uncommon: 5, rare: 2 };

const career = (id: number, name: string, need: number, kind: PatternKind, colors: number[]): CamoDef => ({ id, name, track: 'career', need, kind, colors });
const crate = (id: number, name: string, tier: Tier, kind: PatternKind, colors: number[]): CamoDef => ({ id, name, track: 'crate', need: 0, tier, kind, colors });

// Id 0 is no camo. Career ids come first and rise with the kills they need.
export const CAMOS: readonly CamoDef[] = [
  career(1, 'Dune', 10, 'flat', [0xb89a63]),
  career(2, 'Fern', 30, 'blotch', [0x4d6a3a, 0x2f4526, 0x7d9150]),
  career(3, 'Slate', 60, 'stripe', [0x56667a, 0x39444f]),
  career(4, 'Rust', 120, 'blotch', [0x8a4a26, 0x5a2e19, 0xb36a35]),
  career(5, 'Harbour', 250, 'check', [0x24364f, 0xdfe5ea]),
  career(6, 'Ember', 450, 'cells', [0x8c2a1c, 0x1e1b1a, 0xd9762b]),
  career(7, 'Glacier', 800, 'blotch', [0xcfe6ee, 0x8cc0d4, 0x4c8aa3]),
  career(8, 'Dusk', 1300, 'stripe', [0x5b3d86, 0x2c2147, 0x8c70b5]),
  career(9, 'Brass', 2000, 'bands', [0xc59a3a, 0x7d5d1b, 0xe3c46b]),
  career(10, 'Obsidian', 3200, 'cells', [0x17191d, 0x2a2e36, 0x4b2f78]),
  career(11, 'Aurora', 5000, 'bands', [0x2fae8a, 0x2c6f9a, 0x7a4fb0, 0x1d3c52]),
  career(12, 'Summit', 8000, 'check', [0xd4aa3c, 0xf1ece0, 0x2b2f38]),
  crate(13, 'Lemon', 'common', 'flat', [0xe3cf4a]),
  crate(14, 'Coral', 'common', 'blotch', [0xe0705a, 0xf2a58f, 0xb2473a]),
  crate(15, 'Pine', 'common', 'stripe', [0x244d3a, 0x16302a]),
  crate(16, 'Paper', 'common', 'check', [0xf0eee6, 0x2d3036]),
  crate(17, 'Lagoon', 'uncommon', 'blotch', [0x1f8f94, 0x14595f, 0x6bc7c1]),
  crate(18, 'Candy', 'uncommon', 'dots', [0xe8dce4, 0xd95f8f]),
  crate(19, 'Sunset', 'uncommon', 'bands', [0xd9762b, 0xc03e5a, 0x7a2f6b]),
  crate(20, 'Midnight', 'rare', 'cells', [0x0c1022, 0x1c2a5c, 0x6a86d6]),
];

export const CAMO_MAX = CAMOS.length;
export const CRATE_CAMOS: readonly CamoDef[] = CAMOS.filter((c) => c.track === 'crate');
export const CAREER_CAMOS: readonly CamoDef[] = CAMOS.filter((c) => c.track === 'career');

export const camoById = (id: number): CamoDef | null => CAMOS.find((c) => c.id === id) ?? null;

export const careerPoints = (c: { kills: number; bots: number }): number => c.kills + Math.floor(c.bots / BOTS_PER_KILL);

const bitOf = (id: number): number => 1 << (id - CRATE_CAMOS[0].id);

export const owns = (mask: number, id: number): boolean => CRATE_CAMOS.some((c) => c.id === id) && (mask & bitOf(id)) !== 0;

export function unlocked(id: number, points: number, mask: number): boolean {
  if (id === 0) return true;
  const def = camoById(id);
  if (!def) return false;
  return def.track === 'career' ? points >= def.need : owns(mask, id);
}

export interface CamoSave { own: number; day: number; sel: number }

export const EMPTY_SAVE: CamoSave = { own: 0, day: -1, sel: 0 };

// Whatever a page wrote by hand or an older version left is checked field by field.
export function cleanCamoSave(raw: unknown): CamoSave {
  if (typeof raw !== 'object' || raw === null) return { ...EMPTY_SAVE };
  const o = raw as Record<string, unknown>;
  const whole = (v: unknown, hi: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= hi ? v : null);
  const full = (1 << CRATE_CAMOS.length) - 1;
  const day = typeof o.day === 'number' && Number.isInteger(o.day) && o.day >= -1 && o.day < 1e7 ? o.day : -1;
  return { own: whole(o.own, full) ?? 0, day, sel: whole(o.sel, CAMO_MAX) ?? 0 };
}

export const utcDay = (ms: number): number => Math.floor(ms / DAY_MS);

// One crate a UTC day. A clock turned forward opens another, since the page is trusted with its own clock.
export const crateReady = (save: CamoSave, nowMs: number): boolean => utcDay(nowMs) > save.day;

export const msToCrate = (nowMs: number): number => (utcDay(nowMs) + 1) * DAY_MS - nowMs;

export const crateComplete = (mask: number): boolean => CRATE_CAMOS.every((c) => owns(mask, c.id));

export interface Odds { id: number; percent: number }

// What is still to be found; once the set is whole, every camo can come again.
export function crateOdds(mask: number): Odds[] {
  const left = crateComplete(mask) ? CRATE_CAMOS : CRATE_CAMOS.filter((c) => !owns(mask, c.id));
  const total = left.reduce((n, c) => n + TIER_WEIGHT[c.tier ?? 'common'], 0);
  return left.map((c) => ({ id: c.id, percent: (TIER_WEIGHT[c.tier ?? 'common'] / total) * 100 }));
}

export function rollCrate(mask: number, rnd: () => number): number {
  const odds = crateOdds(mask);
  let at = rnd() * 100;
  for (const o of odds) {
    at -= o.percent;
    if (at < 0) return o.id;
  }
  return odds[odds.length - 1].id;
}

export function openCrate(save: CamoSave, nowMs: number, rnd: () => number): { save: CamoSave; won: number; repeat: boolean } | null {
  if (!crateReady(save, nowMs)) return null;
  const won = rollCrate(save.own, rnd);
  return { save: { ...save, own: save.own | bitOf(won), day: utcDay(nowMs) }, won, repeat: owns(save.own, won) };
}

const fract = (v: number): number => v - Math.floor(v);

function hash(x: number, y: number, z: number): number {
  return fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
}

function noise(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const s = (t: number): number => t * t * (3 - 2 * t);
  const fx = s(x - ix);
  const fy = s(y - iy);
  const fz = s(z - iz);
  const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
  const at = (dx: number, dy: number, dz: number): number => hash(ix + dx, iy + dy, iz + dz);
  return lerp(
    lerp(lerp(at(0, 0, 0), at(1, 0, 0), fx), lerp(at(0, 1, 0), at(1, 1, 0), fx), fy),
    lerp(lerp(at(0, 0, 1), at(1, 0, 1), fx), lerp(at(0, 1, 1), at(1, 1, 1), fx), fy),
    fz,
  );
}

const wrap = (i: number, n: number): number => ((Math.floor(i) % n) + n) % n;

// Which of a camo's colours sits at a point on the gun, in the gun's own metres. `tri` is the face, for the faceted look.
export function camoIndex(def: CamoDef, x: number, y: number, z: number, tri: number): number {
  const n = def.colors.length;
  switch (def.kind) {
    case 'flat': return 0;
    case 'blotch': {
      const v = noise(x * 16, y * 16, z * 16);
      if (v < 0.42) return 0;
      return Math.min(n - 1, v < 0.62 ? 1 : 2);
    }
    case 'stripe': return wrap(z * 26 + x * 8 + y * 14 + (noise(x * 9, y * 9, z * 9) - 0.5) * 3, n);
    case 'check': return wrap(Math.floor(x * 45) + Math.floor(y * 45) + Math.floor(z * 45), n);
    case 'cells': return Math.min(n - 1, Math.floor(hash(tri, tri * 0.37, 1.9) * n));
    case 'bands': return wrap(z * 10 + y * 3, n);
    case 'dots': return Math.hypot(fract(z * 30) - 0.5, fract(y * 30) - 0.5) < 0.28 ? 1 : 0;
  }
}
