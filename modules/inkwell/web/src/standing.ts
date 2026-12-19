// Places in a finished game: equal scores share a place, and the next place is skipped (1, 1, 3).
export function placeOf<T extends { score: number }>(sorted: readonly T[]): number[] {
  const out: number[] = [];
  sorted.forEach((p, i) => out.push(i > 0 && sorted[i - 1].score === p.score ? out[i - 1] : i + 1));
  return out;
}

export interface Headline { text: string; tied: boolean }

// What the end screen says at the top: one winner, or a tie between named players.
export function headline(sorted: readonly { id: string; name: string; score: number }[], me: string): Headline {
  if (sorted.length === 0) return { text: 'Game over', tied: false };
  const top = sorted.filter((p) => p.score === sorted[0].score);
  if (top.length === 1) return { text: top[0].id === me ? 'You won' : `${top[0].name} won`, tied: false };
  const names = top.map((p) => (p.id === me ? 'you' : p.name));
  const list = names.length <= 3 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`;
  return { text: `A tie: ${list}`, tied: true };
}
