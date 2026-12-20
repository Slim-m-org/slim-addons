// SPDX-License-Identifier: GPL-2.0-or-later
import wasmZ from '../vendor/doom.wasm.z';
import wadZ from '../data/freedoom1-e1.wad.z';
import { createAudio } from './audio.js';
import { inflate } from './inflate.js';
import { createInput } from './input.js';
import { KEY } from './keys.js';
import { DEFAULTS, readPrefs } from './prefs.js';
import { leaveApp, openRelay } from './relay.js';
import { createSaveStore } from './savestore.js';
import { createSession } from './session.js';
import { $, fillSelect, renderControls, renderLevels, renderSkills, say } from './startscreen.js';
import { FREEDOOM_LEVELS, SKILLS } from './text.js';
import { createVideo } from './video.js';
import { scanWad } from './wadscan.js';
import { createPauseMenu } from './pausemenu.js';

const WAD_BYTES = 8974341;
const bytesOf = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

const params = new URLSearchParams(location.hash.slice(1));
document.documentElement.dataset.theme = params.get('theme') === 'light' ? 'light' : 'dark';

let prefs = { ...DEFAULTS };
let custom = null;
let prepared = null;
let mode = 'start';
let touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
let hiddenPaused = false;
let saveTimer = 0;

const audio = createAudio();
const video = createVideo($('view'));
const toastEl = $('toast');
let toastTimer = 0;
const toast = (text) => {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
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

const session = createSession({
  audio,
  video,
  saves,
  hooks: {
    level(episode, map) {
      if (custom) return;
      prefs.level = map;
      prefs.reached = Math.max(prefs.reached, map);
      persist();
    },
    fatal: (dead, tail) => showFatal(dead, tail),
  },
});

const levels = () => (custom ? custom.levels : FREEDOOM_LEVELS);
const selected = { level: null };

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => relay.save(prefs), 800);
}

function applyPrefs() {
  audio.set({ volume: prefs.volume, music: prefs.music, sfx: prefs.sfx, muted: prefs.muted });
  input.setSensitivity(prefs.sens);
}

function drawStart() {
  const list = levels();
  selected.level ??= list.find((l) => l.warp.at(-1) === prefs.level && !custom) ?? list[0];
  if (!list.includes(selected.level)) selected.level = list[0];
  renderSkills($('skills'), $('skill-name'), prefs.skill, (n) => {
    prefs.skill = n;
    persist();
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
  prepared ??= (async () => ({ wasm: await inflate(bytesOf(wasmZ)), wad: await inflate(bytesOf(wadZ), WAD_BYTES) }))();
  return prepared;
}

async function restoreFromRelay() {
  const saved = await relay.load();
  if (saved) {
    prefs = readPrefs(saved);
    applyPrefs();
    selected.level = null;
    drawStart();
  }
  const auto = await saves.describe(0);
  if (auto && !custom) {
    $('continue').hidden = false;
    $('continue').textContent = `Continue from ${auto.label}`;
  }
}

async function begin({ warp, loadBytes = null }) {
  audio.start();
  $('play').disabled = true;
  say($('start-status'), 'Starting');
  const data = await prepare();
  const bundled = !custom;
  const file = custom ? custom.file : 'freedoom1.wad';
  $('start').hidden = true;
  $('stage').hidden = false;
  layout();
  const ok = await session.start({ createDoom: globalThis.createDoom, wasm: data.wasm, wad: custom ? custom.bytes : data.wad, file, warp, skill: prefs.skill, bundled, load: loadBytes });
  $('play').disabled = false;
  if (!ok) return;
  mode = 'play';
  applyPrefs();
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
  getPrefs: () => prefs,
  setPrefs(next) {
    prefs = { ...prefs, ...next };
    applyPrefs();
    persist();
  },
  levels,
  saves,
  session,
  isCustom: () => Boolean(custom),
  toast,
  onClose: () => closePause(),
  leave: () => leave(),
  touch: () => touch,
  sendMenuKey: () => engineMenuKey(),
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
for (const b of document.querySelectorAll('[data-hold]')) input.bindButton(b, { code: { fire: KEY.FIRE, use: KEY.USE, map: KEY.TAB }[b.dataset.hold] });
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

$('play').addEventListener('click', () => begin({ warp: selected.level.warp }));
$('continue').addEventListener('click', async () => {
  say($('start-status'), 'Loading your save');
  const found = await saves.read(0);
  if (!found) {
    say($('start-status'), 'That save could not be read.', true);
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
  say($('start-status'), `${file.name}: ${found.kind}, ${found.levels.length} levels. It is kept in memory only.`);
  drawStart();
});
$('fatal-back').addEventListener('click', () => {
  $('fatal').hidden = true;
  $('stage').hidden = true;
  $('start').hidden = false;
  session.stop();
  say($('start-status'), '');
});

renderControls($('controls'));
fillSelect($('np-skill'), SKILLS.map((label, i) => ({ value: i + 1, label: `${i + 1}: ${label}` })), prefs.skill);
drawStart();
prepare().then(() => {
  $('play').disabled = false;
  $('play').textContent = 'Play';
  say($('start-status'), relay.available ? '' : 'Not connected to a server: saves and settings will not be kept.');
}, () => say($('start-status'), 'The game data could not be unpacked.', true));

globalThis.__freedoom = { session, audio, input, mode: () => mode, prefs: () => prefs, relay, layout };
