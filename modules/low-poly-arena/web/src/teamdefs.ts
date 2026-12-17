// Team looks and limits that both the host and every page need. A team is told apart by colour, by brightness and by a shape.
export interface TeamDef { name: string; color: number; css: string; shape: 'triangle' | 'square' }

export const TEAM_DEFS: readonly TeamDef[] = [
  { name: 'Amber', color: 0xf2a83a, css: '#f2a83a', shape: 'triangle' },
  { name: 'Blue', color: 0x2f6fe8, css: '#5b92ff', shape: 'square' },
];

// Kills the first team to get this many wins on the spot.
export const TEAM_LIMIT = 40;
// How often the host looks for teams that have drifted apart.
export const BALANCE_MS = 1000;
