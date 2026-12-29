// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
import '../../../../web-shared/src/hostvisible.js';
import { leaveApp } from '../../../../web-shared/src/leave.js';
import wasmZ from '../vendor/doom.wasm.z';
import wadZ from '../data/freedoom1-e1.wad.z';
import { createAudio } from './audio.js';
import { inflate } from './inflate.js';
import { createInput } from './input.js';
import { KEY } from './keys.js';
import { createPauseMenu } from './pausemenu.js';
import { startWhatsNew } from '../../../../web-shared/src/whatsnew.ts';
import { createAsk } from './progressask.js';
import { announceEnd, createFailureNotice, createProgress } from './progress.js';
import { NOT_SAVED, createSettingsSync } from '../../../../web-shared/src/settingssync.ts';
import { DEFAULTS, readPrefs } from './prefs.js';
import { openRelay } from './relay.js';
import { MISMATCH, createSaveStore } from './savestore.js';
import { ago } from './slotinfo.js';
import { createSession } from './session.js';
import { $, fillSelect, renderControls, renderLevels, renderSkills, say } from './startscreen.js';
import { FREEDOOM_LEVELS, SKILLS } from './text.js';
import { createVideo } from './video.js';
import { readPickedWad, scanWad } from './wadscan.js';

const bytesOf = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const WAD_BYTES = typeof __WAD_BYTES__ === 'undefined' ? undefined : __WAD_BYTES__;
const WASM_BYTES = typeof __WASM_BYTES__ === 'undefined' ? undefined : __WASM_BYTES__;

const params = new URLSearchParams(location.hash.slice(1));
document.documentElement.dataset.theme = params.get('theme') === 'light' ? 'light' : 'dark';

let custom = null;
let prepared = null;
let mode = 'start';
// True from the tap on Play, Continue or Load until the game is running, however long the waits in between are.
let launching = false;
let touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
let hiddenPaused = false;

const audio = createAudio();
const video = createVideo($('view'));
const toastEl = $('toast');
/** @type {any} */
let toastTimer = 0;
const toast = (text) => {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), Math.max(2600, text.length * 60));
};

/** @type {() => void} */
let firstReadDone = () => {};
/** Resolves when the saved progress has been read on the first connection, or the connection is given up. */
const firstRead = new Promise((resolve) => {
  firstReadDone = () => resolve(undefined);
});

const relay = openRelay({
  hash: location.hash,
  host: location.host,
  on: {
    welcome: () => restoreFromRelay().finally(firstReadDone),
    end: (sentence) => (firstReadDone(), announceEnd({ mode, say: (t) => say($('start-status'), t, true), toast }, sentence)),
  },
});
const saves = createSaveStore(relay);
const failed = (a) => {
  if (a.error || a.ok === false) throw new Error('store unavailable');
};
const UPDATE_TRIES = 3;
const seenStore = {
  get: async (key) => {
    const a = await relay.storeRead(key);
    failed(a);
    return { value: a.d };
  },
  // Writes only if nothing has written since the read, like the store helper's update.
  update: async (key, change) => {
    for (let tries = 1; ; tries++) {
      const a = await relay.storeRead(key);
      failed(a);
      const value = change(a.d);
      const w = await relay.storeWrite(key, value, a.ver);
      if (w.ok) return value;
      if (w.error !== 'changed' || tries === UPDATE_TRIES) throw new Error('store unavailable');
    }
  },
};
startWhatsNew({ store: () => (relay.storeLimits ? seenStore : null), atMenu: () => mode === 'start' && !$('start').hidden && !launching });
const progress = createProgress({ saves, ready: firstRead });
if (!relay.available) firstReadDone();
const ask = createAsk({ root: $('ask'), text: $('ask-text'), yes: $('ask-yes'), no: $('ask-no') });
const failureNotice = createFailureNotice({ toast });

function applyPrefs(p) {
  audio.set({ volume: p.volume, music: p.music, sfx: p.sfx, muted: p.muted });
  input.setSensitivity(p.sens);
}
const sync = createSettingsSync({
  storage: {
    load: (done) => relay.loadState().then((r) => done({ ok: r.ok, value: r.d })),
    save: (value, done) => relay.save(value).then(done),
  },
  start: DEFAULTS,
  clean: readPrefs,
  onlyUp: ['reached'],
  apply: (p) => applyPrefs(p),
  refused: () => toast(NOT_SAVED),
});

function changePrefs(patch) {
  sync.change(patch);
  applyPrefs(sync.value);
}

const session = createSession({
  audio,
  video,
  saves,
  hooks: {
    level(episode, map) {
      if (custom) return;
      changePrefs({ level: map, reached: Math.max(sync.value.reached, map) });
    },
    autosaved(result, entry) {
      if (!result.ok) {
        failureNotice(result);
        return;
      }
      progress.adopt(entry);
      paintSaves();
    },
    fatal: (dead, tail) => showFatal(dead, tail),
  },
});

const levels = () => (custom ? custom.levels : FREEDOOM_LEVELS);
const selected = { level: null };

function drawStart() {
  const list = levels();
  const p = sync.value;
  selected.level ??= list.find((l) => l.warp.at(-1) === p.level && !custom) ?? list[0];
  if (!list.includes(selected.level)) selected.level = list[0];
  renderSkills($('skills'), $('skill-name'), p.skill, (n) => {
    changePrefs({ skill: n });
    drawStart();
  });
  renderLevels($('levels'), list, selected.level.name, (l) => {
    selected.level = l;
    drawStart();
  });
  $('levels-title').textContent = custom ? `Level, from ${custom.name}` : 'Level';
  $('unpick').hidden = !custom;
}

function prepare() {
  prepared ??= (async () => ({ wasm: await inflate(bytesOf(wasmZ), WASM_BYTES), wad: await inflate(bytesOf(wadZ), WAD_BYTES) }))();
  prepared.catch(() => {
    prepared = null;
  });
  return prepared;
}

function paintSaves() {
  const { entry, manual } = progress;
  $('continue').hidden = !entry;
  if (entry) $('continue').textContent = `Continue from ${entry.label}`;
  $('loadsave').hidden = !manual;
  if (manual) $('loadsave').textContent = `Load your save: ${manual.label}, ${ago(manual.at)}`;
}

/** Shows what can be picked up again: the start of the last level reached, and the save of your own. */
async function refreshSaves() {
  if (custom) return;
  const { start, save } = await progress.refresh();
  paintSaves();
  if ((start?.incompatible || save?.incompatible) && mode === 'start') say($('start-status'), MISMATCH, true);
}

async function restoreFromRelay() {
  const flushed = await saves.flushUnsent();
  if (flushed?.ok) progress.adopt(flushed.entry);
  if (flushed?.kept) toast(`Your progress was not kept: ${flushed.reason}`);
  await sync.connected();
  selected.level = null;
  drawStart();
  await refreshSaves();
}

/** Resolves true when a new game may replace the progress that Continue offers, asking when it would be lost. */
function mayReplaceProgress(episode, map) {
  const kept = progress.entry;
  if (!kept || custom || kept.episode * 100 + kept.map < episode * 100 + map) return Promise.resolve(true);
  return ask.confirm(`Continue is set to ${kept.label}. A new game from E${episode}M${map} would replace it.`, 'Start a new game', `Keep ${kept.label}`);
}

function backToStart(sentence) {
  mode = 'start';
  $('stage').hidden = true;
  $('start').hidden = false;
  $('play').disabled = false;
  say($('start-status'), sentence, true);
}

/** `resume` is a level-start entry, `loadBytes` the bytes of a save of your own. Sound is already unlocked by the tap. */
async function begin({ warp, skill = sync.value.skill, resume = null, loadBytes = null }) {
  $('play').disabled = true;
  saves.guardStored(!progress.known && !resume);
  say($('start-status'), 'Starting');
  try {
    const data = await prepare();
    const bundled = !custom;
    $('start').hidden = true;
    $('stage').hidden = false;
    layout();
    const ok = await session.start({ createDoom: globalThis.createDoom, wasm: data.wasm, wad: custom ? custom.bytes : data.wad, file: custom ? custom.file : 'freedoom1.wad', warp, skill, bundled, load: loadBytes, resume, hidden: () => document.hidden });
    $('play').disabled = false;
    if (!ok) return;
  } catch (e) {
    session.stop();
    backToStart(`The game could not start (${String(e?.message ?? e).slice(0, 120)}). Press Play to try again.`);
    return;
  }
  mode = 'play';
  applyPrefs(sync.value);
  if (document.hidden) {
    hiddenPaused = true;
    audio.pause();
    return;
  }
  if (!touch) input.lock();
  hint(touch ? 'Stick to move, drag to turn' : 'Click the picture to capture the mouse');
}

function hint(text) {
  const el = $('hint');
  el.textContent = text;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 4000);
}

function layout() {
  const W = innerWidth;
  const H = innerHeight;
  const portrait = touch && H > W * 1.05;
  document.body.classList.toggle('portrait', portrait);
  $('touch').hidden = !touch;
  const reserve = portrait ? Math.min(Math.round(H * 0.42), 300) : 0;
  const box = video.resize(W, H - reserve, devicePixelRatio || 1);
  if (portrait) {
    document.body.style.setProperty('--panel-h', `${H - box.height}px`);
  }
}

function showFatal(dead, tail) {
  mode = 'start';
  pauseMenu.close();
  ask.cancel();
  input.releaseAll();
  input.unlock();
  $('fatal').hidden = false;
  $('fatal-text').textContent = dead.exit ? 'The game ended.' : `The game stopped: ${dead.reason}`;
  $('fatal-log').textContent = tail.join('\n');
}

const pauseMenu = createPauseMenu({
  getPrefs: () => sync.value,
  setPrefs: (next) => changePrefs(next),
  levels,
  saves,
  session,
  isCustom: () => Boolean(custom),
  toast,
  onClose: () => closePause(),
  leave: () => leave(),
  touch: () => touch,
  sendMenuKey: () => engineMenuKey(),
  mayReplaceProgress,
  askConfirm: (question, yes, no) => ask.confirm(question, yes, no),
  onSaved: () => refreshSaves(),
});

function openPause() {
  if (mode !== 'play') return;
  if (session.engine?.state('menu')) {
    engineMenuKey();
    return;
  }
  mode = 'pause';
  session.pause();
  input.releaseAll();
  input.unlock();
  audio.pause();
  pauseMenu.open();
}

function closePause() {
  if (mode !== 'pause') return;
  pauseMenu.close();
  mode = 'play';
  audio.resume();
  session.resume();
  if (!touch) input.lock();
}

function engineMenuKey() {
  session.engine.key(true, KEY.ESCAPE);
  setTimeout(() => session.engine?.key(false, KEY.ESCAPE), 90);
}

function leave() {
  leaveApp(() => {
    $('leave-note').hidden = false;
    $('leave-note').textContent = 'Use the back button at the top left.';
    toast('Use the back button at the top left');
  });
}

const input = createInput({
  canvas: $('view'),
  stage: $('stage'),
  game: {
    send: (down, code) => session.engine?.key(down, code),
    turn: (steps) => session.engine?.mouse(steps),
    weapon: (dir) => session.engine?.weapon(dir),
    playing: () => mode === 'play' && session.running,
  },
  ui: { pause: openPause, locked: () => {} },
});

input.addPad($('touch'));
// Opened as the finger lands, so the click that follows its lift would press whatever the menu put there.
$('menubtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  openPause();
});

document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && ask.cancel()) return;
  if (e.code === 'Escape' && mode === 'pause' && performance.now() - pauseMenu.openedAt > 300) closePause();
});
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && !touch) {
    touch = true;
    if (mode !== 'start') layout();
  }
}, { capture: true });
addEventListener('resize', () => mode !== 'start' && layout());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    relay.send({ t: 'yield' });
    if (mode === 'play') {
      hiddenPaused = true;
      session.pause();
      input.releaseAll();
      audio.pause();
    }
  } else {
    relay.send({ t: 'yield', off: true });
    if (hiddenPaused) {
      hiddenPaused = false;
      if (mode === 'play') {
        audio.resume();
        session.resume();
      }
    }
  }
});

/** Runs one way of starting a game at a time, so a second tap cannot start another over the first. */
async function starting(run) {
  const buttons = [$('play'), $('continue'), $('loadsave')];
  for (const b of buttons) b.disabled = true;
  launching = true;
  try {
    await run();
  } finally {
    launching = false;
    for (const b of buttons) b.disabled = false;
  }
}

// The tap that starts a game is the one that may turn sound on, so each handler does that before it waits for anything.
$('play').addEventListener('click', () => starting(async () => {
  audio.start();
  const level = selected.level;
  say($('start-status'), 'Checking your saved progress');
  await progress.settled();
  say($('start-status'), '');
  if (!(await mayReplaceProgress(level.warp.length === 2 ? level.warp[0] : 1, level.warp.at(-1)))) return;
  await begin({ warp: level.warp });
}));
$('continue').addEventListener('click', () => starting(async () => {
  audio.start();
  say($('start-status'), 'Loading your progress');
  const entry = await saves.readStart();
  if (!entry || entry.incompatible || entry.unknown) {
    say($('start-status'), entry?.incompatible ? MISMATCH : entry?.unknown ? 'The server did not answer, so your progress could not be read. Press Continue to try again.' : 'That progress could not be read.', true);
    return;
  }
  await begin({ warp: [entry.episode, entry.map], skill: entry.skill, resume: entry });
}));
$('loadsave').addEventListener('click', () => starting(async () => {
  audio.start();
  say($('start-status'), 'Loading your save');
  const found = await saves.readManual();
  if (!found || found.incompatible || found.unknown) {
    say($('start-status'), found?.incompatible ? MISMATCH : found?.unknown ? 'The server did not answer, so your save could not be read. Press Load again to try.' : 'That save could not be read.', true);
    return;
  }
  const m = /^E(\d)M(\d)$/.exec(found.label);
  await begin({ warp: m ? [Number(m[1]), Number(m[2])] : [1, 1], loadBytes: found.bytes });
}));
$('leave').addEventListener('click', leave);
$('leave2').addEventListener('click', leave);
$('pick').addEventListener('click', () => $('file').click());
$('unpick').addEventListener('click', () => {
  custom = null;
  selected.level = null;
  say($('start-status'), '');
  drawStart();
  void refreshSaves();
});
$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  const picked = await readPickedWad(file);
  if (!picked.ok) {
    say($('start-status'), picked.reason, true);
    return;
  }
  const bytes = picked.bytes;
  const found = scanWad(bytes);
  if (!found.ok) {
    say($('start-status'), found.reason, true);
    return;
  }
  custom = { bytes, file: found.file, levels: found.levels.map((l) => ({ ...l, title: '' })), name: file.name };
  selected.level = null;
  $('continue').hidden = true;
  $('loadsave').hidden = true;
  say($('start-status'), `${file.name}: ${found.kind}, ${found.levels.length} levels. It is kept in memory only.`);
  drawStart();
});
$('fatal-back').addEventListener('click', () => {
  $('fatal').hidden = true;
  $('stage').hidden = true;
  $('start').hidden = false;
  $('play').disabled = false;
  session.stop();
  say($('start-status'), '');
});

renderControls($('controls'));
fillSelect($('np-skill'), SKILLS.map((label, i) => ({ value: i + 1, label: `${i + 1}: ${label}` })), sync.value.skill);
drawStart();
prepare().then(() => {
  $('play').disabled = false;
  $('play').textContent = 'Play';
  say($('start-status'), relay.available ? '' : 'Not connected to a server: saves and settings will not be kept.');
}, () => {
  $('play').textContent = 'Play';
  $('play').disabled = false;
  say($('start-status'), 'The game data could not be unpacked. Press Play to try again.', true);
});

globalThis.__freedoom = { session, audio, input, mode: () => mode, prefs: () => sync.value, sync, relay, saves, layout };
