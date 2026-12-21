export const CSS = `
:root{--panel:var(--hud);--muted:var(--text-2);--line:var(--border);--warm:var(--warn);--on-accent:var(--accent-on);--fatal:rgba(15,17,19,.96)}
:root.light{--fatal:rgba(247,248,249,.985)}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#000;overflow:hidden;color:var(--text);user-select:none;-webkit-user-select:none}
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
#scope{position:absolute;inset:0;background:radial-gradient(circle at center,transparent 0,transparent 42.6vmin,#05070a 43vmin)}
#scope svg{position:absolute;left:50%;top:50%;width:86vmin;height:86vmin;transform:translate(-50%,-50%)}
#scope span{position:absolute;left:calc(50% + 28vmin);top:calc(50% + 5vmin);font:500 13px var(--mono);color:rgba(255,255,255,.8);text-shadow:0 0 3px #000,0 1px 2px #000}
#reflex{position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;pointer-events:none}
#reflex svg{display:block}
#vig{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(255,40,30,0) 45%,rgba(255,40,30,.55) 100%);opacity:0;transition:opacity .5s}
#vig.on{opacity:1;transition:none}
#prot{position:absolute;inset:0;box-shadow:inset 0 0 90px 10px rgba(88,180,216,.35);opacity:0;transition:opacity .3s}
#prot.on{opacity:1}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:var(--r-lg)}
#vitals{position:absolute;left:22px;bottom:20px;min-width:210px;padding:10px 14px}
#hpnum{font:500 32px/1.2 var(--mono)}
#hpnum small{font-size:13px;color:var(--muted);margin-left:6px;font-weight:500}
.bar{height:8px;border-radius:4px;background:rgba(255,255,255,.14);overflow:hidden;margin-top:6px}
.bar>div{height:100%;background:var(--accent);transition:width .12s}
.bar>div.low{background:var(--danger-border)}
#ammo{position:absolute;right:22px;bottom:20px;min-width:190px;padding:10px 14px;text-align:right}
#ammonum{font:500 32px/1.2 var(--mono)}
#ammonum small{font-size:16px;color:var(--muted);font-weight:500}
#wname{font-size:var(--fs-caption);color:var(--muted)}
@media(max-width:520px){#vitals{left:12px;min-width:0;width:calc(50% - 18px)}#ammo{right:12px;min-width:0;width:calc(50% - 18px)}#hpnum,#ammonum{font-size:26px}}
#rl{height:4px;margin-top:6px;border-radius:2px;background:rgba(255,255,255,.14);overflow:hidden}
#rl>div{height:100%;width:0;background:var(--warm)}
#match{position:absolute;top:14px;left:50%;transform:translateX(-50%);padding:6px 18px;text-align:center;min-width:220px}
#clock{font:500 24px/1.1 var(--mono)}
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
#medal{position:absolute;left:50%;top:62%;transform:translateX(-50%);text-align:center;opacity:0;padding:var(--s2) var(--s4);background:var(--hud);border:1px solid var(--border);border-radius:var(--r)}
#medal b{display:block;font-size:var(--fs-heading);font-weight:600;color:var(--text)}
#medal span{display:block;margin-top:2px;font-size:var(--fs-ui);font-weight:500;color:var(--accent)}
#medal.on{animation:medal 1.9s forwards}
@keyframes medal{0%{opacity:0;transform:translateX(-50%) scale(1.35)}8%{opacity:1;transform:translateX(-50%) scale(1)}75%{opacity:1}100%{opacity:0;transform:translateX(-50%) translateY(-10px)}}
@media(prefers-reduced-motion:reduce){#medal.on{animation:none;opacity:1}}
#banner{position:absolute;top:92px;left:50%;transform:translateX(-50%);padding:var(--s2) var(--s5);font-size:var(--fs-ui);font-weight:500;color:var(--text);background:var(--hud);border:1px solid var(--warn);border-radius:var(--r)}
#score,#end{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,92vw);padding:16px 20px}
#end{background:var(--panel)}
#end h2{margin:0;font-size:var(--fs-title);font-weight:600;text-align:center}
#end p{text-align:center;color:var(--muted);margin:4px 0 12px}
table{width:100%;border-collapse:collapse;font-size:14px}
th{font-size:var(--fs-caption);color:var(--muted);text-align:right;padding:4px 8px;font-weight:500}
th:first-child,td:first-child{text-align:left}
td{padding:5px 8px;text-align:right;font-variant-numeric:tabular-nums;border-top:1px solid var(--line)}
tr.me td{color:var(--accent);font-weight:600}
.tag{display:inline-block;margin-left:6px;padding:0 6px;font-size:var(--fs-micro);border-radius:99px;background:var(--surface-hover);color:var(--muted)}
#overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:var(--scrim);pointer-events:auto;cursor:pointer}

#card{width:min(960px,94vw);max-height:94vh;overflow:auto;padding:var(--s6);cursor:default;scrollbar-width:thin;scrollbar-color:var(--muted) transparent}
#card h1{margin:0;font-size:var(--fs-title);font-weight:600}
#card h1 span{color:var(--accent)}
#sub{margin:4px 0 16px;color:var(--muted);font-size:15px}
.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:26px;margin-top:18px}
@media(max-width:900px){.cols{grid-template-columns:1fr 1fr}}
@media(max-width:640px){.cols{grid-template-columns:1fr}}
.cols h3{margin:0 0 var(--s2);font-size:var(--fs-caption);font-weight:500;color:var(--muted)}
.keys{display:grid;grid-template-columns:auto 1fr;gap:5px 12px;font-size:14px}
kbd{display:inline-block;min-width:22px;padding:1px 7px;text-align:center;font:500 var(--fs-caption)/18px var(--mono);border:1px solid var(--border-strong);border-radius:var(--r-sm);background:var(--surface-raised)}
#who{font-size:14px;line-height:1.5}
#who+h3,#matchset+h3{margin-top:18px}
.hint{margin:6px 0 0;font-size:12px;color:var(--muted)}
#who div{display:flex;align-items:center;gap:8px}
#who i{width:8px;height:8px;border-radius:2px;display:inline-block}
.set{display:grid;grid-template-columns:96px 1fr 44px;gap:8px;align-items:center;font-size:13px;margin:5px 0}
.set output{text-align:right;color:var(--muted);font-variant-numeric:tabular-nums}
input[type=range]{width:100%;accent-color:var(--accent)}
select.ui-select{min-height:32px;grid-column:2 / span 2;min-width:0}
select option{background:var(--surface-raised);color:var(--text)}
select:disabled{opacity:.6}
#board{margin-top:20px}
#board h3{margin:0 0 4px;font-size:var(--fs-caption);font-weight:500;color:var(--muted)}
#board .picks{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
#board .picks button[aria-pressed=true]{border-color:var(--accent);color:var(--accent)}
#board table+table{margin-top:12px}
#board .night td:first-child{max-width:none;white-space:normal}
#board td:first-child{max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#warn{margin-top:12px;color:var(--warm);font-size:13px;min-height:1em}
#fatal{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:var(--fatal);color:var(--text);pointer-events:auto;z-index:10}
#fatal div{max-width:520px;padding:24px 28px;text-align:center}
#fatal h2{margin:0 0 10px;font-size:24px;color:var(--text)}
#fatal p{margin:0;color:var(--muted);font-size:16px;line-height:1.5}
#perf{position:absolute;left:10px;top:10px;padding:8px 10px;font:12px/1.45 var(--mono);white-space:pre;pointer-events:auto;min-width:250px}
#perf button{margin-top:6px;font:500 11px var(--mono);padding:3px 8px;border-radius:5px;border:1px solid var(--line);background:rgba(255,255,255,.1);color:var(--text);cursor:pointer}
#perf button.on{background:var(--warm);color:#111}
`;
