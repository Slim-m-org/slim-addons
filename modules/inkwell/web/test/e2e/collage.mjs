// The collage of 3, 12 and 36 drawings on a phone, and the end screen in light.
import { rig, SHOTS, sleep, until } from './lib.mjs';

const r = await rig({ port: Number(process.env.PORT ?? 8834) });
let failed = false;
try {
  const a = await r.open('col', 'u1', 'Ada', { width: 390, height: 844, mobile: true });
  await until(() => a.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  const fake = (n) => `Array.from({length:${n}},(_, i)=>({turn:i,word:['time travel','rocking chair','sun','ice cream truck'][i%4],by:['Ada','Bobbie-Jo'][i%2],items:[{id:1,kind:3,color:0xe5484d,width:3,pts:[100+i*5,100,600,450],cost:10},{id:2,kind:0,color:0x1b6f91,width:2,pts:[50,50,300,200,500,90],cost:20}]}))`;
  for (const n of [3, 12, 36]) {
    await a.eval(`(() => { const w = window.__inkwell; w.results.lightbox.openCollage(${fake(n)}); })()`);
    await sleep(500);
    await a.shot(`${SHOTS}/collage-${n}.png`);
    const box = await a.eval('(() => { const i = document.querySelector(".lbbox img"); const r = i.getBoundingClientRect(); return [r.width, i.naturalWidth]; })()');
    const scale = box[0] / box[1];
    console.log(n, 'drawings shown at', scale.toFixed(2), 'of full size, word text', (32 * scale).toFixed(1), 'px, name', (24 * scale).toFixed(1), 'px');
    if (32 * scale < 15) { failed = true; console.log('FAIL word text under 15px'); }
    if (24 * scale < 11) { failed = true; console.log('FAIL name text under 11px'); }
    const save = await a.eval('getComputedStyle([...document.querySelectorAll(".lbnav button")].find(b => b.textContent === "Save picture")).display');
    if (save !== 'none') { failed = true; console.log('FAIL save button shown with no app bridge'); }
    await a.eval('window.__inkwell.results.lightbox.close()');
  }
  await a.eval('location.hash = "#theme=light"');
  await sleep(300);
  const light = await a.eval('document.documentElement.classList.contains("light")');
  if (!light) { failed = true; console.log('FAIL light theme not applied'); }
  await a.eval('window.__inkwell.results.lightbox.openCollage(' + fake(3) + ')');
  await sleep(300);
  await a.shot(`${SHOTS}/collage-3-light.png`);
} catch (e) {
  failed = true;
  console.log('FAIL', e.stack ?? e);
} finally {
  await r.close();
}
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
