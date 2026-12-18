// What a name tag shows and when: a teammate is always named with a health bar, an enemy only while the crosshair is nearly on them.
export interface TagCandidate {
  slot: number;
  x: number;
  y: number;
  text: string;
  bot: boolean;
  team: number;
  friend: boolean;
  hp: number;
  // Pixels from the crosshair to the middle of the body, and how far counts as nearly on them.
  off: number;
  reach: number;
}

export interface Tag { x: number; y: number; text: string; bot: boolean; team: number; alpha: number; hp: number }

const RISE = 14;
const FALL = 4.5;

// An enemy's tag fades in fast and out over a third of a second, so it never lingers as a map.
export const reachPx = (bodyPx: number): number => Math.max(34, bodyPx * 0.5 + 16);

export class NameTags {
  private readonly alpha = new Map<number, number>();
  private last = 0;

  step(nowMs: number, cands: TagCandidate[]): Tag[] {
    const dt = this.last ? Math.min(0.1, (nowMs - this.last) / 1000) : 0;
    this.last = nowMs;
    const out: Tag[] = [];
    const seen = new Set<number>();
    for (const c of cands) {
      seen.add(c.slot);
      const want = c.friend || c.off <= c.reach ? 1 : 0;
      const a = this.alpha.get(c.slot) ?? 0;
      const next = a + (want - a) * Math.min(1, dt * (want > a ? RISE : FALL));
      this.alpha.set(c.slot, next);
      if (next > 0.03) out.push({ x: c.x, y: c.y, text: c.text, bot: c.bot, team: c.team, alpha: next, hp: c.friend ? c.hp : -1 });
    }
    for (const slot of this.alpha.keys()) if (!seen.has(slot)) this.alpha.delete(slot);
    return out;
  }
}
