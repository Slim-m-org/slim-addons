// Cue names the game already uses that now play a recording made for another name.
const ALIAS: Record<string, string> = {
  'sv-growl': 'zm-snarl',
  'sv-horn': 'sv-sting',
};

export const aliasOf = (name: string): string => ALIAS[name] ?? name;

// New names that have no synth of their own: what plays until the recording is decoded, or if it never is.
export const FALLBACK: Record<string, string> = {
  'zm-idle': 'sv-growl',
  'zm-snarl': 'sv-growl',
  'zm-pain': 'foe',
  'zm-die': 'sv-down',
  'zm-run': 'sv-climb',
  'zm-wail': 'sv-wail',
  'zm-brute': 'sv-growl',
  'zm-breath': 'sv-steam',
  'zm-gurgle': 'sv-burst',
  'zm-crawl': 'sv-climb',
  toll: 'sv-horn',
  thunder: 'sv-slam',
  crow: 'bird',
  howl: 'sv-wail',
  drip: 'sv-drop',
  'gen-start': 'sv-steam',
  musicbox: 'sv-card',
  'tram-ding': 'sv-card',
  'clock-tick': 'click',
  pant: 'heart',
  'sv-sting': 'sv-horn',
};
