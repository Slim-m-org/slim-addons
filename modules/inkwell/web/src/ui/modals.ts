import type { Settings } from '../prefs.ts';
import { leaveButton } from './leavebutton.ts';
import { h } from './dom.ts';

function sheet(title: string, ...kids: Array<Node | string>): { modal: HTMLElement; close: () => void; open: () => void } {
  const modal = h('div', { class: 'ui-overlay' });
  const close = (): void => modal.classList.remove('on');
  const box = h('div', { class: 'ui-sheet' }, h('h2', { text: title }), ...kids,
    h('div', { style: { textAlign: 'right', marginTop: '14px' } }, h('button', { class: 'ui-btn ui-btn--primary', text: 'Done', on: { click: close } })));
  modal.append(box);
  modal.addEventListener('pointerdown', (e) => e.target === modal && close());
  return { modal, close, open: () => modal.classList.add('on') };
}

export function howToPlay(): ReturnType<typeof sheet> {
  return sheet('How to play',
    h('ol', {},
      h('li', {}, h('b', { text: 'Take turns drawing. ' }), 'Each turn one person picks a word and draws it. Everyone else types guesses.'),
      h('li', {}, h('b', { text: 'Ink is limited. ' }), 'The drawer has a bar of ink that drains as they draw, thicker brushes drain it faster, and undo gives back only half.'),
      h('li', {}, h('b', { text: 'Fast and clean scores more. ' }), 'A guess is worth more the sooner it comes and the more ink the drawer still has. The drawer earns for every guesser, and more for saving ink.'),
      h('li', {}, h('b', { text: 'Buy a letter. ' }), 'Stuck? A hint reveals one letter for you only. It costs 60 points, taken from the points you earn if you solve it.'),
      h('li', {}, h('b', { text: 'Joined late? ' }), 'You watch the turn in progress and play from the next one.')),
    h('p', { text: 'The page is a game among friends: the host is trusted to run the match.' }));
}

export function settingsSheet(s: Settings, change: () => void, cue: () => void): ReturnType<typeof sheet> {
  const slider = (label: string, key: 'sfx' | 'music'): HTMLElement => {
    const input = h('input', { attrs: { type: 'range', min: '0', max: '1', step: '0.05', 'aria-label': label } });
    input.value = String(s[key]);
    input.addEventListener('input', () => {
      s[key] = Number(input.value);
      change();
    });
    input.addEventListener('change', cue);
    return h('div', { class: 'ui-slider' }, h('span', { text: label }), input);
  };
  const motion = h('input', { attrs: { type: 'checkbox', id: 'motion' } });
  motion.checked = s.motion;
  motion.addEventListener('change', () => {
    s.motion = motion.checked;
    change();
  });
  const sh = sheet('Settings', slider('Effects', 'sfx'), slider('Music', 'music'),
    h('label', { class: 'ui-toggle', attrs: { for: 'motion' } }, motion, h('span', { text: 'Animations' })),
    h('p', { text: 'Settings are saved on this server.' }));
  const foot = sh.modal.querySelector<HTMLElement>('.ui-sheet > div:last-child')!;
  foot.style.display = 'flex';
  foot.style.justifyContent = 'space-between';
  foot.prepend(leaveButton());
  return sh;
}
