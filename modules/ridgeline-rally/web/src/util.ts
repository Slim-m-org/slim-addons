export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const TAU = Math.PI * 2;

export function wrapAngle(a: number): number {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

export const lerpAngle = (a: number, b: number, t: number): number => a + wrapAngle(b - a) * t;

export function smoothstep(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// Small seeded generator so scenery and bot choices are the same on every page.
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fmtTime(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(t).padStart(3, '0')}`;
}

const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

// Cuts by code point and drops lone surrogates, which the relay's JSON parser refuses.
export function cut(raw: string, max: number): string {
  return [...raw.replace(LONE_SURROGATE, '')].slice(0, max).join('');
}

export function cleanName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f<>]/g, '').trim() : '';
  return cut(s, 18).trim() || 'Driver';
}

export const ordinal = (n: number): string => {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 ? 0 : n % 10]}`;
};

// A kart this close behind the chase camera would fill the lower third of the screen.
export function nearCamera(kart: { x: number; y: number; z: number }, cam: { x: number; y: number; z: number }, portrait = false): boolean {
  return Math.hypot(kart.x - cam.x, kart.y - cam.y, kart.z - cam.z) < (portrait ? 6.8 : 4.8);
}

// "1 lap", "3 laps".
export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
