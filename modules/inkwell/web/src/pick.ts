import { WORD_CHOICES } from './consts.ts';
import { choices } from './words.ts';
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
