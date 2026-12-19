import { ACTIONS, ACTION_LABELS } from './input.ts';
import type { Keymap } from './input.ts';
import type { Action } from './play.ts';

export interface Rebound { keys: Keymap; note: string }

const KEY_OK = /^[A-Za-z0-9]{1,16}$/;

// Puts `code` on one slot of one action. A key another action holds is swapped for the one this slot had; no action ever ends with none.
export function rebindKey(keys: Keymap, action: Action, slot: number, code: string): Rebound {
  if (code === 'Escape' || !KEY_OK.test(code)) return { keys, note: 'That key cannot be used.' };
  const old = keys[action][slot];
  if (old === code) return { keys, note: '' };
  const next = {} as Keymap;
  for (const a of ACTIONS) next[a] = [...keys[a]];
  const notes: string[] = [];
  for (const a of ACTIONS) {
    if (a === action || !next[a].includes(code)) continue;
    const others = next[a].filter((c) => c !== code);
    if (old !== undefined && !others.includes(old)) others.push(old);
    if (others.length === 0) return { keys, note: `${ACTION_LABELS[a]} needs that key. Give it another key first.` };
    next[a] = others;
    notes.push(ACTION_LABELS[a]);
  }
  const mine = next[action].filter((c, i) => i === slot || c !== code);
  mine[Math.min(slot, mine.length)] = code;
  next[action] = [...new Set(mine)];
  const note = notes.length > 0 ? `${notes.join(' and ')} ${old !== undefined ? 'now uses the key you replaced' : 'lost that key'}.` : '';
  return { keys: next, note };
}
