import { PHASE_RACING, PHASE_RESULTS } from './consts.ts';
import type { Driver } from './driver.ts';
import type { Standing } from './sessiontypes.ts';
import { FLAG_DONE, FLAG_GHOST, type KartRec, type MetaMsg } from './wire.ts';

export interface StandingsInput {
  meta: MetaMsg;
  recs: ReadonlyMap<number, KartRec>;
  mySlot: number;
  phase: number;
  driver: Driver;
}

// Everyone's place right now, from the host's progress with this page's own kart in place of its report.
export function computeStandings(i: StandingsInput): Standing[] {
  const m = i.meta;
  const racing = i.phase === PHASE_RACING;
  const rows: Standing[] = m.racers.map((r) => {
    const rec = i.recs.get(r.slot);
    const me = r.slot === i.mySlot;
    const done = r.finishMs >= 0 || ((rec?.flags ?? 0) & FLAG_DONE) !== 0;
    const prog = me && racing && !done ? i.driver.prog : rec?.prog ?? -1000;
    return { slot: r.slot, id: r.id, name: r.name, color: r.color, bot: r.bot, place: 0, lap: me && racing ? Math.min(m.laps, i.driver.lap) : r.lap, finishMs: r.finishMs, best: r.best, me, prog, present: r.bot || (r.present && !(racing && !me && !done && ((rec?.flags ?? 0) & FLAG_GHOST) !== 0)) };
  });
  rows.sort((a, b) => {
    const af = a.finishMs >= 0;
    const bf = b.finishMs >= 0;
    if (af || bf) return af && bf ? a.finishMs - b.finishMs : af ? -1 : 1;
    return b.prog - a.prog;
  });
  rows.forEach((r, n) => (r.place = i.phase === PHASE_RESULTS ? (m.racers.find((x) => x.slot === r.slot)?.place || n + 1) : n + 1));
  return rows;
}
