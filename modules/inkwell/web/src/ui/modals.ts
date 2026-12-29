import type { Settings } from '../prefs.ts';
import { leaveButton } from '../../../../../web-shared/src/leavebutton.ts';
import { h } from '../../../../../web-shared/src/dom.ts';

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
      h('li', {}, h('b', { text: 'Draw with real tools. ' }), 'Pen, eraser, line, rectangle, ellipse and fill, in sizes and colours of your own. B, E, L, R, O and F pick a tool; Ctrl+Z undoes.'),
      h('li', {}, h('b', { text: 'Ink is what is on the sheet. ' }), 'Erasing, undoing or clearing gives the ink back, so it limits how much you can draw at once, not how much you can try. The host can turn it off.'),
      h('li', {}, h('b', { text: 'Order counts. ' }), 'The first correct guess earns the most and each later one a little less, scaled to how many are guessing, plus a bonus for speed, up to 300 when two play. The drawer earns in proportion to how well the guessers did, up to a little more than the best guess.'),
      h('li', {}, h('b', { text: 'Buy a letter. ' }), 'Stuck? A hint reveals one letter for you only. It costs 40 points, taken from the points you earn if you solve it.'),
      h('li', {}, h('b', { text: 'Joined late? ' }), 'You watch the turn in progress and play from the next one.')),
    h('p', { text: 'The page is a game among friends: the host is trusted to run the match.' }));
}

export function settingsSheet(s: Settings, change: () => void, cue: () => void): ReturnType<typeof sheet> & { refresh(): void } {
  // The saved copy arrives after the sheet is built.
  const shows: Array<() => void> = [];
  const slider = (label: string, key: 'sfx' | 'music'): HTMLElement => {
    const input = h('input', { attrs: { type: 'range', min: '0', max: '1', step: '0.05', 'aria-label': label } });
    const show = (): void => { input.value = String(s[key]); };
    show();
    shows.push(show);
    input.addEventListener('input', () => {
      s[key] = Number(input.value);
      change();
    });
    input.addEventListener('change', cue);
    return h('div', { class: 'ui-slider' }, h('span', { text: label }), input);
  };
  const motion = h('input', { attrs: { type: 'checkbox', id: 'motion' } });
  const showMotion = (): void => { motion.checked = s.motion; };
  showMotion();
  shows.push(showMotion);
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
  return Object.assign(sh, { refresh: () => shows.forEach((show) => show()) });
}
