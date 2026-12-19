import * as C from './consts.ts';
import type { Grid } from './grid.ts';
import { Grid as SharedGrid } from './grid.ts';
import type { Host } from './host.ts';
import { PH_COUNTDOWN, PH_PLAYING } from './wire.ts';
import type { BoardMsg, StateMsg } from './wire.ts';

// A new host takes a room over from the last state and boards the page saw; people it did not hear from are kept as away.
export function restoreRoom(h: Host, st: StateMsg, boards: Map<string, BoardMsg>, grid: Grid | null, known: Set<string>): void {
  h.ep = Math.max(h.ep, st.ep + 1);
  h.settings = { ...st.settings };
  h.ph = st.ph;
  const kept = st.members.filter((m) => m.bot || known.has(m.id) || h.active);
  h.members = kept.map((m) => (m.bot || known.has(m.id) ? m : { ...m, away: true }));
  for (const m of h.members) if (m.away && !m.bot) h.away.start(m.id);
  h.phaseT = st.pt;
  h.rd = st.rd;
  h.seed = st.seed;
  h.mode = st.mode;
  h.rw = st.rw;
  h.win = st.win;
  Object.assign(h.team, st.team);
  h.coop = h.mode === C.MODE_COOP ? grid ?? new SharedGrid(h.team.width) : null;
  for (const [id, b] of boards) h.boards.set(id, b);
  if (st.clk) [h.tally.since, h.rising, h.tally.combo] = st.clk;
  if (h.ph === PH_PLAYING || h.ph === PH_COUNTDOWN) reviveBots(h);
}

// Bots start again from their last announced board: rows, score, rows sent and clock carry over.
function reviveBots(h: Host): void {
  const seated = h.members.filter((m) => !m.late);
  seated.forEach((m, i) => {
    if (!m.bot || !m.alive) return;
    h.makeSeat(m, i, seated.length);
    const seat = h.seats.get(m.id);
    const b = h.boards.get(m.id);
    if (!seat) return;
    if (b) seat.engine.resume(b);
    seat.frozen = h.ph !== PH_PLAYING;
  });
}
