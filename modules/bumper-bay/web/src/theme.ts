// The app hands the page its theme in the address; the canvas has to follow it like the CSS does.
export interface Palette {
  panel: string;
  panelLine: string;
  text: string;
  dim: string;
  ground: string;
  tuft: string;
  pebble: string;
}

const DARK: Palette = { panel: 'rgba(23,25,28,0.78)', panelLine: 'rgba(255,255,255,0.18)', text: '#ecedef', dim: '#a7aeb6', ground: '#1d2a24', tuft: '#2a3d33', pebble: '#35433c' };
const LIGHT: Palette = { panel: 'rgba(255,255,255,0.86)', panelLine: 'rgba(20,24,28,0.22)', text: '#1b1f23', dim: '#4c5560', ground: '#c9d8b8', tuft: '#a9c192', pebble: '#b4bfa6' };

let light = false;

export function setLight(on: boolean): void { light = on; }
export const isLight = (): boolean => light;
export const pal = (): Palette => (light ? LIGHT : DARK);

export function themeFromHash(hash: string): boolean {
  return new URLSearchParams(hash.replace(/^#/, '')).get('theme') === 'light';
}
