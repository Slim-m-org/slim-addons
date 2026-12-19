import { normalize } from './guess.ts';
import { BANK } from './words.ts';

export const MAX_CUSTOM_LENGTH = 24;
export const MAX_CUSTOM_WORDS = 24;
// Custom words travel in every state frame, so their total size is bounded too.
export const MAX_CUSTOM_CHARS = 360;

// Letters and digits of any language, joined by single spaces, hyphens or apostrophes.
const SHAPE = /^[\p{L}\p{N}\p{M}]+(?:[ '-][\p{L}\p{N}\p{M}]+)*$/u;

export const isCustomWord = (w: unknown): w is string => typeof w === 'string' && (w.length >= 2 || /\p{Script=Han}/u.test(w)) && w.length <= MAX_CUSTOM_LENGTH && SHAPE.test(w);

export interface Refused { text: string; why: string }
export interface Parsed { kept: string[]; refused: Refused[] }

const BANKED = new Set(BANK.map((b) => normalize(b.word)));

function why(w: string): string | null {
  if (w.length > MAX_CUSTOM_LENGTH) return `longer than ${MAX_CUSTOM_LENGTH} characters`;
  if (!SHAPE.test(w)) {
    const bad = [...new Set([...w].filter((c) => !/[\p{L}\p{N}\p{M} '-]/u.test(c)))].slice(0, 4).join(' ');
    return bad ? `has characters that cannot be drawn or typed as a guess: ${bad}` : 'has stray spaces or marks';
  }
  if (normalize(w).length < 2 && !/\p{Script=Han}/u.test(w)) return 'too short';
  return null;
}

// What the host typed, split on lines, commas and semicolons: each entry is kept whole or refused whole, never mended.
export function parseCustom(text: string): Parsed {
  const kept: string[] = [];
  const refused: Refused[] = [];
  let chars = 0;
  for (const raw of text.split(/[\n,;]+/)) {
    const shown = raw.trim();
    if (!shown) continue;
    const w = shown.normalize('NFC').toLowerCase().replaceAll('’', "'").replaceAll(/\s+/g, ' ');
    const problem = why(w);
    const normal = normalize(w);
    if (problem) refused.push({ text: shown.slice(0, 40), why: problem });
    else if (kept.some((k) => normalize(k) === normal)) refused.push({ text: shown, why: 'listed twice' });
    else if (BANKED.has(normal)) refused.push({ text: shown, why: 'already one of the standard words' });
    else if (kept.length >= MAX_CUSTOM_WORDS || chars + w.length > MAX_CUSTOM_CHARS) refused.push({ text: shown, why: 'over the limit for words of your own' });
    else {
      kept.push(w);
      chars += w.length;
    }
  }
  return { kept, refused };
}

// A plain sentence for the host: what is in, and what was left out and why.
export function summary(p: Parsed): string {
  const out = [`${p.kept.length} of your words will be offered.`];
  if (p.refused.length) out.push(`Left out: ${p.refused.slice(0, 6).map((r) => `"${r.text}" (${r.why})`).join('; ')}${p.refused.length > 6 ? `; and ${p.refused.length - 6} more` : ''}.`);
  return out.join(' ');
}
