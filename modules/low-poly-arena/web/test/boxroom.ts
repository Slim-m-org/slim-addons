import { BOTS_OFF } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { svOf, type SurvivalGame } from '../src/survival/game.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import type { Pl } from '../src/survival/shop.ts';
import { advance, Hand } from './survivalbot.ts';

// One player in the calm before the first wave.
export function night(): { sv: SurvivalGame; p: Pl } {
  const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
  const hand = new Hand(h, 'p0', 'P');
  h.setMode(MODES.indexOf(SURVIVAL));
  hand.send(64);
  advance(h, 0.5);
  const sv = svOf(h);
  sv.breakMs = 5e5;
  return { sv, p: [...sv.players.values()][0] };
}
