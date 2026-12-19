import { SPEEDS } from './consts.ts';

// The vote one press of the speed control casts: the next speed up from the player's own vote, or from the speed shown when they have none.
export function nextSpeedVote(vote: number, shown: number): 1 | 2 | 3 {
  const cur = vote || shown || 1;
  return SPEEDS[cur % SPEEDS.length];
}
