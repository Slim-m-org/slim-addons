import * as C from './consts.ts';
import type { Input } from './sim.ts';
import type { InputMsg, Member } from './wire.ts';

interface Pad {
  x: number; y: number; dash: boolean; use: boolean; hop: boolean;
  seenD: number; seenU: number; seenH: number;
  seeded: boolean;
  // When the page last spoke, and whether its last word said the tab is hidden.
  last: number;
  hidden: boolean;
  // When the page first said it was hidden, so a heartbeat cannot reset how long it has been away.
  hiddenSince: number;
  // The newest arena set this page said it can draw: -1 until it has been heard, 0 for a page from before the field.
  gen: number;
}

const fresh = (): Pad => ({ x: 0, y: 0, dash: false, use: false, hop: false, seenD: 0, seenU: 0, seenH: 0, seeded: false, last: 0, hidden: false, hiddenSince: -1, gen: -1 });

// What each seat's page last told the host: where it steers, what it pressed, and when it was last heard.
export class Pads {
  private pads: Pad[] = Array.from({ length: C.MAX_PLAYERS }, fresh);

  reset(slot: number, clock: number): void {
    this.pads[slot] = { ...fresh(), last: clock };
  }

  setGen(slot: number, gen: number): void {
    this.pads[slot].gen = gen;
  }

  // The arena set the oldest page among these seats can draw; a page not heard from yet counts as the oldest unless `heardOnly`.
  oldestGen(slots: number[], heardOnly = false): number {
    const gens = slots.map((s) => this.pads[s].gen).filter((g) => !heardOnly || g >= 0);
    return gens.reduce((lo, g) => Math.min(lo, Math.max(0, g)), Infinity);
  }

  heardAll(slots: number[]): boolean {
    return slots.every((s) => this.pads[s].gen >= 0);
  }

  // True when this message changed what the host knows the page can draw, up or down.
  take(slot: number, msg: InputMsg, clock: number): boolean {
    const p = this.pads[slot];
    const changed = (msg.ca ?? 0) !== p.gen;
    p.gen = msg.ca ?? 0;
    p.last = clock;
    p.hidden = msg.v === 0;
    if (!p.hidden) p.hiddenSince = -1;
    else if (p.hiddenSince < 0) p.hiddenSince = clock;
    p.x = msg.x;
    p.y = msg.y;
    if (!p.seeded) {
      p.seeded = true;
      p.seenD = msg.d;
      p.seenU = msg.u;
      p.seenH = msg.h;
      return changed;
    }
    if (msg.d !== p.seenD) { p.dash = true; p.seenD = msg.d; }
    if (msg.u !== p.seenU) { p.use = true; p.seenU = msg.u; }
    if (msg.h !== p.seenH) { p.hop = true; p.seenH = msg.h; }
    return changed;
  }

  inputs(members: Member[]): Array<Input | null> {
    const out: Array<Input | null> = new Array(C.MAX_PLAYERS).fill(null);
    for (const m of members) {
      if (m.bot || m.late) continue;
      const p = this.pads[m.slot];
      out[m.slot] = { mx: p.x, my: p.y, dash: p.dash, use: p.use, hop: p.hop };
    }
    return out;
  }

  clearPresses(): void {
    for (const p of this.pads) { p.dash = false; p.use = false; p.hop = false; }
  }

  // Heard nothing for a few seconds: a closed tab stays a peer for a while, and a hidden one speaks slowly.
  away(slot: number, clock: number): boolean {
    const p = this.pads[slot];
    if (!p.seeded) return false;
    return p.hidden ? clock - p.hiddenSince > C.HIDDEN_AWAY || clock - p.last > C.HIDDEN_AWAY : clock - p.last > C.AWAY_AFTER;
  }
}

// The away person a match with no bots has to wait for, once only one human is left to play.
export function waitingFor(members: Member[], gone: (m: Member) => boolean): Member | undefined {
  if (members.some((m) => m.bot)) return undefined;
  const away = members.filter((m) => !m.late && gone(m));
  const here = members.filter((m) => !m.late && !gone(m));
  return here.length <= 1 ? away[0] : undefined;
}
