import type { Scenario } from './footrace.ts';

// Spots a foe first appears at: outside the wall of every area, so a race crosses the yards, the doors and the rooms.
const ring: Array<[number, number]> = [[-40, -18], [-40, 6], [-8, 31.5], [8, 31.5], [-8, -31.5], [8, -31.5], [40, -15], [40, 15]];
const dense = (n: Array<[number, number]>): Array<[number, number]> => [...n, ...n.map(([x, z]) => [x + 1.2, z + 1.2] as [number, number])];

export const SCENARIOS: Scenario[] = [
  { name: 'ring to the square', target: [8, 0, 3], spawns: ring },
  { name: 'ring to the chapel gallery', target: [-11, 2.3, -16], spawns: ring },
  { name: 'ring to the bluff', target: [-26, 2.1, -12], spawns: ring },
  { name: 'ring to the pier', target: [25, 1.2, 0], spawns: ring },
  { name: 'ring to the boathouse loft', target: [-11, 2.3, 16], spawns: ring },
  { name: 'crowd 16 to the square', target: [0, 0, 6], spawns: dense(ring) },
  { name: 'skitters 16 to the lamp room', target: [0, 0, 1], kind: 1, spawns: dense(ring) },
  { name: 'brutes 8 to the cannery', target: [4, 0, -14], kind: 2, spawns: ring },
];
