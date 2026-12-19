import type { PubView } from '../view.ts';
import { h } from '../../../../../web-shared/src/dom.ts';
import { btn, hintEl } from './prompts.ts';
import type { Model } from './types.ts';

// Away seats can always be taken; a bot's seat only between turns and when the host allows it.
export function watching(v: PubView, model: Model): HTMLElement[] {
  const takeable = v.seats.map((s, i) => ({ s, i })).filter(({ s }) => s.open);
  const row = hintEl(takeable.length ? 'You are watching. Take a seat:' : 'You are watching.');
  if (takeable.length > 0) row.append(h('div', { class: 'btns' }, ...takeable.map(({ s, i }) => btn(`${s.name}${s.bot ? ' (bot)' : ' (away)'}`, () => model.claim(i)))));
  return [row];
}

// Someone else is slow to move: say so, and let the table nudge them.
export function waitingRow(v: PubView, me: number, model: Model): HTMLElement[] {
  const pend = v.pend;
  const who = pend ? v.seats[pend.seat] : null;
  if (!pend || !who || pend.seat === me || who.bot || who.away) return [];
  return [hintEl(`Waiting for ${who.name}`, { label: 'Nudge', on: () => model.nudge() })];
}

// A habitat label shows its whole name or just its icon, never half a word.
export function fitLabel(lab: HTMLElement): void {
  const name = lab.querySelector<HTMLElement>('.hn');
  if (!name || lab.clientHeight === 0) return;
  name.style.display = '';
  const others = [...lab.children].filter((c) => c !== name).reduce((n, c) => n + (c as HTMLElement).offsetHeight + 2, 0);
  if (lab.clientHeight - 8 - others < name.offsetHeight) name.style.display = 'none';
}
