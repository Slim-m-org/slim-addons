import assert from 'node:assert/strict';
import test from 'node:test';
import { scrub } from './scrub.ts';

const has = (src: string, text: string): boolean => scrub(src).includes(text);

test('a line comment marker inside a string is not a comment', () => {
  assert.ok(has("const u = 'http://x'; weapon === 3;", 'weapon === 3'));
});

test('code after a block comment is kept and the comment is gone', () => {
  const out = scrub('a /* weapon === 3 */ b');
  assert.ok(!out.includes('weapon') && out.includes('a') && out.includes('b'));
});

test('a quote inside a regex does not open a string', () => {
  assert.ok(has("const r = /['\"]+/; weapon === 3;", 'weapon === 3'));
});

test('a slash inside a regex class does not end the regex', () => {
  assert.ok(has('const r = /[/]x/; weapon === 3;', 'weapon === 3'));
});

test('a division is not a regex', () => {
  assert.ok(has('const h = a / 2; weapon === 3; const k = b / 4;', 'weapon === 3'));
});

test('code inside a template placeholder is kept and the text around it is not', () => {
  const out = scrub('`weapon === 9 ${weapon === 3 ? `x ${w === 4}` : 0} tail`; after');
  assert.ok(out.includes('weapon === 3') && out.includes('w === 4') && !out.includes('weapon === 9') && !out.includes('tail') && out.includes('after'));
});

test('a brace inside a placeholder object does not end the placeholder early', () => {
  const out = scrub('`${ {a: 1}.a } text weapon === 5`; weapon === 3;');
  assert.ok(out.includes('weapon === 3') && !out.includes('weapon === 5'));
});

test('an escaped quote does not end a string', () => {
  assert.ok(has("const s = 'it\\'s weapon === 5'; weapon === 3;", 'weapon === 3') && !has("const s = 'it\\'s weapon === 5';", 'weapon === 5'));
});

test('lines stay where they were', () => {
  assert.equal(scrub('a\n/* x\ny */\nb').split('\n').length, 4);
});

test('text after a placeholder is not eaten, and the next code is kept', () => {
  assert.ok(has('`x ${n}`; weapon === 4;', 'weapon === 4'));
  assert.ok(has('`${a}${b}`; weapon === 4;', 'weapon === 4'));
  assert.ok(has('`a ${`b`} c`; weapon === 4;', 'weapon === 4'));
  assert.ok(!has('`x ${n} weapon === 9 tail`;', 'weapon === 9'));
  assert.ok(!has('`a ${`b weapon === 9`} c weapon === 8`;', 'weapon === 8'));
});

test('a slash after a keyword starts a regex, and after a name or an increment it divides', () => {
  for (const kw of ['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do']) {
    assert.ok(has(`${kw} /'/; weapon === 4;`, 'weapon === 4'), kw);
  }
  assert.ok(has("const q = a++ / 2; const r = '/'; weapon === 4;", 'weapon === 4'));
  assert.ok(has("const q = i-- / 2 + 'x'; weapon === 4;", 'weapon === 4'));
  assert.ok(has("const q = total / count; const s = 'it\\'s'; weapon === 4;", 'weapon === 4'));
});
