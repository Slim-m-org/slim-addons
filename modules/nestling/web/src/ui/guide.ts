import { h } from '../../../../../web-shared/src/dom.ts';

export const HOWTO = 'Forage takes food. Welcome pays food to play a bird. Nest lays eggs on your birds. Study draws cards.';

export function guideEl(): HTMLElement {
  return h('div', { class: 'guide' }, h('b', { text: 'How a game goes' }),
    h('p', { text: 'Each turn you pick one action: Forage for food, Welcome a bird from your hand, Nest to lay eggs, or Study for cards.' }),
    h('p', { text: 'A bird with a coloured dot reacts when something happens in its habitat, so birds chain into each other.' }),
    h('p', { text: 'When the rounds end, the most points wins: birds, eggs, round goals and your private goal.' }));
}
