// Which line of the town's story a page shows next; every line is said once in a run.
import { KIND_BOSS } from './foes.ts';
import { SQUARE_MAP, STRIKE_NONE, TOWER, strikeState } from './layout.ts';
import { PHASE_OVER, PHASE_PREP, type SvFrame } from './pack.ts';
import { ALL_LANTERNS, BELL_DAWN, BELL_STOPPED, BELL_TOLLS } from './quest.ts';
import { WRECK } from './squaremap.ts';

export const LINES = {
  start: 'Last tram up. Nobody met it.',
  tower: 'It calls them home. Do not ring it.',
  wreck: '40 got on. 40 came home.',
  power: 'Power is back. The line needs ten waves.',
  toll: 'They stop when it tolls. Then they run.',
  boss: 'The Bellringer',
  rope: 'Hold the rope.',
  tram: 'The line is live. Get to the tram.',
  left: 'Behind you, the bell is still ringing.',
  silent: 'The bell stops. So do they.',
  lost: 'The bell rings once more. For you.',
} as const;

type Key = keyof typeof LINES;
const NEAR_TOWER = 5;
const NEAR_WRECK = 3;

export class TownStory {
  private readonly told = new Set<Key>();
  private wave = 0;

  // The lines to say now; a run that starts over may tell them all again.
  step(map: number, f: SvFrame | null, at: { x: number; z: number } | null): string[] {
    if (map !== SQUARE_MAP || !f) return [];
    if (f.wave < this.wave) this.told.clear();
    this.wave = f.wave;
    const out: string[] = [];
    const say = (key: Key, when: boolean): void => {
      if (!when || this.told.has(key)) return;
      this.told.add(key);
      out.push(LINES[key]);
    };
    if (f.phase === PHASE_OVER) {
      say('silent', f.won && f.bell !== BELL_TOLLS);
      say('left', f.won && f.bell === BELL_TOLLS);
      say('lost', !f.won);
      return out;
    }
    say('start', f.wave === 0 && f.phase === PHASE_PREP);
    say('tower', at !== null && Math.hypot(at.x - TOWER.x, at.z - TOWER.z) < NEAR_TOWER);
    say('wreck', at !== null && at.x > WRECK[0] - NEAR_WRECK && at.x < WRECK[1] + NEAR_WRECK && at.z > WRECK[2] - NEAR_WRECK && at.z < WRECK[3] + NEAR_WRECK);
    say('power', f.power >= 1 && f.wave < 10);
    say('toll', f.strike < STRIKE_NONE && strikeState(f.strike * 100) !== 'off');
    say('boss', f.foes.some((o) => o.kind === KIND_BOSS));
    say('rope', f.lanterns === ALL_LANTERNS && f.bell === BELL_TOLLS);
    say('silent', f.bell === BELL_STOPPED || f.bell === BELL_DAWN);
    say('tram', f.exit === 1);
    return out;
  }
}
