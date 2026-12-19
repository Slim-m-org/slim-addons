import { FOOD_NAME, HAB_NAME, SIZE_NAME, type Ability, type BirdDef, type Cond, type EndRule, type Fx } from './types.ts';

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

function cond(c: Cond): string {
  switch (c.c) {
    case 'row': return `you have at least ${plural(c.min, 'bird')} in the ${HAB_NAME[c.hab]}`;
    case 'eggs': return `this bird has at least ${plural(c.min, 'egg')}`;
    case 'hand': return `you hold at least ${plural(c.min, 'card')}`;
    case 'birds': return `you have at least ${plural(c.min, 'bird')}`;
    case 'food': return `you hold at least ${c.min} food`;
  }
}

const eggAt = { self: 'on this bird', row: 'on a bird in this habitat', any: 'on any bird', sweep: 'on every bird in this habitat that has room' };

export function describeFx(f: Fx): string {
  switch (f.k) {
    case 'food': return `gain ${f.n} ${f.of === 'any' ? 'food of your choice' : FOOD_NAME[f.of].toLowerCase()}`;
    case 'take': return `take ${plural(f.n, 'token')} from the pantry`;
    case 'egg': return `lay ${plural(f.n, 'egg')} ${eggAt[f.at]}`;
    case 'draw': return `draw ${plural(f.n, 'card')}`;
    case 'pts': return `score ${plural(f.n, 'point')}`;
    case 'echo': return 'repeat the bird to the left';
    case 'swap': return `you may pay 1 ${f.give === 'any' ? 'food' : FOOD_NAME[f.give].toLowerCase()} to ${describeFx(f.get)}`;
    case 'sell': return `you may discard a card to ${describeFx(f.get)}`;
    case 'all': return `everyone: ${describeFx(f.fx)}`;
    case 'if': return `if ${cond(f.c)}: ${f.then.map(describeFx).join(' and ')}`;
    case 'extra': return 'take another turn (once per turn)';
  }
}

const WHO = { me: 'you', other: 'another player', any: 'anyone' };

function trigger(a: Ability): string {
  if (a.on === 'play') return 'When welcomed';
  if (a.on === 'dusk') return 'At dusk';
  const who = WHO[a.who ?? 'me'];
  const where = a.hab ? ` in the ${HAB_NAME[a.hab]}` : '';
  const size = a.size ? `${SIZE_NAME[a.size].toLowerCase()} ` : '';
  switch (a.on) {
    case 'forage': return `When ${who} forage${a.who === 'me' || !a.who ? '' : 's'}${a.food ? ` a ${FOOD_NAME[a.food].toLowerCase()}` : ''}`;
    case 'welcome': return `When ${who} welcome${a.who && a.who !== 'me' ? 's' : ''} a ${size}bird${where}`;
    case 'nest': return `When ${who} nest${a.who && a.who !== 'me' ? 's' : ''}`;
    case 'study': return `When ${who} stud${a.who && a.who !== 'me' ? 'ies' : 'y'}`;
    default: return `When ${who === 'you' ? 'you lay' : `${who} lays`} an egg${where}`;
  }
}

export function describeAbility(a: Ability): string {
  return `${trigger(a)}: ${a.fx.map(describeFx).join(', then ')}.`;
}

export function describeEnd(e: EndRule): string {
  return `${rule(e)} (up to 8)`;
}

function rule(e: EndRule): string {
  switch (e.e) {
    case 'row': return `Final: ${e.each} point per bird in the ${HAB_NAME[e.hab]}.`;
    case 'size': return `Final: ${plural(e.each, 'point')} per ${SIZE_NAME[e.size].toLowerCase()} bird.`;
    case 'family': return `Final: ${e.each} point per other bird of its family.`;
    case 'habs': return `Final: ${plural(e.each, 'point')} per habitat with a bird.`;
    case 'food': return `Final: ${plural(e.each, 'point')} per ${e.per} food left.`;
    case 'eggsRow': return `Final: 1 point per ${e.per} eggs in the ${HAB_NAME[e.hab]}.`;
    case 'full': return `Final: ${e.each} point per bird with a full nest.`;
    case 'cheap': return `Final: ${e.each} point per bird costing 2 or less.`;
  }
}

export function describeBird(b: BirdDef): string {
  return [b.ab ? describeAbility(b.ab) : '', b.end ? describeEnd(b.end) : ''].filter(Boolean).join(' ');
}
