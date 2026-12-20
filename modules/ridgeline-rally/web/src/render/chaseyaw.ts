// How far the chase camera turns toward the way a drifting kart is actually sliding, in radians.
export const DRIFT_LOOK = 0.3;
// A calm camera (shake off, or the system asks for less motion) keeps this share of the swing and of the view widening.
export const CALM_SWING = 0.5;
export const CALM_FOV = 0.35;

// The kart's nose points into the bend and its path runs wide of it, so the camera follows the path and the kart shows its side.
export const chaseYaw = (yaw: number, drift: number, calm = false): number => yaw + drift * DRIFT_LOOK * (calm ? CALM_SWING : 1);

// The view widens with speed and with a boost; a calm camera widens by less.
export function wantedFov(speedFrac: number, extra: number, boost: boolean, calm = false): number {
  const kick = Math.pow(Math.min(1.2, speedFrac), 1.5) * (17 + 5 * extra) + (boost ? 10 : 0);
  return 62 + kick * (calm ? CALM_FOV : 1);
}

export const prefersLessMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
