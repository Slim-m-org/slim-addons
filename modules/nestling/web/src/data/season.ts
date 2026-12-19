import type { GoalDef, PrivDef, WeatherDef } from '../rules/types.ts';

export const WEATHER: readonly WeatherDef[] = [
  { id: 'mild-spring', name: 'Mild Spring', text: 'Nest lays 1 more egg.', mods: { nest: 1 } },
  { id: 'berry-glut', name: 'Berry Glut', text: 'Forage takes 1 more token.', mods: { forage: 1 } },
  { id: 'clear-skies', name: 'Clear Skies', text: 'Study draws 1 more card.', mods: { study: 1 } },
  { id: 'bright-dawn', name: 'Bright Dawn', text: 'Your first Welcome each round costs 1 less.', mods: { discount: 1 } },
  { id: 'long-dusk', name: 'Long Dusk', text: 'Everyone gets 1 extra turn this round.', mods: { turns: 1 } },
  { id: 'harvest', name: 'Harvest', text: 'At dusk, gain 1 food for every 3 birds you have.', mods: { dusk: 3 } },
  { id: 'gale', name: 'Gale', text: 'Crag birds count double for habitat bonuses.', mods: { doubleHab: 'crag' } },
  { id: 'mist', name: 'Morning Mist', text: 'Reeds birds count double for habitat bonuses.', mods: { doubleHab: 'reeds' } },
  { id: 'warm-spell', name: 'Warm Spell', text: 'Heath birds count double for habitat bonuses.', mods: { doubleHab: 'heath' } },
  { id: 'leaf-fall', name: 'Leaf Fall', text: 'Canopy birds count double for habitat bonuses.', mods: { doubleHab: 'canopy' } },
  { id: 'brisk-day', name: 'Brisk Day', text: 'One fewer turn each, but Forage and Nest give 1 more.', mods: { turns: -1, forage: 1, nest: 1 } },
  { id: 'settled', name: 'Settled Weather', text: 'A calm round. Nothing changes.', mods: {} },
];

export const GOALS: readonly GoalDef[] = [
  { id: 'canopy', name: 'Treetop Keeper', text: 'Most birds in the Canopy' },
  { id: 'reeds', name: 'Reedbed Keeper', text: 'Most birds in the Reeds' },
  { id: 'heath', name: 'Heath Keeper', text: 'Most birds on the Heath' },
  { id: 'crag', name: 'Cliff Keeper', text: 'Most birds on the Crag' },
  { id: 'eggs', name: 'Full Nests', text: 'Most eggs on your birds' },
  { id: 'small', name: 'Little Ones', text: 'Most Small birds' },
  { id: 'large', name: 'Big Wings', text: 'Most Large birds' },
  { id: 'families', name: 'Many Families', text: 'Most different families' },
  { id: 'full', name: 'Brimming Nests', text: 'Most birds with a full nest' },
  { id: 'pantry', name: 'Well Stocked', text: 'Most food in your store' },
  { id: 'cheap', name: 'Humble Homes', text: 'Most birds that cost 2 or less' },
  { id: 'points', name: 'Rare Visitors', text: 'Most points printed on your birds' },
];

export const PRIVATE: readonly PrivDef[] = [
  { id: 'sweep', name: 'Every Habitat', text: 'Habitats where you have a bird', tiers: [[3, 3], [4, 7]], full: [[3, 2], [4, 6]] },
  { id: 'clan', name: 'Busy Valley', text: 'Birds in your valley', tiers: [[5, 3], [7, 6], [8, 9]], full: [[9, 3], [11, 6], [14, 9]] },
  { id: 'nests', name: 'Egg Collector', text: 'Eggs on your birds', tiers: [[12, 2], [16, 5], [20, 8]], full: [[20, 2], [28, 5], [36, 8]] },
  { id: 'giants', name: 'Giant Friends', text: 'Large birds', tiers: [[1, 3], [2, 7], [3, 10]], full: [[2, 3], [3, 6], [4, 9]] },
  { id: 'tiny', name: 'Tiny Friends', text: 'Small birds', tiers: [[2, 3], [4, 6], [5, 9]], full: [[3, 2], [5, 5], [7, 8]] },
  { id: 'row', name: 'Deep Roots', text: 'Birds in your fullest habitat', tiers: [[2, 2], [3, 5], [4, 9]], full: [[3, 2], [4, 5]] },
  { id: 'larder', name: 'Full Larder', text: 'Food left at the end', tiers: [[2, 2], [4, 5], [7, 8]], full: [[4, 2], [9, 5], [14, 8]] },
  { id: 'cheap', name: 'Modest Means', text: 'Birds that cost 2 or less', tiers: [[3, 3], [5, 6], [7, 9]], full: [[5, 2], [7, 5], [9, 8]] },
  { id: 'dear', name: 'Fine Taste', text: 'Birds that cost 3 or more', tiers: [[2, 3], [3, 7], [4, 10]], full: [[3, 3], [5, 6], [6, 9]] },
  { id: 'kinds', name: 'Wide Circle', text: 'Different families', tiers: [[4, 2], [6, 5], [8, 8]], full: [[7, 2], [10, 5], [13, 8]] },
  { id: 'full', name: 'Warm Nests', text: 'Birds with a full nest', tiers: [[4, 2], [6, 5], [7, 8]], full: [[8, 2], [11, 5], [13, 8]] },
  { id: 'big', name: 'Prized Collection', text: 'Birds worth 4 or more points', tiers: [[1, 2], [2, 4], [3, 7], [4, 10]], full: [[2, 3], [4, 6], [6, 9]] },
];

export const WEATHER_INDEX = new Map(WEATHER.map((w, i) => [w.id, i]));
