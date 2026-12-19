import { svg } from '../../../../../web-shared/src/dom.ts';

const mk = (d: string): (() => HTMLElement) => () => svg(`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);

export const ACTION_ICON = {
  forage: mk('<path d="M12 21V10"/><path d="M12 13c0-3-2-5-5-5 0 3 2 5 5 5z"/><path d="M12 10c0-3 2-5 5-5 0 3-2 5-5 5z"/>'),
  welcome: mk('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>'),
  nest: mk('<path d="M12 3c4 0 7 6 7 11a7 7 0 0 1-14 0c0-5 3-11 7-11z"/>'),
  study: mk('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/>'),
  menu: mk('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  dusk: mk('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
  plus: mk('<path d="M12 5v14M5 12h14"/>'),
  card: mk('<rect x="5" y="3" width="14" height="18" rx="2"/>'),
};

// The small picture that stands for what sets a bird off.
export const TRIGGER_ICON: Record<string, () => HTMLElement> = {
  play: ACTION_ICON.welcome,
  welcome: ACTION_ICON.welcome,
  forage: ACTION_ICON.forage,
  nest: ACTION_ICON.nest,
  egg: ACTION_ICON.nest,
  study: ACTION_ICON.study,
  dusk: ACTION_ICON.dusk,
};
