import assert from 'node:assert/strict';
import test from 'node:test';
import { BYE_TEXT } from '../src/consts.ts';

test('every bye reason has a plain message', () => {
  for (const r of ['bad_ticket', 'room_full', 'too_fast', 'too_slow', 'removed', 'module_off', 'replaced', 'going_away']) {
    assert.ok(BYE_TEXT[r] && BYE_TEXT[r].length > 20, r);
  }
});
