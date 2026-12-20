// How far the chase camera turns toward the way a drifting kart is actually sliding, in radians.
export const DRIFT_LOOK = 0.3;

// The kart's nose points into the bend and its path runs wide of it, so the camera follows the path and the kart shows its side.
export const chaseYaw = (yaw: number, drift: number): number => yaw + drift * DRIFT_LOOK;
