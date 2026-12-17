export const CSS = `
:root{--bg:#0b0e18;--panel:rgba(14,17,30,.84);--text:#eef1fb;--muted:#a3abc4;--accent:#3fe0c0;--warm:#f5a04a;--danger:#ff5a4d;--line:rgba(255,255,255,.14);--on-accent:#06241d;--fatal:rgba(6,8,16,.96)}
:root.light{--panel:rgba(255,255,255,.9);--text:#14172b;--muted:#4b5272;--line:rgba(20,23,43,.16);--accent:#0a7f6b;--on-accent:#fff;--fatal:rgba(238,242,251,.985)}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#000;overflow:hidden;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Ubuntu,sans-serif;color:var(--text);user-select:none;-webkit-user-select:none}
#app{position:fixed;inset:0;background:#000}
canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
#names{pointer-events:none}
.hud{position:absolute;inset:0;pointer-events:none}
.hidden{display:none!important}
#cross{position:absolute;left:50%;top:50%;width:0;height:0}
#cross i{position:absolute;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.55)}
#cross i:nth-child(1){left:-1px;top:calc(-8px - var(--gap,6px));width:2px;height:8px}
#cross i:nth-child(2){left:-1px;top:var(--gap,6px);width:2px;height:8px}
#cross i:nth-child(3){left:calc(-8px - var(--gap,6px));top:-1px;width:8px;height:2px}
#cross i:nth-child(4){left:var(--gap,6px);top:-1px;width:8px;height:2px}
#scope{position:absolute;inset:0;background:radial-gradient(circle at center,transparent 0,transparent 41vmin,rgba(0,0,0,.55) 42vmin,#05070a 43.5vmin)}
#scope i{position:absolute;background:rgba(0,0,0,.85)}
#scope i:nth-child(1){left:calc(50% - 43vmin);top:calc(50% - .5px);width:86vmin;height:1px}
#scope i:nth-child(2){top:calc(50% - 43vmin);left:calc(50% - .5px);height:86vmin;width:1px}
#scope span{position:absolute;left:calc(50% + 26vmin);top:calc(50% + 26vmin);font:600 13px ui-monospace,Menlo,Consolas,monospace;color:rgba(0,0,0,.75)}
#hitm{position:absolute;left:50%;top:50%;width:0;height:0;opacity:0;transition:opacity .22s}
#hitm.on{opacity:1;transition:none}
#hitm i{position:absolute;left:-1.5px;top:-11px;width:3px;height:9px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.6)}
#hitm.head i,#hitm.kill i{background:var(--danger)}
#hitm i:nth-child(1){transform:rotate(45deg) translateY(-3px)}
#hitm i:nth-child(2){transform:rotate(135deg) translateY(-3px)}
#hitm i:nth-child(3){transform:rotate(225deg) translateY(-3px)}
#hitm i:nth-child(4){transform:rotate(315deg) translateY(-3px)}
#vig{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(255,40,30,0) 45%,rgba(255,40,30,.55) 100%);opacity:0;transition:opacity .5s}
#vig.on{opacity:1;transition:none}
#prot{position:absolute;inset:0;box-shadow:inset 0 0 90px 10px rgba(63,224,192,.45);opacity:0;transition:opacity .3s}
#prot.on{opacity:1}
#dmg{position:absolute;left:50%;top:50%;width:0;height:0}
#dmg b{position:absolute;left:-60px;top:-190px;width:120px;height:46px;background:radial-gradient(ellipse at 50% 100%,rgba(255,60,50,.95),rgba(255,60,50,0) 70%);transform-origin:60px 190px;animation:dmgfade .9s forwards}
@keyframes dmgfade{from{opacity:1}to{opacity:0}}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:10px;backdrop-filter:blur(6px)}
#vitals{position:absolute;left:22px;bottom:20px;min-width:210px;padding:10px 14px}
#hpnum{font-size:34px;font-weight:700;letter-spacing:.5px;font-variant-numeric:tabular-nums}
#hpnum small{font-size:13px;color:var(--muted);margin-left:6px;font-weight:500}
.bar{height:8px;border-radius:4px;background:rgba(255,255,255,.14);overflow:hidden;margin-top:6px}
.bar>div{height:100%;background:linear-gradient(90deg,#3fe0c0,#6ff0a0);transition:width .12s}
.bar>div.low{background:linear-gradient(90deg,#ff5a4d,#ff9a4a)}
#ammo{position:absolute;right:22px;bottom:20px;min-width:190px;padding:10px 14px;text-align:right}
#ammonum{font-size:34px;font-weight:700;font-variant-numeric:tabular-nums}
#ammonum small{font-size:16px;color:var(--muted);font-weight:500}
#wname{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
#rl{height:4px;margin-top:6px;border-radius:2px;background:rgba(255,255,255,.14);overflow:hidden}
#rl>div{height:100%;width:0;background:var(--warm)}
#match{position:absolute;top:14px;left:50%;transform:translateX(-50%);padding:6px 18px;text-align:center;min-width:220px}
#clock{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.1}
#lead{font-size:12px;color:var(--muted);margin-top:1px}
#feed{position:absolute;top:14px;right:16px;width:300px;display:flex;flex-direction:column;gap:4px;align-items:flex-end}
.fi{padding:4px 10px;font-size:13px;border-radius:6px;background:var(--panel);border:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.fi.mine{border-color:var(--accent)}
.fi em{font-style:normal;color:var(--warm);margin:0 6px;font-size:11px;letter-spacing:.08em}
#notice{position:absolute;left:50%;bottom:120px;transform:translateX(-50%);padding:6px 16px;font-size:14px;opacity:0;transition:opacity .3s}
#notice.on{opacity:1}
#death{position:absolute;left:50%;top:34%;transform:translateX(-50%);text-align:center;padding:14px 30px}
#death h2{margin:0 0 4px;font-size:26px;color:var(--danger)}
#death p{margin:0;color:var(--muted)}
#medal{position:absolute;left:50%;top:62%;transform:translateX(-50%);text-align:center;opacity:0;text-shadow:0 2px 10px rgba(0,0,0,.6)}
#medal b{display:block;font-size:24px;font-weight:800;letter-spacing:.02em;color:#fff}
#medal span{display:block;margin-top:2px;font-size:14px;font-weight:700;color:#ffc46b}
#medal.on{animation:medal 1.9s forwards}
@keyframes medal{0%{opacity:0;transform:translateX(-50%) scale(1.35)}8%{opacity:1;transform:translateX(-50%) scale(1)}75%{opacity:1}100%{opacity:0;transform:translateX(-50%) translateY(-10px)}}
@media(prefers-reduced-motion:reduce){#medal.on{animation:none;opacity:1}}
#ammo.low #ammonum{color:var(--warm)}
#banner{position:absolute;top:92px;left:50%;transform:translateX(-50%);padding:8px 22px;font-size:15px;font-weight:600;color:#111;background:var(--warm);border-radius:8px}
#score,#end{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,92vw);padding:16px 20px}
#end{background:var(--panel)}
#end h2{margin:0;font-size:28px;text-align:center}
#end p{text-align:center;color:var(--muted);margin:4px 0 12px}
table{width:100%;border-collapse:collapse;font-size:14px}
th{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);text-align:right;padding:4px 8px;font-weight:600}
th:first-child,td:first-child{text-align:left}
td{padding:5px 8px;text-align:right;font-variant-numeric:tabular-nums;border-top:1px solid var(--line)}
tr.me td{color:var(--accent);font-weight:700}
.tag{display:inline-block;margin-left:6px;padding:0 5px;font-size:10px;border-radius:4px;background:var(--line);color:var(--muted);letter-spacing:.08em}
#overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(6,8,16,.62);pointer-events:auto;cursor:pointer}
#overlay.light{background:rgba(235,240,250,.7)}
#card{width:min(960px,94vw);max-height:94vh;overflow:auto;padding:26px 30px;cursor:default;scrollbar-width:thin;scrollbar-color:var(--muted) transparent}
#card h1{margin:0;font-size:38px;letter-spacing:.04em}
#card h1 span{color:var(--accent)}
#sub{margin:4px 0 16px;color:var(--muted);font-size:15px}
#play{display:block;width:100%;padding:14px;font-size:20px;font-weight:700;border:0;border-radius:10px;background:var(--accent);color:var(--on-accent);cursor:pointer;letter-spacing:.04em}
#play:disabled{opacity:.55;cursor:default}
.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:26px;margin-top:18px}
@media(max-width:900px){.cols{grid-template-columns:1fr 1fr}}
@media(max-width:640px){.cols{grid-template-columns:1fr}}
.cols h3{margin:0 0 8px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.keys{display:grid;grid-template-columns:auto 1fr;gap:5px 12px;font-size:14px}
kbd{display:inline-block;min-width:22px;padding:1px 7px;text-align:center;font:600 12px ui-monospace,Menlo,Consolas,monospace;border:1px solid var(--line);border-bottom-width:2px;border-radius:5px;background:rgba(255,255,255,.07)}
#who{font-size:14px;line-height:1.5}
#who+h3,#matchset+h3{margin-top:18px}
.hint{margin:6px 0 0;font-size:12px;color:var(--muted)}
#who div{display:flex;align-items:center;gap:8px}
#who i{width:8px;height:8px;border-radius:2px;display:inline-block}
.set{display:grid;grid-template-columns:96px 1fr 44px;gap:8px;align-items:center;font-size:13px;margin:5px 0}
.set output{text-align:right;color:var(--muted);font-variant-numeric:tabular-nums}
input[type=range]{width:100%;accent-color:var(--accent)}
select{background:rgba(255,255,255,.08);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:3px 6px;grid-column:2 / span 2;min-width:0}
select option{background:#1b2034;color:#eef1fb}
:root.light select option{background:#fff;color:#14172b}
select:disabled{opacity:.6}
#board{margin-top:20px}
#board h3{margin:0 0 4px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
#board td:first-child{max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#warn{margin-top:12px;color:var(--warm);font-size:13px;min-height:1em}
#fatal{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:var(--fatal);color:var(--text);pointer-events:auto;z-index:10}
#fatal div{max-width:520px;padding:24px 28px;text-align:center}
#fatal h2{margin:0 0 10px;font-size:24px;color:var(--text)}
#fatal p{margin:0;color:var(--muted);font-size:16px;line-height:1.5}
#perf{position:absolute;left:10px;top:10px;padding:8px 10px;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;white-space:pre;pointer-events:auto;min-width:250px}
#perf button{margin-top:6px;font:600 11px ui-monospace,monospace;padding:3px 8px;border-radius:5px;border:1px solid var(--line);background:rgba(255,255,255,.1);color:var(--text);cursor:pointer}
#perf button.on{background:var(--warm);color:#111}
`;
