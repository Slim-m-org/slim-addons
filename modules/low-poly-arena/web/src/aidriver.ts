import { BotBrain, type Other } from './bot.ts';
import { buildNav } from './nav.ts';
import type { PlayerInput } from './player.ts';
import type { Session } from './session.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

// Drives a person's slot with a bot brain, for headless clients and tests.
export class AiDriver {
  private brain: BotBrain;
  private world: Session['world'];

  constructor(private readonly session: Session, private readonly seed: number, private readonly skill = 0.7) {
    session.playing = true;
    this.world = session.world;
    this.brain = this.think();
  }

  // A brain knows one map's walking graph, so a new map needs a new brain.
  private think(): BotBrain {
    return new BotBrain(this.session.world, this.session.getNavForAi(), mulberry32(this.seed), this.skill);
  }

  input(dt: number): PlayerInput {
    const s = this.session;
    const me = s.me;
    if (this.world !== s.world) {
      this.world = s.world;
      this.brain = this.think();
    }
    if (!me.alive) return { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };
    const others: Other[] = s.views().filter((v) => v.alive).map((v) => ({ slot: v.slot, x: v.x, y: v.y, z: v.z, crouch: v.crouch }));
    const health = s.world.pickups.filter((p, i) => p.kind === 0 && (s.pickupMask & (1 << i)) !== 0);
    const out = this.brain.think(dt, { x: me.body.x, y: me.body.y, z: me.body.z, crouch: false, hp: s.hp, weapon: me.weapon, mag: me.mag[me.weapon] }, others, health);
    me.yaw = out.input.yaw;
    me.pitch = out.pitch;
    return { fwd: out.input.fwd, side: out.input.side, jump: out.input.jump, sprint: out.input.sprint, crouch: false, fire: out.fire, reload: false, weapon: out.weapon, aim: out.target >= 0, zip: out.zip };
  }
}

export { buildNav };
