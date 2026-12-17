// Degrees turned per mouse count at sensitivity 1: the Counter-Strike and Apex scale, so a number from there feels the same here.
export const DEG_PER_COUNT = 0.022;

const RAD = Math.PI / 180;
const WIDE = 16 / 9;

// The setting is the horizontal angle on a 16:9 screen, the way most shooters quote it; the camera wants the vertical one.
export function horizontalToVertical(deg: number): number {
  return (2 * Math.atan(Math.tan((deg * RAD) / 2) / WIDE)) / RAD;
}

export function zoomedFov(base: number, zoom: number, aim: number): number {
  const t = 1 + (zoom - 1) * aim;
  return (2 * Math.atan(Math.tan((base * RAD) / 2) / t)) / RAD;
}

// Slows the mouse by the magnification, so a move covers the same distance on screen zoomed or not.
export function zoomLookScale(fov: number, base: number, zoomSens: number): number {
  const k = Math.tan((fov * RAD) / 2) / Math.tan((base * RAD) / 2);
  return k >= 0.999 ? 1 : k * zoomSens;
}
