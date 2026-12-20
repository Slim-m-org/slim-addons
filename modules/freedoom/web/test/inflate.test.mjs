// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { deflate, inflate, inflateJs } from '../src/inflate.js';

const sample = Buffer.concat([Buffer.from('doom '.repeat(5000)), Buffer.from(Array.from({ length: 70000 }, (_, i) => (i * 7919 + (i >> 3)) & 255))]);

test('the small decoder reads dynamic, fixed and stored blocks the way zlib writes them', () => {
  for (const level of [0, 1, 9]) {
    const packed = deflateRawSync(sample, { level });
    assert.deepEqual(Buffer.from(inflateJs(packed, 16)), sample);
  }
  const fixed = deflateRawSync(Buffer.from('hi hi hi'), { strategy: 4 });
  assert.equal(Buffer.from(inflateJs(fixed)).toString(), 'hi hi hi');
});

test('the browser path and the small decoder agree, and a round trip keeps every byte', async () => {
  const packed = deflateRawSync(sample, { level: 9 });
  assert.deepEqual(Buffer.from(await inflate(packed)), sample);
  const again = await deflate(sample);
  assert.deepEqual(Buffer.from(inflateJs(again)), sample);
});

test('damaged data is refused instead of read as something else', () => {
  assert.throws(() => inflateJs(Uint8Array.from([0x07, 0xff, 0xff])), /bad deflate data/);
});
