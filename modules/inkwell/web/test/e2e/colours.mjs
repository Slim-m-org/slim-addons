// Somebody leaves the lobby and somebody else joins: every page must still give each player one colour, all different.
import { errorsOf, rig, SHOTS, sleep, until } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 9430) });
const open = async (id, name) => {
  const p = await r.open('colours', id, name, { width: 1280, height: 720 });
  await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  await p.eval('window.__inkwell.enter()');
  await sleep(400);
  return p;
};
const COLOURS = '(() => JSON.stringify([...document.querySelectorAll(".lobby .ui-row")].filter((x) => x.querySelector(".ui-avatar")).map((x) => [x.querySelector(".grow").textContent, x.querySelector(".ui-avatar").style.getPropertyValue("--hue")]).sort()))()';
try {
  const ada = await open('u1', 'Ada');
  const bo = await open('u2', 'Bo');
  const cy = await open('u3', 'Cy');
  await bo.close();
  // A closed page keeps its seat for a while in case it comes back.
  await until(async () => JSON.parse(await ada.eval(COLOURS)).length === 2, 45000);
  const di = await open('u4', 'Di');
  const pages = [ada, cy, di];
  for (const p of pages) await until(async () => JSON.parse(await p.eval(COLOURS)).length === 3, 10000);
  await sleep(500);
  const seen = await Promise.all(pages.map((p) => p.eval(COLOURS)));
  check(JSON.parse(seen[0]).length === 3, `three players are listed ${seen[0]}`);
  check(new Set(JSON.parse(seen[0]).map((x) => x[1])).size === 3, 'each has a colour of their own');
  check(new Set(seen).size === 1, 'and every page agrees');
  await ada.shot(`${SHOTS}/colours.png`);
  for (const p of pages) check(errorsOf(p).length === 0, `${p.name}: console clean`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
