// The light theme the app asks for: every screen is drawn light and stays readable over the scene.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 8813) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const a = await r.open('light', 'u1', 'Ada', { width: 1280, height: 720, theme: 'light' });
  await sleep(2500);
  check(await a.eval("document.documentElement.classList.contains('light')"), 'the html element is light');
  await a.shot(`${SHOTS}/light-start.png`);
  for (const [id, label] of [['settings', 'Settings'], ['how', 'How to play'], ['records', 'Records']]) {
    await a.eval(`[...document.querySelectorAll('#start button')].find((b) => b.textContent.includes('${label}')).click()`);
    await sleep(700);
    await a.shot(`${SHOTS}/light-${id}.png`);
    const rows = await a.eval(`document.querySelector('.modal.show').innerText.length`);
    check(rows > 40, `${label} dialog has content (${rows} characters)`);
    await a.eval("[...document.querySelectorAll('.modal.show button')].pop().click()");
    await sleep(300);
  }
  await a.eval("[...document.querySelectorAll('#start button')].find((b) => b.textContent.includes('Race')).click()");
  await sleep(600);
  await a.shot(`${SHOTS}/light-lobby.png`);
  await a.eval("__rally.session.sendCmd({ c: 'set', track: 2, bots: 3, laps: 2 }); __rally.session.sendCmd({ c: 'go' })");
  for (let i = 0; i < 60 && (await a.eval('__rally.session.phase')) !== 2; i++) await sleep(250);
  await a.key('KeyW');
  await sleep(2500);
  await a.shot(`${SHOTS}/light-race.png`);
  check(errorsOf(a).length === 0, 'console clean');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
