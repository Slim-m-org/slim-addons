import { COLS, ROWS } from './consts.ts';

export type Cell = [number, number];
export type Dir = 'left' | 'right' | 'up' | 'down';

export const ARROW_KEYS: Readonly<Record<string, Dir>> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
export const CONFIRM_KEYS: readonly string[] = ['Enter', 'NumpadEnter', 'Space'];

const CENTER: Cell = [Math.floor(COLS / 2), Math.floor(ROWS / 2)];

// One arrow press as the player sees it: the map is turned a quarter on a tall screen, so "right" is then toward lower rows.
export function stepCursor(cur: Cell | null, dir: Dir, rotated: boolean): Cell {
  if (!cur) return [CENTER[0], CENTER[1]];
  const [x, y] = cur;
  const [dx, dy] = rotated
    ? { left: [0, 1], right: [0, -1], up: [-1, 0], down: [1, 0] }[dir]
    : { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[dir];
  return [Math.max(0, Math.min(COLS - 1, x + dx)), Math.max(0, Math.min(ROWS - 1, y + dy))];
}
