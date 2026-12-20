import { GHOST_AFTER_MS, PHASE_RACING } from './consts.ts';
import { BOX_LANES, BOX_RESPAWN_S, GRID_FIRST, GRID_ROW, Race } from './race.ts';
import { newKart } from './kart.ts';
import { Track, type Near } from './track.ts';
import { trackDef } from './trackdefs.ts';
import { SKILL, newBotMem } from './bot.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { ITEM_BITS, ITEM_SHIFT, REPORT_MASK, type MetaMsg, type StateMsg } from './wire.ts';

// A lap in progress at a host handoff has no known start, so it is not timed.
const UNTIMED_LAP = -1;

// Takes over a race from what a player's page last heard: the new host after the old one left.
export function adopt(meta: MetaMsg, state: StateMsg | null, peers: Set<string>, nowMs: number, peerNames: ReadonlyMap<string, string> = new Map(), peerMembers: ReadonlyMap<string, string> = new Map()): Race {
  const race = new Race(Math.trunc(nowMs));
  race.trackId = meta.track;
  race.def = trackDef(meta.track);
  race.track = new Track(race.def.ctl);
  race.boxT = new Array(race.def.boxes.length * BOX_LANES.length).fill(0);
  race.laps = meta.laps;
  race.botMode = meta.bots;
  race.botLevel = meta.level;
  race.phase = meta.phase;
  race.clock = state?.clock ?? meta.clock;
  race.top = meta.top;
  race.seq = meta.seq + 1;
  race.nowMs = nowMs;
  for (const p of meta.people) if (peers.has(p.id)) race.people.set(p.id, { ...p });
  for (const w of meta.watchers) if (peers.has(w)) race.watchers.add(w);
  const rnd = mulberry32(Math.trunc(nowMs));
  race.racers = meta.racers.map((m) => {
    const rec = state?.karts.find((k) => k.slot === m.slot);
    const gridS = -(GRID_FIRST + GRID_ROW * Math.floor(m.grid / 2));
    const at = race.track.at(gridS, m.grid % 2 === 0 ? -3.2 : 3.2);
    const k = newKart(rec?.x ?? at.x, rec?.z ?? at.z, rec?.yaw ?? at.yaw, 0, meta.top);
    k.vx = rec?.vx ?? 0;
    k.vz = rec?.vz ?? 0;
    const near = race.track.nearest(k.x, k.z, 0, {} as Near);
    k.y = near.y;
    const item = ((rec?.flags ?? 0) >> ITEM_SHIFT) & ITEM_BITS;
    return {
      slot: m.slot, id: m.id, name: m.name, bot: m.bot, member: m.member, color: m.color, grid: m.grid, present: m.bot || peers.has(m.id), quit: !m.bot && !peers.has(m.id) && m.finishMs < 0, k, flags: (rec?.flags ?? 0) & REPORT_MASK, hint: near.i, lastS: near.s,
      prog: rec?.prog ?? gridS, lap: m.lap, lapMark: race.phase === PHASE_RACING && m.lap < race.laps ? UNTIMED_LAP : race.clock, lastLap: m.last, best: m.best, finishMs: m.finishMs, place: m.place, item, itemAge: 0, moveAt: nowMs, heardAt: m.bot || peers.has(m.id) ? nowMs : nowMs - GHOST_AFTER_MS * 4, away: false,
      cfg: { skill: SKILL[meta.level] * (0.97 + rnd() * 0.05), lane: (rnd() - 0.5) * 8 }, mem: newBotMem(near.i),
    };
  });
  for (const id of peers) if (!race.people.has(id)) race.join(id, peerNames.get(id) ?? 'Driver', -1, peerMembers.get(id));
  const open = state?.boxes ?? 0xffffffff;
  for (let i = 0; i < race.boxT.length; i++) race.boxT[i] = open & (1 << i) ? 0 : BOX_RESPAWN_S / 2;
  race.restoreFinishTimer();
  race.slicks = (state?.slicks ?? []).map((s) => ({ id: s.id, x: s.x, z: s.z, owner: -1, age: 0 }));
  race.nextSlick = Math.max(1, ...race.slicks.map((s) => s.id + 1));
  race.pods.adopt(state?.pods ?? []);
  return race;
}
