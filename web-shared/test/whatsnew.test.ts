import assert from 'node:assert/strict';
import test from 'node:test';
import { decide, type WhatsNewData } from '../src/whatsnew.ts';
import { WHATS_NEW_VERSIONS, whatsNewData, whatsNewDefine } from '../build/whatsnew.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const data: WhatsNewData = {
  version: '0.3.0',
  entries: [
    { version: '0.3.0', changes: ['new'] },
    { version: '0.2.0', changes: ['older'] },
    { version: '0.1.0', changes: ['oldest'] },
  ],
};

test('a first visit stores the version and shows nothing', () => {
  assert.deepEqual(decide(null, data), { act: 'record' });
});

test('the same version shows nothing', () => {
  assert.deepEqual(decide('0.3.0', data), { act: 'none' });
});

test('a new version shows the entries newer than the stored one', () => {
  assert.deepEqual(decide('0.2.0', data), { act: 'show', entries: [data.entries[0]] });
  assert.deepEqual(decide('0.1.0', data), { act: 'show', entries: data.entries.slice(0, 2) });
});

test('a stored version the changelog no longer lists shows only the current entry', () => {
  assert.deepEqual(decide('0.0.1', data), { act: 'show', entries: [data.entries[0]] });
});

test('a version without a changelog entry is recorded, not shown', () => {
  const bare = { version: '0.4.0', entries: data.entries };
  assert.deepEqual(decide('0.3.0', bare), { act: 'record' });
});

test('an unavailable store or no data shows nothing', () => {
  assert.deepEqual(decide(undefined, data), { act: 'none' });
  assert.deepEqual(decide('0.2.0', null), { act: 'none' });
});

test('a stored value that is not a version counts as a first visit', () => {
  assert.deepEqual(decide(7, data), { act: 'record' });
});

test('the build keeps the newest three versions and drops empty ones', () => {
  const m = { version: '5', changelog: ['5', '4', '3', '2', '1'].map((v) => ({ version: v, changes: [` line ${v} `, ''] })) };
  const got = whatsNewData(m);
  assert.equal(got?.entries.length, WHATS_NEW_VERSIONS);
  assert.deepEqual(got?.entries[0], { version: '5', changes: ['line 5'] });
  assert.equal(whatsNewData({ version: '1', changelog: [] }), null);
  assert.equal(whatsNewData({ version: '1' }), null);
});

test('the define is the same every time and ignores the pinned artifact', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wn-'));
  const path = join(dir, 'manifest.json');
  const base = { version: '1.0.0', changelog: [{ version: '1.0.0', changes: ['a'] }] };
  writeFileSync(path, JSON.stringify(base));
  const first = whatsNewDefine(path);
  writeFileSync(path, JSON.stringify({ ...base, web_app: { artifact: { path: 'x', sha256: 'y' } } }));
  assert.deepEqual(whatsNewDefine(path), first);
  assert.equal(JSON.parse(first.__WHATS_NEW__).version, '1.0.0');
});
