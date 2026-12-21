import { WORD_CHOICES } from './consts.ts';
import { choices, levelOf } from './words.ts';
import type { Settings } from './wire.ts';

// When a theme runs dry the oldest used words come back first, so a long evening never ends up with fewer than three choices.
export function pickChoices(s: Pick<Settings, 'words' | 'theme' | 'custom'>, used: Set<string>, rnd: () => number): string[] {
  const theme = s.theme === 'any' ? undefined : (s.theme as never);
  for (;;) {
    const out = choices(s.words, used, rnd, WORD_CHOICES, { custom: s.custom, theme });
    if (out.length >= WORD_CHOICES || used.size === 0) return out;
    const oldest = used.values().next().value as string;
    used.delete(oldest);
  }
}

// A harder word gets the drawer more time; custom words and easy ones run the base time.
export const LEVEL_TIME = { easy: 1, medium: 1.25, hard: 1.5 } as const;

export function drawMsFor(drawSec: number, word: string, custom: readonly string[] = []): number {
  const level = custom.includes(word) ? undefined : levelOf(word);
  return Math.round(drawSec * 1000 * (level ? LEVEL_TIME[level] : 1));
}
