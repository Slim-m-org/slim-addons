import { ARENAS, arenaById, knownArena } from './arena.ts';
import * as C from './consts.ts';
import { ICON } from './icons.ts';
import { ARENA_RANDOM, MODES, MODIFIERS, MOD_RANDOM } from './rules.ts';
import { esc, dot } from './ui_html.ts';
import type { UiModel } from './ui.ts';
import { BOTS_ALONE, BOTS_FILL, BOTS_OFF } from './wire.ts';
import type { Member, StateMsg } from './wire.ts';

function memberRow(m: Member, you: string, hostId: string): string {
  const tags = [m.id === you ? '<span class="ui-pill">You</span>' : '', m.id === hostId ? '<span class="ui-pill ui-pill--muted">Host</span>' : '', m.bot ? '<span class="ui-pill ui-pill--muted">Bot</span>' : '', m.late ? '<span class="ui-pill ui-pill--muted">Next round</span>' : '', m.gone ? '<span class="ui-pill ui-pill--muted">Away</span>' : ''].join('');
  return `<li>${dot(m.slot)}<span class="nm">${esc(m.name)}</span>${tags}</li>`;
}

const seg = (act: string, cur: number, opts: Array<[number, string]>, label: string, off = false): string =>
  `<div class="ui-seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${cur === v}" ${off ? 'disabled' : ''}>${t}</button>`).join('')}</div>`;

const note = (text: string): string => `<p class="hint pick-note">${esc(text)}</p>`;

function rules(cfg: StateMsg['settings'], host: boolean): string {
  const arenas: Array<[number, string]> = [...ARENAS.map((a): [number, string] => [a.id, a.name]), [ARENA_RANDOM, 'Random']];
  const twists: Array<[number, string]> = [[MOD_RANDOM, 'Random'], ...MODIFIERS.map((x): [number, string] => [x.id, x.name])];
  const blurb = knownArena(cfg.arena) ? arenaById(cfg.arena).blurb : '';
  const arena = cfg.arena === ARENA_RANDOM ? 'A different arena every round.' : blurb;
  const twist = cfg.mod === MOD_RANDOM ? 'A twist picked each round, or none.' : MODIFIERS[cfg.mod]?.blurb ?? '';
  return `<div class="field"><h3>Mode</h3>${seg('mode', cfg.mode, MODES.map((x): [number, string] => [x.id, x.name]), 'Mode', !host)}${note(MODES[cfg.mode]?.blurb ?? '')}</div>
    <div class="field"><h3>Arena</h3>${seg('arena', cfg.arena, arenas, 'Arena', !host)}${note(arena)}</div>
    <div class="field"><h3>Twist</h3>${seg('mod', cfg.mod, twists, 'Twist', !host)}${note(twist)}</div>
    ${host ? '' : note('Only the host changes the mode, arena, twist, bots and rounds.')}`;
}

// Why Start is greyed out, in words, since a disabled button explains nothing.
export function startReason(host: boolean, enough = false): string {
  if (!host) return enough ? 'Only the host starts the match. Wait for them.' : 'Start needs a second boat. Wait for a friend to join.';
  return 'Start needs a second boat. Turn bots on above, or wait for a friend.';
}

// The roster is edited where it stands, so people joining or changing never rebuild the Start button under a press.
export function rosterHtml(m: UiModel, st: StateMsg): { head: string; list: string } {
  const mem = [...st.members].sort((a, b) => a.slot - b.slot);
  return { head: `Players (${mem.length}/${C.MAX_PLAYERS})`, list: mem.map((x) => memberRow(x, m.you, m.hostId)).join('') };
}

export function lobbyHtml(m: UiModel, st: StateMsg): string {
  const cfg = st.settings;
  const can = st.members.length >= 2;
  const alone = m.humans < 2 && cfg.bots === BOTS_OFF;
  const size = cfg.fill;
  const host = m.you === m.hostId;
  return `<div class="scroll">
      <div><h2>Lobby</h2><p class="sub">Anyone who opens Bumper Bay here joins.</p></div>
      <div><h3 id="rosterHead"></h3>
        <ul class="roster" id="rosterList"></ul>
        ${alone ? '<div class="wait"><i></i>Waiting for another player</div>' : ''}
        ${cfg.bots === BOTS_ALONE && m.humans >= 2 ? '<p class="hint">Bots sit out while two or more people are here. Pick Always to keep them.</p>' : ''}
      </div>
      ${rules(cfg, host)}
      <div class="field"><h3>Bots</h3>${seg('bots', cfg.bots, [[BOTS_OFF, 'Off'], [BOTS_ALONE, 'When alone'], [BOTS_FILL, 'Always']], 'Bots', !host)}</div>
      ${cfg.bots === BOTS_OFF ? '' : `<div class="field step-field"><h3>Bots fill empty seats up to</h3><div class="step"><button data-act="fill" data-v="${size - 1}" ${size <= 2 || !host ? 'disabled' : ''} aria-label="Fewer seats">-</button><b>${size} boats</b><button data-act="fill" data-v="${size + 1}" ${size >= C.MAX_PLAYERS || !host ? 'disabled' : ''} aria-label="More seats">+</button></div></div>`}
      <div class="field"><h3>First to</h3>${seg('target', cfg.target, C.WIN_TARGETS.map((n) => [n, `${n} wins`] as [number, string]), 'Rounds to win', !host)}</div>
      </div>
      <div class="more" aria-hidden="true">More settings below</div>
      <div class="foot">
        <button class="ui-btn ui-btn--primary ui-btn--lg" data-act="start" ${can && host ? '' : 'disabled'}>${ICON.play} Start match</button>
        ${can && host ? '' : `<p class="need">${startReason(host, can)}</p>`}
        <p class="hint">Drive around while you wait.</p>
      </div>`;
}
