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

// Someone else is slow to move: let the table nudge them, or let a bot play while they are away.
export function nudgeButton(v: PubView, me: number, model: Model): HTMLElement | null {
<<<<<<< HEAD
  const others = v.waiting.filter((i) => i !== me && v.seats[i] && !v.seats[i].bot);
  if (others.length === 0) return null;
  const here = others.filter((i) => !v.seats[i].away);
  if (here.length === 0) return btn('Let a bot play', () => model.cover(others[0]), false, 'ui-btn--sm');
  const wait = model.nudgeWait();
  const b = btn('Nudge', () => model.nudge(), false, 'ui-btn--sm');
  b.disabled = wait > 0;
  const note = model.nudgeNote();
  return h('span', { class: 'nudgebox' }, b, note ? h('span', { class: 'nudgenote ui-dim', attrs: { role: 'status' }, text: note }) : null);
=======
  const pend = v.pend;
  const who = pend ? v.seats[pend.seat] : null;
  if (!pend || !who || pend.seat === me || who.bot) return null;
  if (who.away) return btn('Let a bot play', () => model.cover(pend.seat), false, 'ui-btn--sm');
  return btn('Nudge', () => model.nudge(), false, 'ui-btn--sm');
>>>>>>> origin/main
}

// A habitat label shows its whole name or just its icon, never half a word.
export function fitLabel(lab: HTMLElement): void {
  const name = lab.querySelector<HTMLElement>('.hn');
  if (!name || lab.clientHeight === 0) return;
  name.style.display = '';
  const others = [...lab.children].filter((c) => c !== name).reduce((n, c) => n + (c as HTMLElement).offsetHeight + 2, 0);
  if (lab.clientHeight - 8 - others < name.offsetHeight) name.style.display = 'none';
}
