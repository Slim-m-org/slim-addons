import { GOALS, WEATHER } from '../data/season.ts';
import type { Note } from '../rules/state.ts';
import type { PubView } from '../view.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import { liveScore } from './info.ts';
import type { Line } from './log.ts';
import { btn } from './prompts.ts';

const SHOWN = 4;

export interface Recent { tail: Line[]; look: number }

// The last few lines, and whose valley the latest action is worth a look at (-1 when it is yours).
export function recentFacts(lines: Line[], me: number): Recent {
  const lastAct = [...lines].reverse().find((l) => l.kind === 'act');
  return { tail: lines.slice(-SHOWN), look: lastAct && lastAct.seat !== me && lastAct.seat >= 0 ? lastAct.seat : -1 };
}

// For layouts that have no log beside the board.
export function recentEl(lines: Line[], me: number, look: (seat: number) => void): HTMLElement | null {
  const r = recentFacts(lines, me);
  if (r.tail.length === 0) return null;
  const box = h('div', { class: 'recent', attrs: { 'aria-label': 'Just now' } });
  box.append(h('div', { class: 'rlines' }, ...r.tail.map((l) => h('div', { class: `ln k-${l.kind}`, text: l.text }))));
  if (r.look >= 0) box.append(btn('Look', () => look(r.look), false, 'ui-btn--sm'));
  return box;
}

// A recap follows each round's goal scoring, except the last, where the results screen takes over.
export const recapDue = (note: Note, v: PubView): boolean => note[0] === 'g' && v.phase !== 'over';

export interface RecapFacts { title: string; scored: string; standings: string; ranked: Array<{ name: string; pts: number }>; next: string }

// What a round's goal scoring changed: who gained, where everyone stands, what comes next.
export function recapFacts(note: Note, v: PubView): RecapFacts {
  const round = Number(note[1]);
  const goal = GOALS.find((g) => g.id === v.goals[round]);
  const scored = note.slice(2).map(Number).map((n, i) => (n > 0 ? `${v.seats[i]?.name} +${n}` : '')).filter(Boolean);
  const order = v.seats.map((s, i) => ({ name: s.name, pts: liveScore(v, i) })).sort((a, b) => b.pts - a.pts);
  const w = v.round > round ? WEATHER.find((x) => x.id === v.weather[v.round]) : null;
  const g = v.round > round ? GOALS.find((x) => x.id === v.goals[v.round]) : null;
  return {
    title: `Round ${round + 1} is over`,
    scored: `${goal?.name ?? 'Goal'}: ${scored.join(', ') || 'nobody scored'}`,
    ranked: order,
    standings: order.map((o) => `${o.name} ${o.pts}`).join(' - '),
    next: w ? `Next, ${w.name}: ${w.text}${g ? ` Goal ${g.name}: ${g.text}` : ''}` : '',
  };
}

export function recapEl(note: Note, v: PubView, close: () => void): HTMLElement {
  const f = recapFacts(note, v);
  return h('div', { class: 'recap', attrs: { role: 'status' } },
    h('b', { text: f.title }), h('p', { text: f.scored }), h('p', { class: 'stand', attrs: { 'aria-label': f.standings } }, ...f.ranked.map((o, i) => h('span', { class: i === 0 ? 'lead' : '', text: `${o.name} ${o.pts}` }))),
    f.next ? h('p', { text: f.next }) : null, btn('Got it', close, false, 'ui-btn--sm'));
}
