import * as C from './consts.ts';
import { ICON } from './icons.ts';
import { ACTIONS, ACTION_LABELS, keyName } from './input.ts';
import type { Keymap } from './input.ts';
import type { Best, Prefs, Stats } from './prefs.ts';
import { ranking } from './rounds.ts';
import { PH_LOBBY, PH_MATCH_END } from './wire.ts';
import type { Member, StateMsg } from './wire.ts';

export interface BoardRow { name: string; mine: boolean; best: Best }

export interface UiModel {
  screen: 'start' | 'play';
  net: { status: string; detail: string };
  st: StateMsg | null;
  you: string;
  hostId: string;
  isHost: boolean;
  prefs: Prefs;
  stats: Stats;
  best: Best;
  muted: boolean;
  idleLeft: number;
  rtt: number;
  me: Member | undefined;
  playing: boolean;
  knocked: boolean;
  // Race and timed: a knocked out player may start their own run over while the clock allows.
  canRerun: boolean;
  // Someone out of a round that goes on, or late for it: who they are watching, and whether they may practice.
  watch: { name: string; line: string; many: boolean } | null;
  practicing: boolean;
  canPractice: boolean;
  targetName: string;
  canStart: boolean;
  hideResults: boolean;
  board: { tab: number; rows: BoardRow[] | null; err: boolean };
  rebind: { action: string; slot: number } | null;
  rebindNote: string;
  keys: Keymap;
  // A touch screen, and whether a keyboard has been used on it; keys are shown only when one has.
  touch: boolean;
  keyboard: boolean;
}

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

const CLOSED_TEXT: Record<string, string> = {
  room_full: 'The room is full. The game is at its player limit.',
  replaced: 'Stonefall is open in another window.',
  removed: 'You no longer have access to this game.',
  module_off: 'This game was turned off or updated.',
  too_fast: 'The connection was closed for sending too much.',
  too_slow: 'The connection was too slow to keep up.',
};

export const closedText = (detail: string): string => CLOSED_TEXT[detail] ?? detail;

const dot = (slot: number): string => `<span class="dot" style="background:${C.SEAT_COLORS[slot % C.SEAT_COLORS.length]}"></span>`;
const seg = (act: string, items: string[], on: number, off = false): string =>
  `<div class="ui-seg">${items.map((t, i) => `<button type="button" data-act="${act}" data-v="${i}" aria-pressed="${i === on}"${off ? ' disabled' : ''}>${esc(t)}</button>`).join('')}</div>`;

export function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}.${String(Math.floor((ms % 1000) / 10)).padStart(2, '0')}`;
}

const fmtScore = (n: number): string => n.toLocaleString('en-US');

export function startView(m: UiModel): string {
  const s = m.stats;
  const line = s.lines > 0 ? `${fmtScore(s.lines)} ${s.lines === 1 ? 'row' : 'rows'} cleared, ${s.wins} won` : 'Fit the stones. Bury your friends in gravel.';
  return `
    <h1 class="logo">Stone<span>fall</span></h1>
    <p class="tag-line">Falling stones for up to eight, with bots when you are on your own.</p>
    <div class="menu">
      <button class="ui-btn ui-btn--primary ui-btn--lg" data-act="play"${m.net.status === 'closed' ? ' disabled' : ''}>Play</button>
      <button class="ui-btn" data-act="board">${ICON.board} Leaderboard</button>
      <button class="ui-btn" data-act="help">${ICON.help} How to play</button>
      <button class="ui-btn" data-act="settings">${ICON.gear} Settings</button>
      <button class="ui-btn" data-act="leave">${ICON.leave} Leave game</button>
    </div>
    <div class="stats-line">${esc(line)}</div>`;
}

function rosterRows(m: UiModel, st: StateMsg): string {
  const rows = st.members.map((p) => {
    const tags = [
      p.id === m.hostId ? 'Host' : '',
      p.id === m.you ? 'You' : '',
      p.bot ? `Bot ${C.BOT_NAMES_BY_LEVEL[p.level] ?? ''}` : '',
      p.away ? 'Away' : '',
    ].filter(Boolean).map((t) => `<span class="tagpill">${t}</span>`).join('');
    return `<li>${dot(p.slot)}<span class="nm">${esc(p.name)}</span>${tags}</li>`;
  });
  return `<ul class="roster">${rows.join('')}</ul>`;
}

function stepper(act: string, value: number, lo: number, hi: number, off: boolean): string {
  return `<div class="step"><button type="button" data-act="${act}" data-v="${value - 1}" aria-label="Fewer"${off || value <= lo ? ' disabled' : ''}>-</button><b>${value}</b><button type="button" data-act="${act}" data-v="${value + 1}" aria-label="More"${off || value >= hi ? ' disabled' : ''}>+</button></div>`;
}

function botsText(n: number): string {
  if (n === 0) return '';
  return `, ${n} bot${n > 1 ? 's' : ''}`;
}

export function lobbyView(m: UiModel): string {
  const st = m.st;
  if (!st) return '<h2>Connecting</h2><p class="sub">Joining the room.</p>';
  const cfg = st.settings;
  const host = m.isHost;
  const humans = st.members.filter((p) => !p.bot).length;
  const bots = st.members.filter((p) => p.bot).length;
  const reason = host ? (m.canStart ? '' : 'Versus needs two seats. Add a bot or wait for someone.') : 'The host starts the match.';
  const maxBots = (cfg.mode === C.MODE_COOP ? C.COOP_MAX : C.MAX_PLAYERS) - Math.min(humans, C.MAX_PLAYERS);
  return `
    <header class="row"><h2>Lobby</h2><span class="sub">${humans} here${botsText(bots)}</span></header>
    <div class="scroll" id="lobbyscroll">
      <section><h3>Mode</h3>${host ? seg('mode', C.MODE_NAMES, cfg.mode) : `<div class="ro"><b>${C.MODE_NAMES[cfg.mode]}</b></div>`}<p class="hint" style="margin-top:8px">${esc(C.MODE_BLURBS[cfg.mode])}</p></section>
      <section><h3>Players</h3>${rosterRows(m, st)}</section>
      <section><h3>Bots</h3>${host ? stepper('bots', cfg.bots, 0, Math.max(0, maxBots), false) : `<div class="ro"><b>${cfg.bots}</b> in the room</div>`}</section>
      <section><h3>Bot strength</h3>${seg('botlevel', C.BOT_NAMES_BY_LEVEL, cfg.botLevel, !host)}</section>
      ${cfg.mode === C.MODE_VERSUS ? `<section><h3>Rounds to win the match</h3>${seg('rounds', C.WIN_TARGETS.map(String), C.WIN_TARGETS.indexOf(cfg.rounds as 2 | 3 | 5), !host)}</section>` : ''}
    </div>
    <div class="more" id="more">Scroll for more</div>
    <div class="foot">
      <button class="ui-btn ui-btn--primary ui-btn--lg" data-act="start"${host && m.canStart ? '' : ' disabled'}>${host ? `Start ${esc(C.MODE_NAMES[cfg.mode])}` : `Waiting for the host (${esc(C.MODE_NAMES[cfg.mode])})`}</button>
      ${reason && host ? `<p class="hint">${esc(reason)}</p>` : ''}
      <div class="row2"><button class="ui-btn" data-act="menu">${ICON.home} Menu</button><button class="ui-btn" data-act="leave">${ICON.leave} Leave game</button></div>
    </div>`;
}

const RESULT_COLS: Record<number, string> = {
  [C.MODE_VERSUS]: '<th>Wins</th><th>Rows</th><th>Sent</th>',
  [C.MODE_RACE]: '<th>Rows</th><th>Time</th>',
  [C.MODE_TIMED]: '<th>Rows</th><th>Score</th>',
  [C.MODE_COOP]: '<th>Rows</th><th>Score</th>',
};

export function watchView(w: NonNullable<UiModel['watch']>): string {
  const off = w.many ? '' : ' disabled';
  return `<button class="ui-btn" data-act="wprev" aria-label="Watch the previous player"${off}>${ICON.left}</button>
    <div class="who"><b>Watching ${esc(w.name)}</b><span>${esc(w.line)}</span></div>
    <button class="ui-btn" data-act="wnext" aria-label="Watch the next player"${off}>${ICON.right}</button>`;
}

export interface WatchBox {
  innerHTML: string;
  querySelector(sel: string): unknown;
  querySelectorAll(sel: string): ArrayLike<{ disabled?: boolean; textContent: string | null }>;
}

// Builds the bar once and afterwards only changes text, so a focused arrow keeps its focus.
export function syncWatch(box: WatchBox, w: NonNullable<UiModel['watch']>): void {
  if (!box.querySelector('.who')) box.innerHTML = watchView(w);
  const arrows = Array.from(box.querySelectorAll('button'));
  for (const b of arrows) b.disabled = !w.many;
  const [name, line] = Array.from(box.querySelectorAll('.who b, .who span'));
  const title = `Watching ${w.name}`;
  if (name.textContent !== title) name.textContent = title;
  if (line.textContent !== w.line) line.textContent = w.line;
}

export function resultsView(m: UiModel): string {
  const st = m.st;
  if (!st) return '';
  const rows = ranking(st.mode, st.members);
  const champ = st.members.find((p) => p.slot === st.win);
  const head = resultHead(st, champ);
  const body = rows.map((p, i) => resultRow(m, st, p, i)).join('');
  const cols = RESULT_COLS[st.mode] ?? RESULT_COLS[C.MODE_TIMED];
  const host = m.isHost;
  return `<div class="ui-sheet" role="document">
    <header><h2>${head.title}</h2></header>
    <div class="body">${head.line}
      <table class="ui-table"><thead><tr><th>Player</th>${cols}</tr></thead><tbody>${body}</tbody></table>
      <p class="idle">${host ? `Back to the lobby in ${m.idleLeft}s` : 'Waiting for the host to pick what is next.'}</p>
    </div>
    <footer>
      <button class="ui-btn" data-act="hideresults">Look at the boards</button>
      ${host ? '<button class="ui-btn" data-act="tolobby">Lobby</button><button class="ui-btn ui-btn--primary" data-act="again">Play again</button>' : '<button class="ui-btn" data-act="leave">Leave game</button>'}
    </footer></div>`;
}

function resultHead(st: StateMsg, champ: Member | undefined): { title: string; line: string } {
  if (st.mode === C.MODE_COOP) return { title: 'The quarry held as long as it could', line: `<p class="crownline">${fmtScore(st.team.score)} points, ${st.team.lines} rows</p>` };
  if (!champ) return { title: 'No winner', line: '<p class="crownline">It ended level.</p>' };
  return { title: 'Match over', line: `<p class="crownline">${ICON.crown} ${esc(champ.name)} wins</p>` };
}

function resultRow(m: UiModel, st: StateMsg, p: Member, i: number): string {
  const cls = p.id === m.you ? 'me' : '';
  const champ = p.slot === st.win ? ' champ' : '';
  const name = `<td>${i + 1}. ${esc(p.name)}</td>`;
  if (st.mode === C.MODE_VERSUS) return `<tr class="${cls}${champ}">${name}<td>${p.wins}</td><td>${p.lines}</td><td>${p.sent}</td></tr>`;
  if (st.mode === C.MODE_RACE) return `<tr class="${cls}${champ}">${name}<td>${p.lines}</td><td>${p.lines >= C.RACE_LINES && p.fin > 0 ? formatMs(p.fin * 10) : '-'}</td></tr>`;
  return `<tr class="${cls}${champ}">${name}<td>${p.lines}</td><td>${fmtScore(p.score)}</td></tr>`;
}

const slider = (id: string, label: string, value: string, v: number, lo: number, hi: number, step: number): string =>
  `<div class="slider"><label for="${id}">${label}</label><output id="${id}-o">${value}</output><input type="range" id="${id}" min="${lo}" max="${hi}" step="${step}" value="${v}"></div>`;

export function settingsView(m: UiModel): string {
  const p = m.prefs;
  const keyRows = ACTIONS.map((a) => {
    const cell = (slot: number): string => {
      const waiting = m.rebind?.action === a && m.rebind.slot === slot;
      const code = m.keys[a][slot];
      return `<button type="button" class="ui-btn ui-btn--sm${waiting ? ' wait' : ''}" data-act="rebind" data-a="${a}" data-v="${slot}">${waiting ? 'Press a key' : code ? esc(keyName(code)) : '-'}</button>`;
    };
    return `<span class="lab">${ACTION_LABELS[a]}</span>${cell(0)}${cell(1)}`;
  }).join('');
  return `<div class="ui-sheet"><header><h2>Settings</h2><button class="ui-btn ui-btn--icon ui-btn--ghost" data-act="close" aria-label="Close">${ICON.close}</button></header>
    <div class="body">
      <section><h3>Sound</h3>${slider('sfx', 'Effects', `${Math.round(p.sfx * 100)}%`, Math.round(p.sfx * 100), 0, 100, 5)}${slider('music', 'Music', `${Math.round(p.music * 100)}%`, Math.round(p.music * 100), 0, 100, 5)}</section>
      <section><h3>Look</h3>${seg('theme', ['Auto', 'Dark', 'Light'], ['auto', 'dark', 'light'].indexOf(p.theme))}
        ${slider('shake', 'Screen shake', `${Math.round(p.shake * 100)}%`, Math.round(p.shake * 100), 0, 100, 10)}
        <label class="ui-toggle"><input type="checkbox" id="ghost"${p.ghost ? ' checked' : ''}><span>Show where the piece will land</span></label></section>
      <section><h3>Handling</h3>
        ${slider('das', 'Repeat delay', `${Math.round(p.das)} ms`, Math.round(p.das), 40, 300, 5)}
        ${slider('tdas', 'Touch repeat delay', `${Math.round(p.tdas)} ms`, Math.round(p.tdas), 80, 400, 10)}
        ${slider('arr', 'Repeat rate', p.arr === 0 ? 'Instant' : `${Math.round(p.arr)} ms`, Math.round(p.arr), 0, 80, 1)}
        ${slider('sdf', 'Soft drop speed', p.sdf >= 60 ? 'Max' : `x${Math.round(p.sdf)}`, Math.round(p.sdf), 5, 60, 1)}</section>
      ${m.touch && !m.keyboard ? '' : `<section><h3>Keys</h3><div class="keys">${keyRows}</div><p class="hint" style="margin-top:8px">Click a key, then press the new one. Escape cancels. A key used elsewhere is swapped.</p>${m.rebindNote ? `<p class="hint note">${esc(m.rebindNote)}</p>` : ''}</section>`}
    </div>
    <footer><button class="ui-btn" data-act="resetkeys">Reset keys</button><button class="ui-btn" data-act="leave">${ICON.leave} Leave game</button><button class="ui-btn ui-btn--primary" data-act="close">Done</button></footer></div>`;
}

const TOUCH_HELP = `<p><b>Buttons.</b> Arrows move, the down arrow is a soft drop, the double arrow drops at once, the two circular arrows turn left and right, the box is Hold and the crosshair is Aim, who your gravel goes to.</p>
  <p><b>On the quarry.</b> Drag to slide, pull down to drop slowly, flick down to drop at once, flick up to hold and tap to turn.</p>`;

// Touch comes first on a touch screen, and the keys only once a keyboard has been used.
function controlsHelp(m: UiModel, k: (a: (typeof ACTIONS)[number]) => string): string {
  const keys = `<p>Move ${k('left')} ${k('right')} - Soft drop ${k('soft')} - Hard drop ${k('hard')}<br>Turn right ${k('cw')} - Turn left ${k('ccw')} - Half turn ${k('flip')}<br>Hold ${k('hold')} - Change target ${k('target')}</p>`;
  if (m.touch) return `<section><h3>Controls</h3>${TOUCH_HELP}${m.keyboard ? `<h3>Keyboard</h3>${keys}` : ''}</section>`;
  return `<section><h3>Controls</h3>${keys}<p>On a touch screen use the buttons, or drag on the quarry to slide, pull down to drop slowly, flick down to drop at once, flick up to hold and tap to turn.</p></section>`;
}

export function helpView(m: UiModel): string {
  const k = (a: (typeof ACTIONS)[number]): string => m.keys[a].map((c) => `<kbd class="ui-kbd">${esc(keyName(c))}</kbd>`).join(' ');
  return `<div class="ui-sheet"><header><h2>How to play</h2><button class="ui-btn ui-btn--icon ui-btn--ghost" data-act="close" aria-label="Close">${ICON.close}</button></header>
    <div class="body">
      <p>Stones fall into a nine wide quarry. Turn and slide them so a row fills edge to edge, and it clears. Let the stack reach the top and you are out. A red frame and a Nearly full tag mean your stack is close to the top.</p>
      ${controlsHelp(m, k)}
      <section><h3>Modes</h3>
        <p><b>Versus.</b> Clear rows to send gravel to the others. Gravel lands when a stone locks without clearing. Clears cancel gravel waiting for you first. The bar beside your quarry and the Gravel note show how much is coming, who sent it and when it lands. After three minutes gravel rises under everyone. Tap a small quarry, or change target, to pick who gets it. Attackers sends it to whoever is aiming at you. Last one standing wins the round. Once you are out, the arrows beside the name follow another player, and Practice gives you a private quarry until the round ends. Nothing in it reaches the others.</p>
        <p><b>Co-op.</b> One wide quarry for the team, a lane each, shown by colour and name above the board. A gravel row rises on a clock, faster at higher levels, however fast you play.</p>
        <p><b>Race.</b> First to ${C.RACE_LINES} rows. Every board shows how many rows its player has left.</p>
        <p><b>Timed.</b> The best score in two minutes.</p></section>
      <section><h3>Sends</h3><p>Two rows send 1, three send 2, four send 4. A run of clears and back to back big clears add more, and a clean sweep adds six.</p></section>
    </div>
    <footer><button class="ui-btn ui-btn--primary" data-act="close">Got it</button></footer></div>`;
}

const TAB_NAMES = ['Race', 'Timed', 'Co-op', 'Versus'];

export function boardView(m: UiModel): string {
  const tab = m.board.tab;
  const rows = m.board.rows;
  let body = m.board.err ? '<p class="empty">The leaderboard is not available in this space.</p>' : '<p class="empty">Loading.</p>';
  if (rows && !m.board.err) body = boardTable(tab, rows);
  return `<div class="ui-sheet"><header><h2>Leaderboard</h2><button class="ui-btn ui-btn--icon ui-btn--ghost" data-act="close" aria-label="Close">${ICON.close}</button></header>
    <div class="body"><div class="tabs">${TAB_NAMES.map((t, i) => `<button type="button" data-act="boardtab" data-v="${i}" class="${i === tab ? 'on' : ''}">${t}</button>`).join('')}</div>${body}</div>
    <footer><button class="ui-btn ui-btn--primary" data-act="close">Close</button></footer></div>`;
}

function boardTable(tab: number, rows: BoardRow[]): string {
  const pick = (r: BoardRow): number => [r.best.race, r.best.timed, r.best.coop, r.best.wins][tab];
  const list = rows.filter((r) => pick(r) > 0).sort((a, b) => (tab === 0 ? pick(a) - pick(b) : pick(b) - pick(a))).slice(0, 10);
  if (list.length === 0) return `<p class="empty">${rows.length === 0 ? 'Nobody has a result yet.' : 'No results in this mode yet.'}</p>`;
  const label = ['Best time', 'Best score', 'Best team score', 'Match wins'][tab];
  const show = (r: BoardRow): string => {
    if (tab === 0) return formatMs(r.best.race);
    if (tab === 3) return `${r.best.wins} of ${r.best.matches}`;
    return fmtScore(pick(r));
  };
  return `<table class="ui-table"><thead><tr><th>Player</th><th>${label}</th></tr></thead><tbody>${list.map((r, i) => `<tr class="${r.mine ? 'me' : ''}"><td>${i + 1}. ${esc(r.name)}</td><td>${show(r)}</td></tr>`).join('')}</tbody></table>`;
}

export function confirmView(): string {
  return `<div class="ui-sheet"><h2>Leave this round?</h2><p>Your quarry stops while you are away, and you will not play the rest of this round.</p>
    <footer><button class="ui-btn" data-act="gomenu">${ICON.home} Menu</button><button class="ui-btn ui-btn--primary" data-act="close">Keep playing</button></footer></div>`;
}

export function closedView(m: UiModel): string {
  return `<div class="ui-sheet"><h2>Disconnected</h2><p>${esc(closedText(m.net.detail))}</p>
    <footer><button class="ui-btn ui-btn--primary" data-act="retry">Try again</button><button class="ui-btn" data-act="leave">${ICON.leave} Leave game</button></footer></div>`;
}

// Who leads the match, as a sentence to tack on; empty until someone has won a round.
export function standing(st: StateMsg): string {
  const seated = st.members.filter((p) => !p.late);
  if (st.mode !== C.MODE_VERSUS || !seated.some((p) => p.wins > 0)) return '';
  const order = [...seated].sort((a, b) => b.wins - a.wins || a.slot - b.slot);
  const shown = order.slice(0, 3).map((p) => `${p.name} ${p.wins}`).join(', ');
  return `. ${shown}${order.length > 3 ? ` and ${order.length - 3} more` : ''}.`;
}

// One line for the top of the screen, or empty.
export function bannerText(m: UiModel): { text: string; bad: boolean } {
  const st = m.st;
  if (m.net.status === 'reconnecting') return { text: 'Reconnecting. Your quarry keeps running.', bad: true };
  if (!st || m.screen !== 'play' || st.ph === PH_LOBBY || st.ph === PH_MATCH_END) return { text: '', bad: false };
  if (st.ph === 3) {
    const w = st.members.find((p) => p.slot === st.rw);
    return { text: `${w ? `${w.name} takes the round` : 'Nobody takes the round'}${standing(st)}`, bad: false };
  }
  if (m.watch || m.practicing) return { text: '', bad: false };
  if (m.me?.late) return { text: 'You join from the next round. Tap a small quarry to follow it.', bad: false };
  if (m.knocked) return { text: m.touch ? 'You are out. Tap a small quarry to follow it.' : 'You are out. Left and right follow a player.', bad: false };
  if (st.mode === C.MODE_VERSUS && st.ph === 2 && st.pt >= C.SUDDEN_AT) return { text: 'Sudden death. Gravel keeps rising.', bad: true };
  if (st.ph === 1 && st.mode === C.MODE_VERSUS) return { text: `Round ${st.rd}, first to ${st.settings.rounds}${standing(st)}`, bad: false };
  return { text: '', bad: false };
}
