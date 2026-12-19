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

// The start-the-wave prompt is shown unless it would sit on the reward cards.
export const promptVisible = (has: boolean, cardsUp: boolean): boolean => has && !cardsUp;

// What one player did since the wave began, as a short line; nothing when the start of the wave was not seen.
export function recapLine(base: { kills: number; repairs: number; revives: number } | undefined, now: { kills: number; repairs: number; revives: number }): string {
  if (!base) return '';
  return `${now.kills - base.kills} kills, ${now.repairs - base.repairs} repairs, ${now.revives - base.revives} revives`;
}

// The one standing message about being down, so the banner that flashes when you fall has nothing left to add.
export const downText = (st: number, rem: number): string => (st === 1 ? `You are down<small>Crawl, shoot the pistol, wait for a hand - ${rem} s left</small>` : 'You are out<small>You are back when the next wave starts</small>');
