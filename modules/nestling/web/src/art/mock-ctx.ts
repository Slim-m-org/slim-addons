// SPDX-License-Identifier: MIT
/** A recording stand-in for a 2d context, so drawing code can be tested without a browser. */
export function mockCtx(): { ctx: CanvasRenderingContext2D; calls: string[] } {
  const calls: string[] = [];
  const store: Record<string, unknown> = {};
  const gradient = { addColorStop: (): void => undefined };
  const ctx = new Proxy(store, {
    get(target, key: string) {
      if (key in target) return target[key];
      if (key === 'createLinearGradient') return () => gradient;
      return (...args: unknown[]): void => { calls.push(`${key}:${args.map((a) => (typeof a === 'number' ? a.toFixed(3) : '_')).join(',')}`); };
    },
    set(target, key: string, value) { target[key] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

class FakePath {
  moveTo(): void {}
  lineTo(): void {}
  closePath(): void {}
  ellipse(): void {}
  quadraticCurveTo(): void {}
  bezierCurveTo(): void {}
}

export function installPath2D(): void {
  (globalThis as unknown as { Path2D: unknown }).Path2D = FakePath;
}
