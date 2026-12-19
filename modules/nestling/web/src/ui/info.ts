import { BIRDS } from '../data/index.ts';
import { GOALS, PRIVATE, WEATHER } from '../data/season.ts';
import { goalValue, privPoints, privValue, tierText } from '../rules/score.ts';
import { points } from '../util.ts';
import type { PrivView, PubView } from '../view.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import type { Line } from './log.ts';
import { seatLike } from './types.ts';

export function liveScore(v: PubView, i: number): number {
  const s = v.seats[i];
  const birds = s.board.flat().reduce((n, [c, eggs]) => n + BIRDS[c].pts + eggs, 0);
  return birds + s.bonus + s.goalPts;
}

function fold(open: boolean, title: string, ...body: Array<Node | string>): HTMLElement {
  const d = h('details', { class: `fold${open ? ' now' : ''}` }, h('summary', { text: title }), ...body);
  d.open = open;
  return d;
}

export function seasonEl(v: PubView): HTMLElement {
  const box = h('div', { class: 'panel' }, h('h3', { text: 'Seasons' }));
  v.weather.forEach((id, r) => {
    const w = WEATHER.find((x) => x.id === id);
    box.append(fold(r === v.round, `${r + 1}. ${w?.name ?? id}`, h('p', { text: w?.text ?? '' })));
  });
  return box;
}

export function goalsEl(v: PubView, priv: PrivView | null, me: number): HTMLElement {
  const box = h('div', { class: 'panel' }, h('h3', { text: 'Round goals' }));
  v.goals.forEach((id, r) => {
    const g = GOALS.find((x) => x.id === id);
    const vals = v.seats.map((s) => goalValue(id, seatLike(s)));
    const live = r === v.round && v.phase !== 'over';
    const done = r < v.round || v.phase === 'over';
    const waiting = done ? 'Scored' : 'Coming up';
    const line = live ? vals.map((n, i) => `${v.seats[i].name} ${n}`).join(' - ') : waiting;
    box.append(fold(r === v.round, `${r + 1}. ${g?.name ?? id}`, h('p', { text: g?.text ?? '' }), h('p', { class: 'ui-dim', text: line })));
  });
  const mine = priv?.goal ? PRIVATE.find((p) => p.id === priv.goal) : null;
  if (mine && me >= 0) {
    const s = seatLike(v.seats[me]);
    box.append(fold(false, `Your private goal: ${mine.name}`, h('p', { text: `${mine.text}: ${privValue(mine.id, s)} now` }),
      h('p', { class: 'ui-dim', text: `${tierText(mine, v.rounds)}. Worth ${points(privPoints(mine.id, s, v.rounds))} now.` })));
  }
  return box;
}

// This round's weather and goal with the standings, and your private goal; the other rounds stay folded.
export function roundEl(v: PubView, priv: PrivView | null, me: number): HTMLElement {
  const w = WEATHER.find((x) => x.id === v.weather[v.round]);
  const g = GOALS.find((x) => x.id === v.goals[v.round]);
  const stand = v.seats.map((s) => `${s.name} ${goalValue(v.goals[v.round], seatLike(s))}`).join(' - ');
  const box = h('div', { class: 'panel roundbox' }, h('h3', { text: `Round ${v.round + 1} of ${v.rounds}` }),
    h('p', {}, h('b', { text: `${w?.name ?? ''}: ` }), w?.text ?? ''),
    h('p', {}, h('b', { text: `Goal ${g?.name ?? ''}: ` }), g?.text ?? '', h('span', { class: 'ui-dim', text: ` (${stand})` })));
  const mine = priv?.goal ? PRIVATE.find((p) => p.id === priv.goal) : null;
  if (mine && me >= 0) {
    const s = seatLike(v.seats[me]);
    box.append(h('p', {}, h('b', { text: `Private goal ${mine.name}: ` }), `${mine.text}, ${privValue(mine.id, s)} now (${points(privPoints(mine.id, s, v.rounds))})`));
  }
  box.append(fold(false, 'Every season and goal', seasonEl(v), goalsEl(v, priv, me)));
  return box;
}

export function logEl(lines: Line[]): HTMLElement {
  const box = h('div', { class: 'panel' }, h('h3', { text: 'What happened' }));
  const list = h('div', { class: 'log', attrs: { 'aria-live': 'polite' } });
  for (const l of lines.slice(-60)) list.append(h('div', { class: `ln k-${l.kind}`, text: l.text }));
  box.append(list);
  queueMicrotask(() => {
    list.scrollTop = list.scrollHeight;
  });
  return box;
}
