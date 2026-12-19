import { BIRDS } from '../data/index.ts';
import { GOALS, WEATHER } from '../data/season.ts';
import type { Note } from '../rules/state.ts';
import { FOOD_NAME, FOODS, HAB_NAME, HABS } from '../rules/types.ts';
import type { PubView } from '../view.ts';

export type LineKind = 'act' | 'react' | 'gain' | 'round';
export interface Line { kind: LineKind; seat: number; text: string; ver?: number }
export interface Float { seat: number; row: number; slot: number; text: string }

const num = (n: Note[number]): number => Number(n);
const foodName = (i: number): string => FOOD_NAME[FOODS[i]].toLowerCase();
const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;

function birdName(v: PubView, seat: number, row: number, slot: number): string {
  const b = v.seats[seat]?.board[row]?.[slot];
  return b ? BIRDS[b[0]].name : 'A bird';
}

// Turns one note into a log line, and a floating label for the bird it touches, if any.
export function describeNote(n: Note, v: PubView): { line: Line | null; float: Float | null } {
  const kind = String(n[0]);
  const seat = num(n[1]);
  const who = v.seats[seat]?.name ?? 'Someone';
  switch (kind) {
    case 'a': {
      const what = num(n[2]);
      if (what === 0) return { line: { kind: 'act', seat, text: `${who} foraged: ${n.slice(3).map((f) => foodName(num(f))).join(', ')}` }, float: null };
      if (what === 1) return { line: { kind: 'act', seat, text: `${who} nested` }, float: null };
      return { line: { kind: 'act', seat, text: `${who} studied and took ${plural(num(n[3]), 'card')}` }, float: null };
    }
    case 'w': {
      const c = num(n[2]);
      return { line: { kind: 'act', seat, text: `${who} welcomed ${BIRDS[c].name} to the ${HAB_NAME[HABS[num(n[3])]]}` }, float: null };
    }
    case 't': return { line: { kind: 'react', seat, text: `${birdName(v, seat, num(n[2]), num(n[3]))} reacts` }, float: null };
    case 'f': return { line: { kind: 'gain', seat, text: `${who} gains ${num(n[3])} ${foodName(num(n[2]))}` }, float: null };
    case 'e': return { line: { kind: 'gain', seat, text: `Egg on ${birdName(v, seat, num(n[2]), num(n[3]))}` }, float: { seat, row: num(n[2]), slot: num(n[3]), text: '+1 egg' } };
    case 'd': return { line: { kind: 'gain', seat, text: `${who} draws ${plural(num(n[2]), 'card')}` }, float: null };
    case 'p': return { line: { kind: 'gain', seat, text: `${who} scores ${plural(num(n[2]), 'point')}` }, float: null };
    case 'x': return { line: { kind: 'gain', seat, text: `${who} discards a card` }, float: null };
    case 'r': {
      const w = WEATHER.find((x) => x.id === v.weather[num(n[1])]);
      return { line: { kind: 'round', seat: -1, text: `Round ${num(n[1]) + 1} begins: ${w?.name ?? ''}` }, float: null };
    }
    case 'g': {
      const goal = GOALS.find((x) => x.id === v.goals[num(n[1])]);
      const gains = n.slice(2).map((x, i) => (num(x) > 0 ? `${v.seats[i]?.name} +${num(x)}` : '')).filter(Boolean);
      return { line: { kind: 'round', seat: -1, text: `${goal?.name ?? 'Goal'}: ${gains.join(', ') || 'nobody scored'}` }, float: null };
    }
    default: return { line: null, float: null };
  }
}

// How long a step is shown when the table plays it out, in milliseconds.
export const stepMs = (n: Note): number => ({ t: 520, a: 420, w: 560, e: 360, f: 300, d: 300, p: 360, r: 700, g: 900, x: 300 })[String(n[0])] ?? 250;
