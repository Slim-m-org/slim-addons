import { launchChrome, openPage, sleep } from './cdp.mjs';
const chrome = await launchChrome();
try {
  const r = await (await fetch('http://127.0.0.1:8799/sessions?room=first&user=u1&name=Ada')).json();
  const page = await openPage(chrome.port, r.url.replace('theme=dark', 'theme=dark&test=1'));
  await sleep(4000);
  await page.shot('/home/npc/.slimm-scratch/tmp/first-start.png');
  await page.eval('window.__arena.start()');
  await sleep(6000);
  await page.shot('/home/npc/.slimm-scratch/tmp/first-play.png');
  console.log(JSON.stringify(page.logs, null, 1));
  console.log(await page.eval('window.__arena.perfText()'));
  await page.close();
} finally {
  await chrome.close();
}
