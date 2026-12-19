import { SLICK_GRACE, START_GRACE } from './consts.ts';

export const MODE_LAST = 0;
export const MODE_TEAMS = 1;
export const MODE_HILL = 2;
export const MODES = [
  { id: MODE_LAST, name: 'Last boat', blurb: 'Everyone for themselves. The last boat afloat wins the round.' },
  { id: MODE_TEAMS, name: 'Teams', blurb: 'Gold against Navy. A round goes to the team with a boat still afloat.' },
  { id: MODE_HILL, name: 'King of the raft', blurb: 'Hold the raft alone to score. Fewer seconds are needed when more boats play. Fallen boats come back.' },
] as const;

export const MOD_NONE = 0;
export const MOD_SLICK = 1;
export const MOD_GALE = 2;
export const MOD_BIG = 3;
export const MOD_RUSH = 4;
export const MOD_TIDE = 5;
export const MOD_RANDOM = 6;
export const MODIFIERS = [
  { id: MOD_NONE, name: 'Calm', blurb: 'No twist.' },
  { id: MOD_SLICK, name: 'Slick', blurb: 'The water is slippery. Boats glide much further.' },
  { id: MOD_GALE, name: 'Gale', blurb: 'A wind shoves every boat, and changes direction.' },
  { id: MOD_BIG, name: 'Big boats', blurb: 'Bigger, heavier boats. Less room to hide.' },
  { id: MOD_RUSH, name: 'Pickup rush', blurb: 'Pickups keep coming, up to five at a time.' },
  { id: MOD_TIDE, name: 'Quick tide', blurb: 'The water drains much faster.' },
] as const;
export const MOD_DRAW = [MOD_NONE, MOD_NONE, MOD_SLICK, MOD_GALE, MOD_BIG, MOD_RUSH, MOD_TIDE];

export const ARENA_RANDOM = 5;

export const graceFor = (mod: number): number => (mod === MOD_SLICK ? SLICK_GRACE : START_GRACE);
