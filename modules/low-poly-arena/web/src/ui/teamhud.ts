import type { ScoreRow } from '../session.ts';
import { TEAM_DEFS } from '../teamdefs.ts';

export interface TeamGroup { team: number; score: number; rows: ScoreRow[] }

// Rows sorted into their teams, the team ahead first; null when the rows are not a team game.
export function teamGroups(rows: ScoreRow[], scores: number[]): TeamGroup[] | null {
  if (!rows.some((r) => r.team >= 0)) return null;
  const groups = TEAM_DEFS.map((_, team): TeamGroup => ({ team, score: scores[team] ?? 0, rows: rows.filter((r) => r.team === team) }));
  return groups.sort((a, b) => b.score - a.score || a.team - b.team);
}

// A coloured mark in the team's shape, so that colour is never the only difference.
export function teamMark(team: number): HTMLElement {
  const m = document.createElement('i');
  m.className = `mark ${TEAM_DEFS[team]?.shape ?? 'square'}`;
  m.style.background = TEAM_DEFS[team]?.css ?? '#888';
  m.setAttribute('aria-hidden', 'true');
  return m;
}

// The same mark on the names canvas.
export function drawMark(c: CanvasRenderingContext2D, x: number, y: number, team: number): void {
  const def = TEAM_DEFS[team];
  if (!def) return;
  c.fillStyle = def.css;
  c.beginPath();
  if (def.shape === 'triangle') {
    c.moveTo(x, y - 5);
    c.lineTo(x + 5, y + 4);
    c.lineTo(x - 5, y + 4);
  } else c.rect(x - 4.5, y - 4.5, 9, 9);
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,.7)';
  c.lineWidth = 1;
  c.stroke();
}
