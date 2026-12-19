import { shuffle } from '../../../../web-shared/src/util.ts';
import { ANIMALS } from './words-animals.ts';
import { FOOD } from './words-food.ts';
import { HOME } from './words-home.ts';
import { NATURE } from './words-nature.ts';
import { PEOPLE } from './words-people.ts';
import { PLACES } from './words-places.ts';
import { PLAY } from './words-play.ts';
import { SPACE } from './words-space.ts';
import { STORY } from './words-story.ts';
import { THINGS } from './words-things.ts';
import { TRANSPORT } from './words-transport.ts';

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard'];

// Our own lists, family friendly. Easy words are one clear shape; hard ones are ideas or need several marks.
const BY_THEME = {
  animals: ANIMALS,
  food: FOOD,
  home: HOME,
  nature: NATURE,
  people: PEOPLE,
  places: PLACES,
  play: PLAY,
  science: SPACE,
  story: STORY,
  things: THINGS,
  transport: TRANSPORT,
} as const;

export type Theme = keyof typeof BY_THEME;
export const THEMES = Object.keys(BY_THEME) as Theme[];

export interface BankWord {
  word: string;
  theme: Theme;
  level: Level;
}

const split = (s: string): string[] => s.split(/\s+/).filter(Boolean).map((w) => w.replaceAll('-', ' '));

export const BANK: readonly BankWord[] = THEMES.flatMap((theme) =>
  LEVELS.flatMap((level) => split(BY_THEME[theme][level]).map((word) => ({ word, theme, level }))),
);

const ofLevel = (level: Level): string[] => BANK.filter((b) => b.level === level).map((b) => b.word);

export const WORDS = { easy: ofLevel('easy'), medium: ofLevel('medium'), hard: ofLevel('hard') } as const;

const INDEX = new Map(BANK.map((b) => [b.word, b]));

export const levelOf = (word: string): Level | undefined => INDEX.get(word)?.level;
export const themeOf = (word: string): Theme | undefined => INDEX.get(word)?.theme;

export type WordPool = 'all' | 'easy';

export interface ChoiceOptions {
  // The host's own words; one is offered in the third slot while any is unused.
  custom?: readonly string[];
  // Limits the bank to one theme.
  theme?: Theme;
}

// One easy, one medium, one hard choice, so a drawer can pick what they can draw; used words are skipped.
export function choices(pool: WordPool, used: ReadonlySet<string>, rnd: () => number, n = 3, opts: ChoiceOptions = {}): string[] {
  const inTheme = (level: Level): string[] =>
    BANK.filter((b) => b.level === level && (!opts.theme || b.theme === opts.theme)).map((b) => b.word);
  const free = (list: readonly string[]): string[] => shuffle(list.filter((w) => !used.has(w)), rnd);
  const e = free(inTheme('easy'));
  const m = pool === 'easy' ? free(inTheme('easy').reverse()) : free(inTheme('medium'));
  const h = pool === 'easy' ? free(inTheme('easy')) : free(inTheme('hard'));
  const c = free(opts.custom ?? []);
  const out: string[] = [];
  for (const list of [e, m, c.length > 0 ? c : h]) {
    const w = list.find((x) => !out.includes(x));
    if (w) out.push(w);
  }
  const rest = shuffle([...e, ...m, ...h], rnd);
  for (const w of rest) {
    if (out.length >= n) break;
    if (!out.includes(w)) out.push(w);
  }
  return out.slice(0, n);
}
