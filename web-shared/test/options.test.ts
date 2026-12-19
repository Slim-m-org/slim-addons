import assert from 'node:assert/strict';
import test from 'node:test';
import { Net, friendlyBye, parsePeer, rawBye, utf16Length, utf8Length, type NetConfig } from '../src/net.ts';

const BASE: NetConfig = { maxFrame: 4096, sendBudgetPerSec: 45, clipName: (name, max) => name.slice(0, max) };

test('a member id over 128 characters is dropped, or cut when the game asks', () => {
  const long = { id: 'a', name: 'Ada', member: 'm'.repeat(129) };
  assert.ok(parsePeer(long, BASE)?.member === undefined);
  assert.ok(parsePeer(long, { ...BASE, cutLongMember: true })?.member === 'm'.repeat(128));
  assert.ok(parsePeer({ ...long, member: 'm'.repeat(128) }, BASE)?.member === 'm'.repeat(128));
  assert.ok(parsePeer({ ...long, member: '' }, { ...BASE, cutLongMember: true })?.member === undefined);
});

test('a peer without a member has no member key', () => {
  assert.ok(!('member' in parsePeer({ id: 'a', name: 'Ada' }, BASE)!));
});

test('names go through the game clip and ids over 64 characters are refused', () => {
  const peer = parsePeer({ id: 'a', name: 'n'.repeat(100) }, { ...BASE, clipName: () => 'clipped' });
  assert.ok(peer?.name === 'clipped');
  assert.ok(parsePeer({ id: 'a'.repeat(65), name: 'x' }, BASE) === null);
  assert.ok(parsePeer({ id: 'a', name: 7 }, BASE)?.name === 'Player');
});

test('the two measures disagree on a wide character, which is why a game picks one', () => {
  assert.ok(utf8Length('\u00e9') === 2);
  assert.ok(utf16Length('\u00e9') === 1);
});

test('bye reasons are cut to 32 characters, and a friendly game words the known ones', () => {
  assert.ok(rawBye('x'.repeat(40)) === 'x'.repeat(32));
  assert.ok(rawBye(7) === 'going_away');
  assert.match(friendlyBye('room_full'), /full/);
  assert.ok(friendlyBye('odd') === 'Disconnected (odd).');
  assert.ok(friendlyBye(undefined) === 'The table closed. Press Play to start again.');
});

test('a kick closes the socket and the net starts to reconnect', () => {
  const closed: string[] = [];
  const sockets: Array<{ onopen: (() => void) | null; onmessage: ((e: { data: unknown }) => void) | null; onclose: (() => void) | null; onerror: (() => void) | null; send(): void; close(): void }> = [];
  const net = new Net('ws://x', 't', {
    onWelcome: () => undefined, onJoin: () => undefined, onLeave: () => undefined, onHost: () => undefined, onMsg: () => undefined,
    onStatus: (s) => closed.push(s),
  }, () => {
    const ws: (typeof sockets)[number] = { onopen: null, onmessage: null, onclose: null, onerror: null, send: () => undefined, close() { this.onclose?.(); } };
    sockets.push(ws);
    return ws;
  }, () => 0, BASE);
  net.connect();
  sockets[0].onmessage?.({ data: JSON.stringify({ t: 'welcome', v: 1, you: 'me', host: 'me', peers: [], resume: 'R' }) });
  net.kick();
  assert.deepEqual(closed, ['online', 'reconnecting']);
  net.close();
});
