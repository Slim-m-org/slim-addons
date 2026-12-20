// SPDX-License-Identifier: GPL-2.0-or-later
// Reads the page's own code: a rule about order that no unit of it can show.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const code = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');

/** The body of the click handler of one button. */
function handler(id) {
  const at = code.indexOf(`$('${id}').addEventListener('click'`);
  assert.ok(at >= 0, `no click handler for ${id}`);
  const next = code.indexOf('addEventListener', at + 40);
  return code.slice(at, next < 0 ? undefined : next);
}

test('each button that starts a game turns sound on before it waits for anything, so Safari allows it', () => {
  for (const id of ['play', 'continue', 'loadsave']) {
    const body = handler(id);
    const start = body.indexOf('audio.start()');
    const wait = body.indexOf('await');
    assert.ok(start >= 0, `${id} never starts the sound`);
    assert.ok(start < wait, `${id} waits before it starts the sound`);
  }
});

test('Play waits for the saved progress to be read before it decides whether to ask', () => {
  const body = handler('play');
  assert.ok(body.indexOf('progress.settled(') >= 0 && body.indexOf('progress.settled(') < body.indexOf('mayReplaceProgress('));
});

test('Escape answers a question that is up before it does anything else', () => {
  const at = code.indexOf("addEventListener('keydown'");
  const body = code.slice(at, code.indexOf('});', at));
  assert.ok(body.indexOf('ask.cancel()') >= 0 && body.indexOf('ask.cancel()') < body.indexOf('closePause()'));
});

test('whether the tab is hidden is asked when the engine is up, not once before it loads', () => {
  assert.match(code, /hidden: \(\) => document\.hidden/);
  assert.doesNotMatch(code, /paused: document\.hidden/);
});

test('a game that stops closes the pause sheet and any question over it', () => {
  const at = code.indexOf('function showFatal');
  const body = code.slice(at, code.indexOf('\n}\n', at));
  assert.ok(body.includes('pauseMenu.close()') && body.includes('ask.cancel()'));
});
