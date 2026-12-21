import { WEAPONS } from '../combat.ts';
import { GRENADE_KILL } from '../grenades.ts';
import { SPECS } from '../weapons/specs.ts';

// The numbers of the 5v5 charge mode. Nothing here touches a host, so the rules can be tested on their own.
export const TEAM_SIZE = 5;
export const FREEZE_MS = 15000;
// Buying stays open this long after the round goes live, near your own spawn.
export const BUY_AFTER_MS = 15000;
export const BUY_RADIUS = 16;
export const ROUND_MS = 115000;
export const PLANT_MS = 3000;
export const CHARGE_MS = 40000;
export const DEFUSE_MS = 10000;
export const KIT_DEFUSE_MS = 5000;
export const ROUND_END_MS = 5000;
// How close a defender has to be to work on the charge, and how close an attacker walks to pick a dropped one up.
export const DEFUSE_REACH = 1.6;
export const PICKUP_REACH = 1.3;
// Everyone this close to the charge when it goes off is hurt, the most at its centre.
export const BLAST_REACH = 20;
export const BLAST_DAMAGE = 450;

export const HALF_ROUNDS = 12;
export const WIN_ROUNDS = 13;
export const OT_HALF = 3;
export const START_MONEY = 800;
export const OT_MONEY = 10000;
export const MAX_MONEY = 16000;

export const WIN_PAY = 3250;
export const OBJECTIVE_PAY = 3500;
export const LOSS_PAY = 1400;
export const LOSS_STEP = 500;
export const LOSS_STEPS = 4;
// Both teams begin each half and overtime one loss in, so the loser of the pistol round is paid the second level.
export const START_STREAK = 1;
export const PLANT_PAY = 300;
export const DEFUSE_PAY = 300;
// Every attacker gets this on top of the loss pay when the charge was down but the round was lost.
export const PLANTED_LOSS_PAY = 800;

// Why a round ended: everybody on one side down, the charge went off, it was defused, or the clock ran out with no charge down.
export const END_WIPE = 0;
export const END_BLAST = 1;
export const END_DEFUSE = 2;
export const END_TIME = 3;

export const ATTACK = 0;
export const DEFEND = 1;

// A team keeps its colour all match; the side it plays changes at each half. Rounds count from 1.
export function halfOf(round: number): number {
  if (round <= HALF_ROUNDS) return 0;
  if (round <= HALF_ROUNDS * 2) return 1;
  return 2 + Math.floor((round - HALF_ROUNDS * 2 - 1) / OT_HALF);
}

export const attackersIn = (round: number): number => halfOf(round) % 2;

export const sideOf = (team: number, round: number): number => (team === attackersIn(round) ? ATTACK : DEFEND);

// Money and weapons start over whenever the sides change.
export const sidesChange = (round: number): boolean => round === 1 || halfOf(round) !== halfOf(round - 1);

export const startMoney = (round: number): number => (round > HALF_ROUNDS * 2 ? OT_MONEY : START_MONEY);

export const isOvertime = (round: number): boolean => round > HALF_ROUNDS * 2;

// The team that has won the match on these round scores, or -1 while it goes on. Overtime is first to four of six, again and again.
export function matchWinner(score: readonly number[]): number {
  const [a, b] = score;
  const played = a + b;
  let need = WIN_ROUNDS;
  if (played > HALF_ROUNDS * 2) {
    const block = Math.floor((played - HALF_ROUNDS * 2 - 1) / (OT_HALF * 2));
    need = HALF_ROUNDS + OT_HALF * block + OT_HALF + 1;
  }
  if (a >= need && a > b) return 0;
  if (b >= need && b > a) return 1;
  return -1;
}

export interface RoundView {
  attackersAlive: number;
  defendersAlive: number;
  planted: boolean;
  blown: boolean;
  defused: boolean;
  timeUp: boolean;
}

// Which side won the round and why, or null while it goes on. A planted charge keeps the round going after the last attacker falls.
export function roundOutcome(v: RoundView): { side: number; why: number } | null {
  if (v.blown) return { side: ATTACK, why: END_BLAST };
  if (v.defused) return { side: DEFEND, why: END_DEFUSE };
  if (v.defendersAlive === 0) return { side: ATTACK, why: END_WIPE };
  if (v.attackersAlive === 0 && !v.planted) return { side: DEFEND, why: END_WIPE };
  if (v.timeUp && !v.planted) return { side: DEFEND, why: END_TIME };
  return null;
}

// What a kill pays, by the class of the weapon that made it: close and awkward weapons pay more.
export const KILL_PAY: Readonly<Record<string, number>> = { knife: 1500, shotgun: 900, smg: 600, sniper: 100 };
export const KILL_PAY_DEFAULT = 300;
export function killPay(weapon: number): number {
  if (weapon === GRENADE_KILL) return KILL_PAY_DEFAULT;
  const spec = SPECS[weapon];
  const cls = spec?.cls;
  if (spec?.killPay !== undefined) return spec.killPay;
  if (WEAPONS[weapon]?.melee || cls === 'knife') return KILL_PAY.knife;
  return (cls ? KILL_PAY[cls] : undefined) ?? KILL_PAY_DEFAULT;
}

// The pay for losing a round, growing with each loss in a row before it.
export const lossPay = (streak: number): number => LOSS_PAY + LOSS_STEP * Math.min(LOSS_STEPS, Math.max(0, streak));

export const winPay = (why: number): number => (why === END_BLAST || why === END_DEFUSE ? OBJECTIVE_PAY : WIN_PAY);

export const money = (n: number): string => `$${n.toLocaleString('en-US')}`;

export const addMoney = (money: number, pay: number): number => Math.max(0, Math.min(MAX_MONEY, money + pay));

// The gap between beeps of a planted charge: it shortens smoothly as the fuse runs down.
export const beepGap = (leftMs: number): number => Math.round(150 + 750 * Math.max(0, Math.min(1, leftMs / CHARGE_MS)) ** 1.5);

export const defuseMs = (kit: boolean): number => (kit ? KIT_DEFUSE_MS : DEFUSE_MS);

// How much of a blast reaches someone this far from the charge.
export const blastAt = (metres: number): number => (metres >= BLAST_REACH ? 0 : Math.round(BLAST_DAMAGE * (1 - metres / BLAST_REACH) ** 2));
