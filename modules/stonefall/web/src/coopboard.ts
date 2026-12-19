import * as C from './consts.ts';
import type { EngineEvent } from './engine.ts';
import { encodeGrid } from './grid.ts';
import type { Grid } from './grid.ts';
import type { Host } from './host.ts';
import { fitsShared, idleColumns } from './teamplay.ts';
import { PH_PLAYING, encodeCoop } from './wire.ts';

// The host's side of a co-op run: pieces that land on the shared board, rows cleared, gravel rising under the team.
export class CoopBoard {
  constructor(private readonly host: Host) {}

  // The columns of lanes whose player is out or away; rows need not fill them.
  idleCols(): Set<number> {
    const h = this.host;
    return idleColumns(h.members.filter((m) => !m.late).slice(0, C.COOP_MAX), h.team.width);
  }

  // A piece placed by somebody else: it goes in if its cells are free, and clears rows like any other.
  onLock(from: string, rd: number, kind: number, cells: Array<[number, number]>): void {
    const h = this.host;
    const grid = h.coop;
    const m = h.byId(from);
    if (!grid || !m || rd !== h.rd || h.ph !== PH_PLAYING || !m.alive) return;
    if (!fitsShared(grid, kind, cells)) {
      this.broadcast();
      return;
    }
    grid.place(cells, 0, 0, kind);
    const rows = grid.fullRows(this.idleCols());
    grid.clearRows(rows);
    h.tally.clear(rows.length, grid.isEmpty());
    this.after();
  }

  // A lane going idle can leave rows that are now full; clear them rather than wait for the next stone.
  sweep(): void {
    const h = this.host;
    const grid = h.coop;
    if (!grid || h.ph !== PH_PLAYING) return;
    const rows = grid.fullRows(this.idleCols());
    if (rows.length === 0) return;
    grid.clearRows(rows);
    h.tally.clear(rows.length, grid.isEmpty());
    for (const s of h.seats.values()) s.engine.settle();
    this.after();
  }

  // The host's own lane, or a bot's, placed a piece or cleared rows.
  events(events: EngineEvent[]): void {
    const h = this.host;
    if (!h.coop || h.ph !== PH_PLAYING) return;
    let locked = false;
    for (const e of events) {
      if (e.t === 'clear') h.tally.clear(e.n, e.perfect);
      if (e.t === 'lock') locked = true;
    }
    if (locked) this.after();
  }

  rise(grid: Grid): void {
    const h = this.host;
    if (grid.addRubble(Math.floor(h.rand() * grid.w))) {
      for (const m of h.members) if (m.alive && !m.late) h.knockOut(m);
      for (const s of h.seats.values()) s.engine.alive = false;
    }
    for (const s of h.seats.values()) s.engine.settle();
    this.after();
  }

  private after(): void {
    this.broadcast();
    this.host.touch();
  }

  private broadcast(): void {
    const h = this.host;
    if (!h.coop) return;
    h.send('all', encodeCoop({ rd: h.rd, g: encodeGrid(h.coop), score: h.team.score, lines: h.team.lines, level: h.team.level, combo: h.tally.combo }));
  }
}
