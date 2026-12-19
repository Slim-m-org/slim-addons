export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

// Books the next frame before running this one, so a throw costs one frame and not the whole loop.
export function frameLoop(raf: (cb: (now: number) => void) => unknown, body: (now: number) => void): (now: number) => void {
  const tick = (now: number): void => {
    raf(tick);
    body(now);
  };
  return tick;
}
