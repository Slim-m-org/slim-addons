export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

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

export const round2 = (v: number): number => Math.round(v * 100) / 100;
export const round1 = (v: number): number => Math.round(v * 10) / 10;

// Cuts by code point and drops half emoji, which the relay's JSON parser refuses and so drops the whole frame.
export function clip(text: string, max: number): string {
  const whole = text.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
  return Array.from(whole).slice(0, max).join('');
}

// Books the next frame before running this one, so a throw costs one frame and not the whole loop.
export function frameLoop(raf: (cb: (now: number) => void) => unknown, body: (now: number) => void): (now: number) => void {
  const tick = (now: number): void => {
    raf(tick);
    body(now);
  };
  return tick;
}
