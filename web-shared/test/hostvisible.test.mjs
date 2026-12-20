import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followHost } from '../src/hostvisible.js';

function page({ framed = true } = {}) {
  class Doc extends EventTarget {
    get hidden() { return browser.hidden; }
    get visibilityState() { return browser.hidden ? 'hidden' : 'visible'; }
  }
  const browser = { hidden: false };
  const win = Object.assign(new EventTarget(), { document: new Doc(), Event });
  win.parent = framed ? {} : win;
  win.top = win.parent;
  win.self = win;
  const seen = [];
  win.document.addEventListener('visibilitychange', () => seen.push(win.document.hidden));
  followHost(win);
  const say = (data, source = win.parent, origin = 'https://chat.example') => win.dispatchEvent(Object.assign(new Event('message'), { data, source, origin }));
  return { win, browser, seen, say };
}

test('the app hides and shows a page, and the page hears it once each', () => {
  const p = page();
  p.say({ type: 'slimm:visible', visible: false });
  p.say({ type: 'slimm:visible', visible: false });
  assert.equal(p.win.document.hidden, true);
  assert.equal(p.win.document.visibilityState, 'hidden');
  p.say({ type: 'slimm:visible', visible: true });
  assert.equal(p.win.document.visibilityState, 'visible');
  assert.deepEqual(p.seen, [true, false]);
});

test('a tab in the background stays hidden whatever the app says', () => {
  const p = page();
  p.browser.hidden = true;
  p.say({ type: 'slimm:visible', visible: true });
  assert.equal(p.win.document.hidden, true);
  assert.deepEqual(p.seen, []);
});

test('only the app above the page is believed, and only in its own words', () => {
  const p = page();
  p.say({ type: 'slimm:visible', visible: false }, {});
  p.say({ type: 'slimm:visible', visible: 'no' });
  p.say('slimm:visible');
  p.say(null);
  p.say({ type: 'slimm:visible', visible: false }, p.win.parent, 'null');
  assert.equal(p.win.document.hidden, false);
  const alone = page({ framed: false });
  alone.say({ type: 'slimm:visible', visible: false });
  assert.equal(alone.win.document.hidden, false);
});
