// SPDX-License-Identifier: GPL-2.0-or-later
// @ts-check
import '../../../../web-shared/src/hostvisible.js';
import wasmZ from '../vendor/doom.wasm.z';
import wadZ from '../data/freedoom1-e1.wad.z';
import { createAudio } from './audio.js';
import { inflate } from './inflate.js';
import { createInput } from './input.js';
import { KEY } from './keys.js';
import { createPauseMenu } from './pausemenu.js';
import { createPrefsSync } from './prefsync.js';
import { leaveApp, openRelay } from './relay.js';
import { MISMATCH, createSaveStore } from './savestore.js';
import { createSession } from './session.js';
import { $, fillSelect, renderControls, renderLevels, renderSkills, say } from './startscreen.js';
import { FREEDOOM_LEVELS, SKILLS } from './text.js';
import { createVideo } from './video.js';
import { scanWad } from './wadscan.js';

const bytesOf = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const WAD_BYTES = typeof __WAD_BYTES__ === 'undefined' ? undefined : __WAD_BYTES__;
const WASM_BYTES = typeof __WASM_BYTES__ === 'undefined' ? undefined : __WASM_BYTES__;
const TOAST_GAP_MS = 30000;

const params = new URLSearchParams(location.hash.slice(1));
document.documentElement.dataset.theme = params.get('theme') === 'light' ? 'light' : 'dark';

let custom = null;
let prepared = null;
let mode = 'start';
let touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
let hiddenPaused = false;
let startEntry = null;
let manualSave = null;
let lastSaveToast = 0;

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

const relay = openRelay({
  hash: location.hash,
  host: location.host,
  on: {
    welcome: () => restoreFromRelay(),
    end: (sentence) => say($('start-status'), sentence, true),
  },
});
const saves = createSaveStore(relay);

function applyPrefs(p) {
  audio.set({ volume: p.volume, music: p.music, sfx: p.sfx, muted: p.muted });
  input.setSensitivity(p.sens);
}
const sync = createPrefsSync({ relay, apply: (p) => applyPrefs(p) });

const session = createSession({
  audio,
  video,
  saves,
  hooks: {
    level(episode, map) {
      if (custom) return;
      sync.change({ level: map, reached: Math.max(sync.prefs.reached, map) });
      refreshSaves();
    },
    autosaved(result) {
      if (result.ok || performance.now() - lastSaveToast < TOAST_GAP_MS) return;
      lastSaveToast = performance.now();
      toast(`Your progress was not kept: ${result.reason}`);
    },
    fatal: (dead, tail) => showFatal(dead, tail),
  },
});

const levels = () => (custom ? custom.levels : FREEDOOM_LEVELS);
const selected = { level: null };

function drawStart() {
  const list = levels();
  const p = sync.prefs;
  selected.level ??= list.find((l) => l.warp.at(-1) === p.level && !custom) ?? list[0];
  if (!list.includes(selected.level)) selected.level = list[0];
  renderSkills($('skills'), $('skill-name'), p.skill, (n) => {
    sync.change({ skill: n });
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

const ago = (at) => {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 90) return 'just now';
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};

/** Shows what can be picked up again: the start of the last level reached, and the save of your own. */
async function refreshSaves() {
  if (custom) return;
  const [start, manual] = await Promise.all([saves.readStart(), saves.describeManual()]);
  startEntry = start && !start.incompatible ? start : null;
  manualSave = manual && !manual.incompatible ? manual : null;
  $('continue').hidden = !startEntry;
  if (startEntry) $('continue').textContent = `Continue from ${startEntry.label}`;
  $('loadsave').hidden = !manualSave;
  if (manualSave) $('loadsave').textContent = `Load your save: ${manualSave.label}, ${ago(manualSave.at)}`;
  const old = start?.incompatible || manual?.incompatible;
  if (old && mode === 'start') say($('start-status'), MISMATCH, true);
}

async function restoreFromRelay() {
  await sync.connected();
  selected.level = null;
  drawStart();
  await refreshSaves();
}

/** Resolves true when a new game may replace the progress that Continue offers, asking when it would be lost. */
function mayReplaceProgress(episode, map) {
  const kept = startEntry;
  if (!kept || custom || kept.episode * 100 + kept.map < episode * 100 + map) return Promise.resolve(true);
  $('ask-text').textContent = `Continue is set to ${kept.label}. A new game from E${episode}M${map} would replace it.`;
  $('ask-yes').textContent = 'Start a new game';
  $('ask-no').textContent = `Keep ${kept.label}`;
  $('ask').hidden = false;
  $('ask-no').focus();
  return new Promise((resolve) => {
    const done = (answer) => {
      $('ask').hidden = true;
      $('ask-yes').onclick = null;
      $('ask-no').onclick = null;
      resolve(answer);
    };
    $('ask-yes').onclick = () => done(true);
    $('ask-no').onclick = () => done(false);
  });
}

function backToStart(sentence) {
  mode = 'start';
  $('stage').hidden = true;
  $('start').hidden = false;
  $('play').disabled = false;
  say($('start-status'), sentence, true);
}

/** `resume` is a level-start entry, `loadBytes` the bytes of a save of your own. Sound is already unlocked by the tap. */
async function begin({ warp, skill = sync.prefs.skill, resume = null, loadBytes = null }) {
  $('play').disabled = true;
  say($('start-status'), 'Starting');
  try {
    const data = await prepare();
    const bundled = !custom;
    $('start').hidden = true;
    $('stage').hidden = false;
    layout();
    const ok = await session.start({ createDoom: globalThis.createDoom, wasm: data.wasm, wad: custom ? custom.bytes : data.wad, file: custom ? custom.file : 'freedoom1.wad', warp, skill, bundled, load: loadBytes, resume, paused: document.hidden });
    $('play').disabled = false;
    if (!ok) return;
  } catch (e) {
    session.stop();
    backToStart(`The game could not start (${String(e?.message ?? e).slice(0, 120)}). Press Play to try again.`);
    return;
  }
  mode = 'play';
  applyPrefs(sync.prefs);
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
    document.body.style.setProperty('--pad', `${Math.round(Math.min((H - box.height) * 0.72, W * 0.4))}px`);
  } else {
    document.body.style.setProperty('--pad', `${Math.round(Math.min(H * 0.36, 150))}px`);
  }
}

function showFatal(dead, tail) {
  mode = 'start';
  input.releaseAll();
  input.unlock();
  $('fatal').hidden = false;
  $('fatal-text').textContent = dead.exit ? 'The game ended.' : `The game stopped: ${dead.reason}`;
  $('fatal-log').textContent = tail.join('\n');
}

const pauseMenu = createPauseMenu({
  getPrefs: () => sync.prefs,
  setPrefs: (next) => sync.change(next),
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

input.bindStick($('stick'), $('stick').firstElementChild);
for (const b of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-hold]'))) input.bindButton(b, { code: { fire: KEY.FIRE, use: KEY.USE, map: KEY.TAB }[b.dataset.hold] });
input.bindButton(document.querySelector('[data-tap=gun]'), { tap: () => session.engine?.weapon(1) });
input.bindButton($('menubtn'), { tap: openPause });
input.bindLook($('stage'));

document.addEventListener('keydown', (e) => {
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

// The tap that starts a game is the one that may turn sound on, so each handler does that before it waits for anything.
$('play').addEventListener('click', async () => {
  audio.start();
  const level = selected.level;
  if (!(await mayReplaceProgress(level.warp.length === 2 ? level.warp[0] : 1, level.warp.at(-1)))) return;
  await begin({ warp: level.warp });
});
$('continue').addEventListener('click', async () => {
  audio.start();
  say($('start-status'), 'Loading your progress');
  const entry = await saves.readStart();
  if (!entry || entry.incompatible) {
    say($('start-status'), entry?.incompatible ? MISMATCH : 'That progress could not be read.', true);
    return;
  }
  await begin({ warp: [entry.episode, entry.map], skill: entry.skill, resume: entry });
});
$('loadsave').addEventListener('click', async () => {
  audio.start();
  say($('start-status'), 'Loading your save');
  const found = await saves.readManual();
  if (!found || found.incompatible) {
    say($('start-status'), found?.incompatible ? MISMATCH : 'That save could not be read.', true);
    return;
  }
  const m = /^E(\d)M(\d)$/.exec(found.label);
  await begin({ warp: m ? [Number(m[1]), Number(m[2])] : [1, 1], loadBytes: found.bytes });
});
$('leave').addEventListener('click', leave);
$('leave2').addEventListener('click', leave);
$('pick').addEventListener('click', () => $('file').click());
$('unpick').addEventListener('click', () => {
  custom = null;
  selected.level = null;
  say($('start-status'), '');
  drawStart();
  refreshSaves();
});
$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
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
fillSelect($('np-skill'), SKILLS.map((label, i) => ({ value: i + 1, label: `${i + 1}: ${label}` })), sync.prefs.skill);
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

globalThis.__freedoom = { session, audio, input, mode: () => mode, prefs: () => sync.prefs, sync, relay, saves, layout };
