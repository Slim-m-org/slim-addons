import type { Stats } from './content.ts';

export type Ev = number[];
export const EV_LOB = 1, EV_LAND = 2, EV_PULSE = 3, EV_ZAP = 4, EV_HAMMER = 5, EV_GROAN = 6, EV_GRILL = 7, EV_MINE = 8, EV_BOOM = 9;
export const EV_DIE = 10, EV_LEAK = 11, EV_WAVE = 12, EV_BAN = 13, EV_SPLIT = 14, EV_BUILT = 15, EV_SOLD = 16, EV_UPGRADED = 17, EV_END = 18, EV_BOSS = 19, EV_CASH = 20, EV_THROW = 21, EV_COMBO = 22, EV_FAIL = 99;

export const F_SLOW = 1, F_STUN = 2, F_SHRED = 4, F_BURN = 8, F_BOOST = 16, F_RAGE = 32, F_HEAL = 64;

export interface Enemy {
  id: number;
  type: number;
  route: number;
  s: number;
  hp: number;
  maxhp: number;
  slowF: number;
  slowT: number;
  stunT: number;
  stunCool: number;
  knockCool: number;
  shredF: number;
  shredT: number;
  burnDps: number;
  burnT: number;
  boost: number;
  rage: boolean;
  credit: number;
  x: number;
  y: number;
  v: number;
  abil: number;
  healT: number;
  // The last tower kind to hit it, when, and when it may next take a combo.
  hitK: number;
  hitT: number;
  comboT: number;
  dead: boolean;
}

export interface Tower {
  id: number;
  slot: number;
  kind: number;
  cx: number;
  cy: number;
  a: number;
  b: number;
  tgt: number;
  cd: number;
  // What the player actually paid: copies of one tower cost more each, and a sale refunds a share of it.
  paid: number;
  st: Stats;
  rateMul: number;
  dmgMul: number;
  mines: number;
  throws: number;
  x: number;
  y: number;
}

export interface Mine { id: number; x: number; y: number; tid: number; slot: number; rad: number; dmg: number; stun: number; slow: number; slowT: number }
export interface Zone { x: number; y: number; r: number; t: number; dps: number; slow: number; slowT: number; slot: number; burn: number; kind: number }
export interface Lob { x: number; y: number; t: number; tid: number; slot: number; dmg: number; rad: number; stun: number; zone: Zone | null; variant: number }
export interface Player { slot: number; money: number; bot: boolean; kills: number; dealt: number; earned: number }

export type Phase = 'build' | 'wave' | 'won' | 'lost';

export interface Cfg { level: number; diff: number; endless: boolean; crew: number; seed: number }

export const TGT_FIRST = 0, TGT_LAST = 1, TGT_STRONG = 2, TGT_CLOSE = 3;
export const TGT_NAMES = ['First', 'Last', 'Strong', 'Nearest'];

export interface Checkpoint {
  wave: number;
  phase: Phase;
  lives: number;
  buildT: number;
  spawned: number;
  money: number[];
  stats: Array<[number, number]>;
  enemies: Array<Pick<Enemy, 'id' | 'type' | 'route' | 's' | 'hp'> & { maxhp: number }>;
  // The last number is what the owner paid above the list price.
  towers: Array<[number, number, number, number, number, number, number, number, number]>;
  nextId: number;
}
