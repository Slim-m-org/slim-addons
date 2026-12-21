// Stopping the bell, the other way to end a night on the Square: light the town, put out three red lanterns, hold the rope through a toll, and face the Bellringer without it.
import { KIND_SKITTER, ST_CLIMB, ST_DROP, ST_DYING, ST_SCALE } from './foes.ts';
import type { Foe } from './foeai.ts';
import type { SurvivalGame } from './game.ts';
import { riseFoe } from './groundspawn.ts';
import { NO_STRIKE, OPENINGS, STRIKE_ON_MS, STRIKE_WARN_MS, TOWER, areaAt, strikeState } from './layout.ts';
import { QUEST_ROPE, type Station } from './layoutdef.ts';
import { WIN_WAVE } from './waves.ts';

export const BELL_TOLLS = 0;
export const BELL_STOPPED = 1;
export const BELL_DAWN = 2;
export const ALL_LANTERNS = 7;
export const ROPE_SECS = 5;
// What comes for whoever puts a lantern out.
const LANTERN_FOES = 4;
// How much of the Bellringer is left once his bell is silent.
export const SILENT_BOSS = 0.7;
export const TOLL_PACE = 1.35;
const DAWN_SECS = 7;

export class Quest {
  // A bit for each red lantern that has been put out.
  lanterns = 0;
  bell = BELL_TOLLS;
  rope = 0;
  private held = false;
  private dawnIn = 0;

  reset(): void {
    this.lanterns = 0;
    this.bell = BELL_TOLLS;
    this.rope = 0;
    this.held = false;
    this.dawnIn = 0;
  }

  restore(lanterns: number, bell: number): void {
    this.reset();
    this.lanterns = lanterns;
    this.bell = bell;
    if (bell === BELL_DAWN) this.dawnIn = DAWN_SECS;
  }

  use(game: SurvivalGame, s: Station): void {
    const bit = 1 << (s.item - 1);
    if (s.item === QUEST_ROPE || game.grid < 1 || (this.lanterns & bit) !== 0) return;
    this.lanterns |= bit;
    const near = OPENINGS.filter((o) => o.area === areaAt(s.x, s.z));
    for (let i = 0; i < LANTERN_FOES; i++) riseFoe(game, KIND_SKITTER, [[near[i % near.length].id]]);
  }

  // Whether the rope can be pulled now: all the lanterns are out and the bell is in the middle of a toll.
  ropeLive(game: SurvivalGame): boolean {
    const until = game.strikeAt - game.host.t;
    return this.bell === BELL_TOLLS && this.lanterns === ALL_LANTERNS && until <= STRIKE_WARN_MS && until > -STRIKE_ON_MS;
  }

  hold(game: SurvivalGame, dt: number): void {
    if (this.held || !this.ropeLive(game)) return;
    this.held = true;
    this.rope += dt;
    if (this.rope < ROPE_SECS) return;
    this.bell = BELL_STOPPED;
    this.rope = 0;
    game.strikeAt = NO_STRIKE;
  }

  // With the bell silent, the end of the tenth wave's boss is the end of the night: the rest stand down and the tram goes.
  bossFell(game: SurvivalGame): void {
    if (this.bell !== BELL_STOPPED || game.wave < WIN_WAVE) return;
    this.bell = BELL_DAWN;
    this.dawnIn = DAWN_SECS;
    game.queue = [];
    for (const f of game.foes) if (f.state !== ST_DYING) Object.assign(f, { state: ST_DYING, t: 0 });
  }

  // Returns true while dawn is breaking, when no wave runs any more.
  step(game: SurvivalGame, dt: number): boolean {
    if (!this.held) this.rope = this.ropeLive(game) ? Math.max(0, this.rope - dt * 0.5) : 0;
    this.held = false;
    if (this.bell !== BELL_DAWN) return false;
    this.dawnIn -= dt;
    if (this.dawnIn <= 0 && !game.over) {
      game.won = true;
      game.finish();
    }
    return true;
  }
}

// While the bell tolls, every foe on its feet stops and turns to the tower.
export function listens(game: SurvivalGame, f: Foe): boolean {
  return strikeState(game.strikeAt - game.host.t) === 'warn' && ![ST_CLIMB, ST_SCALE, ST_DROP, ST_DYING].includes(f.state);
}

const LISTEN_TURN = 5;
export function listen(f: Foe, dt: number): void {
  const want = Math.atan2(-(TOWER.x - f.body.x), -(TOWER.z - f.body.z));
  const d = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw));
  f.yaw += Math.max(-LISTEN_TURN * dt, Math.min(LISTEN_TURN * dt, d));
}

export const tollPace = (game: SurvivalGame): number => (strikeState(game.strikeAt - game.host.t) === 'on' ? TOLL_PACE : 1);
