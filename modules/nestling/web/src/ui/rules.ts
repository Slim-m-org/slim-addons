import { h } from '../../../../../web-shared/src/dom.ts';
import { sheet, type Sheet } from './sheets.ts';

const P = (t: string): HTMLElement => h('p', { text: t });
const H = (t: string): HTMLElement => h('h3', { text: t });
const LI = (t: string): HTMLElement => h('li', { text: t });

export function rulesSheet(): Sheet {
  const s = sheet('Rules', true,
    P('Nestling is a game of 1 to 5 wardens, with bots filling empty seats. Each of you tends a valley with four habitats: Canopy, Reeds, Heath and Crag. Each habitat has room for four birds.'),
    P('Welcome birds, feed them, give them nests, and build a valley whose birds help each other. The warden with the most points when the last season ends wins.'),
    H('A season'),
    P('A game is 4 rounds (Short) or 6 (Full), set by the host. Each round has its own weather, known from the start, and its own goal. In a round every warden takes a fixed number of turns (5, 5, 4, 4 in a Short game; 6, 6, 5, 5, 4, 4 in a Full one), then dusk falls and the round goal is scored.'),
    H('On your turn: pick one action'),
    h('ul', {},
      LI('Forage: take 2 food tokens from the pantry. The pantry refills from a bag.'),
      LI('Welcome: play a bird from your hand into one of its habitats and pay its food. The 3rd and 4th bird in a row cost 1 extra food of any kind.'),
      LI('Nest: lay 2 eggs on birds that have room in their nest.'),
      LI('Study: take 2 cards, from the three on display or blind from the deck.')),
    H('Habitat bonus'),
    P('Each action is helped by one habitat. Reeds help Forage, Heath helps Nest, Canopy helps Study and Crag makes Welcome cheaper. With 2 birds there you get 1 more, and with 4 birds 2 more (Study stops at 1 more).'),
    H('Reactions and chains'),
    P('Most birds react to something happening: you forage, you welcome a bird, an egg is laid, dusk falls. When it happens, every bird that reacts takes its turn, yours first. What they do can trigger other birds, which is how a chain grows. A bird reacts once per action. The glowing dot on a card marks a bird that reacts.'),
    H('Food'),
    P('There are four foods: seed, berry, grub and fish. A question mark in a price means any food. Food you spend goes back into the bag.'),
    H('Points'),
    h('ul', {},
      LI('The points printed on your birds, and 1 point per egg.'),
      LI('End-of-game bonuses printed on some birds (shown as "Final").'),
      LI('Round goals: the most of something at dusk scores 5, then 3, then 1. Ties share what they cover.'),
      LI('Your private goal, chosen at the start and shown at the end.'),
      LI('Points scored directly by birds during play (bird talents).'),
      LI('A tie on points goes to the player with more eggs on birds, then to the one with more food left. Still level, the win is shared.')),
    H('The deck'),
    P('Tap the deck, or open Deck in the menu, to see how many cards are left, the cards face up, the discard pile and every bird in the game with its rules. The order of the deck and other players\' hands stay hidden.'),
    H('Taking a move back'),
    P('Undo is there until something hidden is revealed: a card from the deck or a new pantry token. Choosing eggs, birds and payments can be taken back or cancelled before you confirm.'),
    H('Leaving and coming back'),
<<<<<<< HEAD
    P('If you leave, your seat stays, and it is yours again when you come back. If everyone is waiting for you, someone at the table can let a bot play until you are back. The host can also set the table so that a bot does this by itself for anyone who is away, and for one turn of someone who is slow to move; you take over again by acting. Anyone waiting can nudge a slow player: they get a sound and a notice, and you are told when you can nudge again. Someone who joins late can take an away seat, or the seat of a bot between turns if the host allows it. Bots play Easy, Normal or Hard, set by the host. The table is saved in this space, so a game can be picked up later from the lobby.'),
=======
    P('If you leave, your seat stays, and it is yours again when you come back. If everyone is waiting for you, someone at the table can let a bot play until you are back. The host can also set the table so that a bot does this by itself for anyone who is away, and for one turn of someone who is slow to move; you take over again by acting. Anyone waiting can nudge a slow player. Someone who joins late can take an away seat, or the seat of a bot between turns if the host allows it. Bots play Easy, Normal or Hard, set by the host. The table is saved in this space, so a game can be picked up later from the lobby.'),
>>>>>>> origin/main
    h('p', { class: 'ui-dim', text: 'Settings that change the game are set by the host before it starts.' }));
  return s;
}
