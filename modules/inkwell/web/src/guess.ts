// A guess matches the word when letters and digits agree, whatever the case, accents, spaces or hyphens.
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

export function isMatch(guess: string, word: string): boolean {
  const g = normalize(guess);
  return g.length > 0 && g === normalize(word);
}

// One letter off: the guesser is told they are close, without being told which letter.
export function isClose(guess: string, word: string): boolean {
  const a = normalize(guess);
  const b = normalize(word);
  if (a.length < 3 || a === b) return false;
  if (Math.abs(a.length - b.length) > 1) return false;
  return editDistance(a, b) === 1;
}

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row.push(Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    prev = row;
  }
  return prev[b.length];
}

const isLetter = (ch: string): boolean => /[\p{L}\p{N}]/u.test(ch);

// What guessers see: one underscore per letter, the gaps kept, and the letters that were paid for.
export function pattern(word: string, shown: readonly number[]): string {
  return [...word].map((ch, i) => (isLetter(ch) ? (shown.includes(i) ? ch : '_') : ch)).join('');
}

// The next letter a hint reveals: a hidden one picked by the roll, so two buyers do not always learn the same one.
export function nextHint(word: string, shown: readonly number[], roll: number): number | null {
  const open: number[] = [];
  for (let i = 0; i < word.length; i++) if (isLetter(word[i]) && !shown.includes(i)) open.push(i);
  if (open.length <= 1) return null;
  return open[Math.floor(roll * open.length) % open.length];
}
