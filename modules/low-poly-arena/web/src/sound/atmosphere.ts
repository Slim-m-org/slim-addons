import type { Spot } from '../audio.ts';
import { KIND_BOSS, KIND_BRUTE, ST_DYING } from '../survival/foes.ts';
import type { FoeView } from '../survival/mirror.ts';

export interface Bedroom {
  bedLevel(name: string, level: number, secs?: number): void;
  play(name: string, o: { at?: Spot; gain?: number; rate?: number; near?: number; echo?: number; bus?: 'ambience' }): unknown;
  readonly position: Spot;
}

// Levels of each loop at full effect, against clips levelled to about -30 dB.
export const BED_LEVELS = { wind: 1.5, drone: 1.1, dread: 1.8, horde: 1.6, hum: 1.2 };
export const CROWD = 14;
// At most one thunder in this many seconds.
const THUNDER_GAP = 70;

const WEIGHT: Record<number, number> = { [KIND_BRUTE]: 2, [KIND_BOSS]: 5 };

// The slow part of the mix: wind that is always there, a drone and a crowd that rise as a wave peaks, and rare far-off sounds in the quiet.
export class Atmosphere {
  private tension = 0;
  private wait = 12;
  private sinceThunder = 40;

  constructor(private readonly room: Bedroom, private readonly rnd: () => number = Math.random) {}

  get level(): number {
    return this.tension;
  }

  // How tense the moment is, 0 to 1: foes that are close count most, and the big ones count extra.
  static tensionOf(foes: FoeView[], ear: Spot): number {
    let sum = 0;
    for (const f of foes) {
      if (f.state === ST_DYING) continue;
      const d = Math.hypot(f.x - ear[0], f.z - ear[2]);
      sum += (WEIGHT[f.kind] ?? 1) * Math.exp(-d / 22);
    }
    return Math.min(1, sum / 7);
  }

  update(wave: number, foes: FoeView[], dt: number): void {
    const alive = foes.filter((f) => f.state !== ST_DYING).length;
    const target = Atmosphere.tensionOf(foes, this.room.position);
    // It builds in a few seconds and falls away over many: the silence after a wave is felt.
    this.tension += (target - this.tension) * Math.min(1, dt / (target > this.tension ? 3 : 8));
    const calm = wave <= 1 ? 0.35 : 1;
    const quiet = alive === 0;
    this.room.bedLevel('wind', BED_LEVELS.wind * (quiet ? 1.15 : 1) * (wave <= 1 ? 0.7 : 1), 2);
    this.room.bedLevel('bed-drone', BED_LEVELS.drone * (0.25 + this.tension) * calm, 3);
    this.room.bedLevel('bed-dread', BED_LEVELS.dread * Math.max(0, this.tension - 0.25) * calm, 3);
    this.room.bedLevel('bed-horde', BED_LEVELS.horde * Math.min(1, alive / CROWD) * (0.5 + this.tension / 2) * calm, 2.5);
    this.sinceThunder += dt;
    this.wait -= dt;
    if (this.wait > 0 || wave <= 1) return;
    this.wait = quiet ? 7 + this.rnd() * 12 : 14 + this.rnd() * 22;
    this.far();
  }

  // Something far away that has no business being heard: timber, a crow, a dog, rarely thunder.
  private far(): void {
    const r = this.rnd();
    const ear = this.room.position;
    const a = this.rnd() * 6.28;
    const d = 16 + this.rnd() * 22;
    const at: Spot = [ear[0] + Math.cos(a) * d, ear[1] + 2 + this.rnd() * 6, ear[2] + Math.sin(a) * d];
    if (r < 0.08 && this.sinceThunder > THUNDER_GAP) {
      this.sinceThunder = 0;
      this.room.play('thunder', { gain: 0.9, echo: 0, bus: 'ambience' });
    } else if (r < 0.4) this.room.play('crow', { at, gain: 0.7, near: 10, rate: 0.9 + this.rnd() * 0.2, echo: 0, bus: 'ambience' });
    else if (r < 0.5) this.room.play('howl', { at, gain: 0.8, near: 12, rate: 0.9 + this.rnd() * 0.2, echo: 0, bus: 'ambience' });
    else if (r < 0.6) this.room.play('drip', { at: [ear[0] + 3, 2, ear[2] + 2], gain: 0.5, near: 3, echo: 0, bus: 'ambience' });
    else this.room.play('creak', { at, gain: 0.7, near: 8, rate: 0.7 + this.rnd() * 0.5, echo: 0, bus: 'ambience' });
  }
}
