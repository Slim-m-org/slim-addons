import { BIRDS } from '../data/index.ts';
import { GOALS, PRIVATE } from '../data/season.ts';
import { endPoints, placing, privPoints, privValue, ranks, sameRank } from '../rules/score.ts';
import { points } from '../util.ts';
import { plural } from '../../../../../web-shared/src/util.ts';
import type { Session } from '../session.ts';
import { HABS } from '../rules/types.ts';
import type { PubView } from '../view.ts';
import { sceneCanvas } from './art.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import { leaveButton } from '../../../../../web-shared/src/leavebutton.ts';
import { seatLike } from './types.ts';

const ROWS: Array<{ key: 'birds' | 'eggs' | 'goals' | 'priv' | 'end' | 'bonus'; name: string; why: string }> = [
  { key: 'birds', name: 'Birds', why: 'The points printed on your birds' },
  { key: 'eggs', name: 'Eggs', why: '1 point for each egg on your birds' },
  { key: 'goals', name: 'Round goals', why: '5, 3 and 1 points for the most of the round\'s goal' },
  { key: 'priv', name: 'Private goal', why: 'The goal you chose at the start' },
  { key: 'end', name: 'Bird bonuses', why: 'Bonuses printed on birds that count at the end' },
  { key: 'bonus', name: 'Bird talents', why: 'Points scored by bird abilities while the game ran' },
];

interface Star { seat: number; idx: number; value: number }

// The bird that earned its owner the most: printed points, its eggs and its end bonus.
function favourite(v: PubView): Star | null {
  let best: Star | null = null;
  v.seats.forEach((s, seat) => {
    const like = seatLike(s);
    s.board.forEach((row) => row.forEach(([idx, eggs]) => {
      const d = BIRDS[idx];
      const value = d.pts + eggs + (d.end ? endPoints(d.end, like, d) : 0);
      if (!best || value > best.value) best = { seat, idx, value };
    }));
  });
  return best;
}

function podium(v: PubView, order: number[]): HTMLElement {
  const scores = v.scores ?? [];
  const top = Math.max(1, ...scores.map((x) => x.total));
  const rk = ranks(scores, order);
  const place = (i: number): HTMLElement => {
    const rank = rk[order.indexOf(i)] - 1;
    return h('div', { class: `place rank${rank + 1}` },
      h('b', { class: 'pname', text: v.seats[i].name }),
      h('span', { class: 'ptotal', text: `${scores[i].total}` }),
      h('div', { class: 'bar', style: { height: `${Math.round(40 + 60 * (scores[i].total / top))}px` } }, h('span', { text: String(rank + 1) })));
  };
  const arranged = order.length >= 3 ? [order[1], order[0], order[2], ...order.slice(3)] : order;
  return h('div', { class: 'podium' }, ...arranged.map(place));
}

function valley(v: PubView, i: number): HTMLElement {
  const s = v.seats[i];
  const box = h('div', { class: 'valley' }, h('b', { text: `${s.name}'s valley` }));
  HABS.forEach((hab, row) => {
    const line = h('div', { class: `vrow ${hab}` });
    for (const [idx, eggs] of s.board[row]) {
      line.append(h('span', { class: 'vbird', title: `${BIRDS[idx].name}: ${points(BIRDS[idx].pts)}, ${plural(eggs, 'egg')}` }, sceneCanvas(idx, hab, 64, 40), h('small', { text: BIRDS[idx].name })));
    }
    box.append(line);
  });
  return box;
}

function details(v: PubView, i: number): HTMLElement {
  const s = v.seats[i];
  const like = seatLike(s);
  const lines: string[] = [];
  v.goalPts.forEach((r, k) => {
    const name = GOALS.find((g) => g.id === v.goals[k])?.name ?? '';
    if (r[i] > 0) lines.push(`Round ${k + 1} goal, ${name}: ${points(r[i])}`);
  });
  const goal = PRIVATE.find((p) => p.id === s.goal);
  if (goal) lines.push(`Private goal ${goal.name}: ${goal.text} ${privValue(goal.id, like)}, worth ${points(privPoints(goal.id, like, v.rounds))}`);
  for (const row of s.board) {
    for (const [idx] of row) {
      const d = BIRDS[idx];
      const n = d.end ? endPoints(d.end, like, d) : 0;
      if (n > 0) lines.push(`${d.name} bonus: ${points(n)}`);
    }
  }
  const box = h('details', { class: 'fold' }, h('summary', { text: `Where ${s.name}'s points came from` }));
  for (const l of lines.length ? lines : ['No goal or bonus points']) box.append(h('p', { text: l }));
  return box;
}

export const LABEL: Record<string, string> = { birds: 'printed points on birds', eggs: 'eggs', goals: 'round goals', priv: 'the private goal', end: 'bird end bonuses', bonus: 'bird talents' };

// One plain line on what put the winner ahead: the category where they beat the runner-up by most.
function whyWon(v: PubView, order: number[]): string {
  const sc = v.scores;
  if (!sc || order.length < 2) return '';
  let best = '';
  let gap = 0;
  for (const r of ROWS) {
    const d = sc[order[0]][r.key] - sc[order[1]][r.key];
    if (d > gap) {
      gap = d;
      best = r.key;
    }
  }
  return gap > 0 ? `${gap} more from ${LABEL[best]} than ${v.seats[order[1]].name}` : '';
}

function hero(v: PubView, head: string, sub: string): HTMLElement {
  const star = favourite(v);
  const art = star ? sceneCanvas(star.idx, BIRDS[star.idx].habs[0], 160, 100) : null;
  if (art) art.className = 'heroart';
  return h('div', { class: 'winner' }, art, h('div', {}, h('h2', { class: 'ui-heading', text: head }), h('p', { class: 'ui-muted', text: sub })));
}

function scoreTable(v: PubView, order: number[]): HTMLElement {
  const scores = v.scores ?? [];
  const cell = (n: number, note = ''): HTMLElement => h('td', { class: 'num' }, String(n), note ? h('small', { text: note }) : null);
  const rows: HTMLElement[] = [];
  for (const r of ROWS) {
    rows.push(h('tr', {}, h('td', {}, h('b', { text: r.name }), h('small', { text: r.why })), ...order.map((i) => cell(scores[i][r.key], r.key === 'priv' ? (PRIVATE.find((p) => p.id === v.seats[i].goal)?.name ?? '') : ''))));
    if (r.key !== 'goals') continue;
    v.goalPts.forEach((pts, k) => {
      const name = GOALS.find((g) => g.id === v.goals[k])?.name ?? '';
      rows.push(h('tr', { class: 'sub' }, h('td', { text: `Round ${k + 1}: ${name}` }), ...order.map((i) => h('td', { class: 'num', text: String(pts[i]) }))));
    });
  }
  return h('table', { class: 'ui-table score' }, h('tr', {}, h('th', { text: '' }), ...order.map((i) => h('th', { text: v.seats[i].name }))), ...rows,
    h('tr', { class: 'sum' }, h('td', { text: 'Total' }), ...order.map((i) => h('td', { class: 'num', text: String(scores[i].total) }))));
}

export class ResultsScreen {
  readonly el = h('section', { class: 'screen results' });
  private readonly panel = h('div', { class: 'res' });

  constructor(private readonly again: () => void) {
    this.el.append(this.panel);
  }

  update(s: Session): void {
    const v = s.view;
    if (!v?.scores) return;
    const scores = v.scores;
    const order = placing(scores);
    const top = scores[order[0]].total;
    const winners = order.filter((i) => sameRank(scores[i], scores[order[0]])).map((i) => v.seats[i].name);
    const decided = order.length > 1 && scores[order[1]].total === top && winners.length === 1;
    const margin = order.length > 1 ? top - scores[order[1]].total : 0;
    const head = winners.length > 1 ? `A tie between ${winners.join(' and ')}` : `${winners[0]} wins the season`;
    const tiebreak = decided ? ` (level on points, ahead on ${scores[order[0]].eggs > scores[order[1]].eggs ? 'eggs' : 'food left'})` : '';
    const sub = winners.length > 1 ? `${points(top)} each` : `${points(top)}, ${margin} ahead of ${v.seats[order[1]].name}${tiebreak}`;
    const why = winners.length > 1 ? '' : whyWon(v, order);
    const best = Math.max(0, ...v.chains);
    const chainer = v.chains.map((n, i) => (n === best && n > 1 ? v.seats[i].name : '')).filter(Boolean);
    const star = favourite(v);
    const facts = h('div', { class: 'facts2' },
      h('div', { class: 'fact' }, h('small', { text: 'Best chain' }), h('b', { text: best > 1 ? `${best} birds in one action` : 'No long chains' }), h('span', { text: chainer.join(', ') })),
      star ? h('div', { class: 'fact' }, h('small', { text: 'Favourite bird' }), h('b', { text: BIRDS[star.idx].name }), h('span', { text: `${v.seats[star.seat].name}, ${points(star.value)}` })) : null,
      h('div', { class: 'fact' }, h('small', { text: 'Most eggs' }), h('b', { text: String(Math.max(...scores.map((x) => x.eggs))) }), h('span', { text: order.map((i) => scores[i]).filter((x) => x.eggs === Math.max(...scores.map((y) => y.eggs))).map((x) => v.seats[scores.indexOf(x)].name).join(', ') })));
    const table = scoreTable(v, order);
    this.panel.replaceChildren(
      hero(v, head, `${sub}${why ? `. ${why}` : ''}`),
      h('div', { class: 'restop' }, h('div', { class: 'resleft' }, podium(v, order), facts), h('div', { class: 'valleys' }, ...order.map((i) => valley(v, i)))),
      h('div', { class: 'scrollx' }, table),
      h('div', { class: 'reasons' }, ...order.map((i) => details(v, i))),
      h('div', { class: 'row' }, s.isHost ? h('button', { class: 'ui-btn ui-btn--primary', text: 'Play again', attrs: { 'data-go': 'again' }, on: { click: () => this.again() } }) : h('span', { class: 'ui-muted', text: 'The host can start another game.' }), leaveButton()));
  }
}
