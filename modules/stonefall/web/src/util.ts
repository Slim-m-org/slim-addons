export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

// A small seeded generator, so every page given the same seed deals the same pieces.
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

export function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// The first `max` characters by code point, with any lone surrogate dropped, so a cut never splits an emoji and the relay's parser accepts the frame.
export function clip(s: string, max: number): string {
  const whole = Array.from(s).filter((ch) => ch.length === 2 || !/[\ud800-\udfff]/.test(ch));
  return whole.slice(0, max).join('');
}

export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
