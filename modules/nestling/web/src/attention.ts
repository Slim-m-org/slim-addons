import { LOST_SHOW_MS } from './consts.ts';
import type { PrivView, PubView } from './view.ts';

// Whether the table is waiting on this person: their move, or their private goal during setup.
export function needsMe(v: PubView | null, priv: PrivView | null, seat: number): boolean {
  if (!v || seat < 0 || v.phase === 'over') return false;
  if (v.phase === 'setup') return !!priv && priv.opts.length > 0;
  return v.pend?.seat === seat;
}

export type Ping = { kind: 'turn' } | { kind: 'nudge'; by: string };

// Turns the table's state into pings: one when a turn starts and one per nudge, never one per redraw.
export class Attention {
  turn = 0;
  private wasMine = false;
  private scope = '';
  private lastNudge = -1e9;

  // The scope is the phase: moving from picking a goal to the first turn is a new turn even if no tick saw the gap.
  step(mine: boolean, nudgedAt: number, nudgedBy: string, scope = ''): Ping | null {
    const fresh = nudgedAt !== this.lastNudge;
    this.lastNudge = nudgedAt;
    const began = mine && (!this.wasMine || scope !== this.scope);
    this.scope = scope;
    this.wasMine = mine;
    if (began) this.turn++;
    if (mine && fresh && nudgedBy) return { kind: 'nudge', by: nudgedBy };
    return began ? { kind: 'turn' } : null;
  }
}

export interface Glance { hidden: boolean; focused: boolean; width: number; height: number }

// A window that is hidden, behind another, or tiny is easy to forget about.
export const easyToMiss = (g: Glance): boolean => g.hidden || !g.focused || g.width < 360 || g.height < 440;

export interface Alert { key: string; text: string }

// The words for the banner and the tab title; a nudge always counts, a turn only where it could be missed.
export function alertFor(mine: boolean, nudge: { by: string; at: number; now: number }, miss: boolean, turnKey: string): Alert | null {
  if (mine && nudge.by && nudge.now - nudge.at < LOST_SHOW_MS) return { key: `n${nudge.at}`, text: `${nudge.by} is waiting for you` };
  return mine && miss ? { key: `t${turnKey}`, text: 'Your turn' } : null;
}

export const titleFor = (base: string, a: Alert | null, away: boolean): string => (a && away ? `${a.text} - ${base}` : base);
