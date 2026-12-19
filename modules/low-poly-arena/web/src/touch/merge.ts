import type { PlayerInput } from '../player.ts';
import type { TouchFrame } from './state.ts';

// Adds what the thumbs are doing to what the keys and the controller already said.
export function applyTouch(input: PlayerInput, t: TouchFrame): void {
  input.fwd = input.fwd || t.fwd;
  input.side = input.side || t.side;
  input.sprint = input.sprint || t.sprint;
  input.jump = input.jump || t.jump;
  input.crouch = input.crouch || t.crouch;
  input.fire = input.fire || t.fire;
  input.aim = input.aim || t.aim;
  input.reload = input.reload || t.reload;
  input.grenade = Boolean(input.grenade) || t.grenade;
  input.zip = Boolean(input.zip) || t.zip;
  input.use = Boolean(input.use) || t.use;
  input.melee = Boolean(input.melee) || t.melee;
  if (t.pick > 0) input.pick = t.pick;
}
