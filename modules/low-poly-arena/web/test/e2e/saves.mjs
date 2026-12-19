// Settings survive closing the game, belong to one player, and a server without storage still plays.
// OLD=1 runs against a server that ignores the save frames.
import { errorsOf, rig, sleep } from './lib.mjs';

const old = !!process.env.OLD;
const r = await rig({ saves: !old });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const drag = (label, v) => `(() => { const row = [...document.querySelectorAll('.set')].find((x) => x.textContent.startsWith('${label}')); const c = row.querySelector('input, select'); c.value = '${v}'; c.dispatchEvent(new Event(c.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); })()`;
const shown = (label) => `(() => { const row = [...document.querySelectorAll('.set')].find((x) => x.textContent.startsWith('${label}')); return row.querySelector('input, select').value; })()`;
try {
  const first = await r.open('s', 'u1', 'Ada');
  await sleep(2500);
  await first.eval(drag('Sensitivity', 1.4));
  await first.eval(drag('Field of view', 92));
  await first.eval(drag('Quality', 1));
  await sleep(1500);
  await first.eval(drag('Effects', 0.2));
  await first.close();
  await sleep(500);
  const again = await r.open('s', 'u1', 'Ada');
  const other = await r.open('s', 'u2', 'Bea');
  await sleep(2500);
  const got = await again.eval('__arena.settings()');
  console.log(JSON.stringify(got));
  if (old) {
    check(got.sens === 3 && got.fov === 105, 'an older server leaves the defaults');
  } else {
    check(got.sens === 1.4 && got.fov === 92 && got.quality === 1, 'the settings came back');
    check(await again.eval(shown('Sensitivity')) === '1.4' && await again.eval(shown('Quality')) === '1', 'and the controls show them');
    check(got.volume === 0.2, 'a change made just before closing was kept');
  }
  check((await other.eval('__arena.settings()')).sens === 3, 'another player keeps their own');
  for (const p of [again, other]) check(errorsOf(p).length === 0, `${p.name} console is clean`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
