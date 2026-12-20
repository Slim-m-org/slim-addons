import type { Race } from './race.ts';
import type { Cmd } from './wire.ts';

// Runs a command on the host's race; true when the room's meta changed and needs sending.
// Only the host changes the settings, starts the race or sends everyone back to the lobby.
export function applyCmd(race: Race, from: string, c: Cmd, hostId: string): boolean {
  if ((c.c === 'set' || c.c === 'go' || c.c === 'again') && from !== hostId) return false;
  switch (c.c) {
    case 'p': race.report(from, c.r); return false;
    case 'u': race.use(from, c.item); return false;
    case 'h': race.slickHit(from, c.id); return false;
    case 'set':
      if (c.track !== undefined) race.setTrack(c.track);
      if (c.laps !== undefined) race.setLaps(c.laps);
      if (c.bots !== undefined) race.setBots(c.bots);
      if (c.level !== undefined) race.setLevel(c.level);
      return true;
    case 'go': return race.start();
    case 'again':
      race.toLobby();
      return true;
    case 'away':
      race.setAway(from, c.on);
      return false;
    case 'ping': return false;
    case 'ver':
      race.setVersion(from, c.v);
      return true;
    case 'me':
      race.setColor(from, c.color);
      return true;
  }
}
