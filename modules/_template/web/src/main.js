/**
 * The example page: a reaction test. Your own history is private, your best time is shared, and the
 * board lists everyone's best whether or not they are here. Replace all of it with your app.
 */
import { connect } from './connect.js';
import { SLIM_UI_CSS } from '../../../../web-shared/src/slim-ui.css.js';
import { createStore } from '../../../../web-shared/src/store.js';

document.head.insertAdjacentHTML('afterbegin', '<style></style>');
document.head.firstElementChild.textContent = SLIM_UI_CSS;

const $ = (id) => document.getElementById(id);
const pad = $('pad');
const HISTORY = 20;

// The app says which theme it is in; the page follows that and not the device.
const theme = new URLSearchParams(location.hash.slice(1)).get('theme');
document.documentElement.style.colorScheme = theme === 'light' ? 'light' : 'dark';

let goAt = 0;
let timer = null;

const store = createStore((frame) => send(frame));
const send = connect({
  onFrame(frame) {
    if (store.receive(frame)) return;
    if (frame.t === 'welcome') start().catch(explain);
  },
  onDrop() {
    store.closed();
    say('Reconnecting');
  },
  onEnd(why) {
    clearTimeout(timer);
    pad.disabled = true;
    $('pad-text').textContent = why;
  },
});

function say(text) {
  $('note').textContent = text;
}

async function start() {
  pad.disabled = false;
  say(store.limits ? '' : 'This server cannot keep scores yet, so nothing is saved.');
  if (!store.limits) return;
  await Promise.all([showHistory(), showBoard()]);
}

function explain(error) {
  say(error.code === 'busy' ? 'Too quick, that one was not saved.' : 'That could not be saved or loaded.');
}

function set(mode, text) {
  pad.dataset.mode = mode;
  $('pad-text').textContent = text;
}

function press() {
  if (pad.dataset.mode === 'wait') {
    clearTimeout(timer);
    set('idle', 'Too early. Press to try again.');
  } else if (pad.dataset.mode === 'go') {
    const ms = Math.round(performance.now() - goAt);
    set('idle', `${ms} ms. Press to go again.`);
    if (store.limits) keep(ms).catch(explain);
  } else {
    set('wait', 'Wait for green');
    timer = setTimeout(() => {
      goAt = performance.now();
      set('go', 'Press now');
    }, 1000 + Math.random() * 2500);
  }
}

async function keep(ms) {
  await store.update('history', (old) => [ms, ...times(old)].slice(0, HISTORY));
  if (store.limits.shared) {
    await store.shared.update('best', (old) => Math.min(ms, isTime(old) ? old : Infinity));
  }
  await Promise.all([showHistory(), showBoard()]);
}

const isTime = (v) => Number.isFinite(v) && v > 0;
const times = (v) => (Array.isArray(v) ? v.filter(isTime) : []);

async function showHistory() {
  const { value } = await store.get('history');
  const held = times(value);
  $('history').textContent = held.length ? held.join(', ') : 'Nothing yet';
}

async function showBoard() {
  if (!store.limits.shared) return;
  const everyone = (await store.shared.list({ key: 'best' })).filter((e) => isTime(e.value));
  everyone.sort((a, b) => a.value - b.value);
  // textContent only: names and values here were written by other people.
  $('board').replaceChildren(
    ...everyone.slice(0, 10).map((e) => {
      const row = document.createElement('li');
      const name = document.createElement('span');
      const time = document.createElement('span');
      name.textContent = e.mine ? `${e.name} (you)` : e.name;
      time.textContent = `${e.value} ms`;
      row.append(name, time);
      return row;
    }),
  );
  $('empty').hidden = everyone.length > 0;
}

pad.addEventListener('click', press);
