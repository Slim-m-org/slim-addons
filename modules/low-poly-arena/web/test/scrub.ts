// Source text with every comment, string and regex literal blanked, and the code inside template placeholders kept, so a source-reading gate sees only code.
const IDENT = /[A-Za-z0-9_$]/;
// After one of these a slash starts a regex; after any other word it divides.
const BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do', 'instanceof', 'yield', 'await']);

export function scrub(src: string): string {
  const out: string[] = [];
  const blank = (text: string): string => text.replace(/[^\n]/g, ' ');
  // `stack` has one entry per open template placeholder: the brace depth it was opened at.
  const stack: number[] = [];
  let depth = 0;
  let prev = '';
  const done = (): string => out.join('');
  const regexAllowed = (): boolean => {
    const text = done();
    const tail = text.trimEnd();
    if (tail.endsWith('++') || tail.endsWith('--')) return false;
    if (IDENT.test(prev)) return BEFORE_REGEX.has(/[A-Za-z0-9_$]+$/.exec(tail)?.[0] ?? '');
    return !(prev === ')' || prev === ']' || prev === '}' || prev === "'" || prev === '"' || prev === '`');
  };
  let i = 0;
  const template = (open: boolean): void => {
    if (open) {
      out.push('`');
      i++;
    }
    while (i < src.length) {
      const c = src[i];
      if (c === '\\') { out.push(blank(src.slice(i, i + 2))); i += 2; continue; }
      if (c === '`') { out.push('`'); i++; prev = '`'; return; }
      if (c === '$' && src[i + 1] === '{') {
        out.push('${');
        i += 2;
        stack.push(depth++);
        return;
      }
      out.push(c === '\n' ? '\n' : ' ');
      i++;
    }
  };
  while (i < src.length) {
    const c = src[i];
    const two = src.slice(i, i + 2);
    if (two === '//') {
      const end = src.indexOf('\n', i);
      const stop = end < 0 ? src.length : end;
      out.push(blank(src.slice(i, stop)));
      i = stop;
    } else if (two === '/*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end < 0 ? src.length : end + 2;
      out.push(blank(src.slice(i, stop)));
      i = stop;
    } else if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      out.push(`${c}${' '.repeat(Math.max(0, j - i - 1))}${c}`);
      i = j + 1;
      prev = c;
    } else if (c === '`') {
      template(true);
    } else if (c === '/' && regexAllowed()) {
      let j = i + 1;
      let inClass = false;
      while (j < src.length && src[j] !== '\n') {
        if (src[j] === '\\') j++;
        else if (src[j] === '[') inClass = true;
        else if (src[j] === ']') inClass = false;
        else if (src[j] === '/' && !inClass) break;
        j++;
      }
      j++;
      while (j < src.length && /[a-z]/.test(src[j])) j++;
      out.push('/ /');
      out.push(blank(src.slice(i + 3, j)));
      i = j;
      prev = '/';
    } else {
      if (c === '{') depth++;
      if (c === '}') {
        depth--;
        if (stack.length > 0 && stack[stack.length - 1] === depth) {
          stack.pop();
          out.push('}');
          i++;
          template(false);
          continue;
        }
      }
      out.push(c);
      i++;
      if (!/\s/.test(c)) prev = c;
    }
  }
  return out.join('');
}
