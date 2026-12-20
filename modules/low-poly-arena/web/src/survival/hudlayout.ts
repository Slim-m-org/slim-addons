export interface Box { x0: number; y0: number; x1: number; y1: number }

const TAG_W = 120;
const TAG_H = 40;

const meets = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

// The box a world label covers when pinned at a point: centred across, standing on it.
export const tagBox = (x: number, y: number): Box => ({ x0: x - TAG_W / 2, x1: x + TAG_W / 2, y0: y - TAG_H, y1: y });

// The boxes that stay clear of world labels: the crosshair and the prompt under it.
export function clearZones(width: number, height: number): Box[] {
  const cx = width / 2;
  return [
    { x0: cx - 24, x1: cx + 24, y0: height / 2 - 24, y1: height / 2 + 24 },
    { x0: cx - 150, x1: cx + 150, y0: height * 0.54, y1: height * 0.62 + 56 },
  ];
}

// Which labels to draw, in order of importance: one that would cover another label or a clear zone is left out.
export function declutter(points: Array<{ x: number; y: number } | null>, zones: Box[]): boolean[] {
  const placed: Box[] = [...zones];
  return points.map((p) => {
    if (!p) return false;
    const box = tagBox(p.x, p.y);
    if (placed.some((q) => meets(box, q))) return false;
    placed.push(box);
    return true;
  });
}

// The angle in radians between where the camera looks and a spot on the floor, from -PI to PI; positive is to the left.
export function turnTo(yaw: number, from: { x: number; z: number }, to: { x: number; z: number }): number {
  const d = Math.atan2(-(to.x - from.x), -(to.z - from.z)) - yaw;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

// A prompt shows while its target is in front of the player, or so close that it cannot be missed.
export function facing(yaw: number, from: { x: number; z: number }, to: { x: number; z: number } | null): boolean {
  if (!to) return true;
  return Math.hypot(to.x - from.x, to.z - from.z) < 1.4 || Math.abs(turnTo(yaw, from, to)) < 1.15;
}

// What one player did since the wave began, as a short line; nothing when the start of the wave was not seen.
export function recapLine(base: { kills: number; repairs: number; revives: number } | undefined, now: { kills: number; repairs: number; revives: number }): string {
  if (!base) return '';
  return `${now.kills - base.kills} kills, ${now.repairs - base.repairs} repairs, ${now.revives - base.revives} revives`;
}

// The one standing message about being down or out.
export const downLine = (st: number, rem: number): string => (st === 1 ? `Down - ${rem} s` : 'Out');
