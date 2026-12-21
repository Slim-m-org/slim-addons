import { CROUCH_H, EYE_STAND, GRAVITY, JUMP_V, MANTLE_REACH, PLAYER_R, SPRINT, STAND_H, STEP_H, WALK } from '../consts.ts';

// What a body can do, derived from the physics constants so a map is judged by the same numbers the game moves by.
export { CROUCH_H, EYE_STAND, MANTLE_REACH, PLAYER_R, STAND_H, STEP_H };

// The top of a standing jump.
export const JUMP_APEX = (JUMP_V * JUMP_V) / (2 * GRAVITY);
// The highest ledge a body climbs by jumping at it: the apex plus what the mantle takes over.
export const CLIMB_MAX = JUMP_APEX + MANTLE_REACH;
// A gap a body fits through, with a little to spare either side.
export const GAP_MIN = 2 * PLAYER_R + 0.2;
// Cover a body can hide behind: waist high to crouch behind, and tall enough to stand behind.
export const HALF_COVER = 1.0;
export const FULL_COVER = STAND_H + 0.2;
// A wall must stand above what a jump from a crate or a deck reaches, or its top is a way out.
export const WALL_SAFE = CLIMB_MAX + STAND_H;
// How long a walk of this many metres takes at a sprint, which is how a round's first seconds are spent.
export const secondsAt = (metres: number): number => metres / SPRINT;
export const walkSeconds = (metres: number): number => metres / WALK;
