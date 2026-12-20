import type { BotCfg, BotMem } from './bot.ts';
import type { Kart } from './kart.ts';

// `ver` is the rules a person's page runs: 1 for pages from before the faster karts, which never say.
export interface Person { id: string; name: string; color: number; member: string; ver: number }

export interface Racer {
  slot: number;
  id: string;
  name: string;
  bot: boolean;
  member: string;
  color: number;
  grid: number;
  present: boolean;
  quit: boolean;
  k: Kart;
  flags: number;
  hint: number;
  lastS: number;
  prog: number;
  lap: number;
  lapMark: number;
  lastLap: number;
  best: number;
  finishMs: number;
  place: number;
  item: number;
  itemAge: number;
  heardAt: number;
  away: boolean;
  moveAt: number;
  cfg: BotCfg;
  mem: BotMem;
}

export interface Slick { id: number; x: number; z: number; owner: number; age: number }

export interface RaceEvent { e: string; a: number[] }
