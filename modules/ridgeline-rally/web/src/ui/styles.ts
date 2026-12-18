export const CSS = `
:root{--ink:#0b1220;--panel:rgba(10,17,32,.8);--panel2:rgba(20,32,56,.86);--line:rgba(255,255,255,.14);--text:#eef4ff;--dim:#9db0cc;--accent:#ff8a1f;--accent2:#3bd6ff;--good:#7dffb0;--bad:#ff5d73;--gold:#ffd24a;
--font:"Trebuchet MS","Segoe UI",system-ui,-apple-system,sans-serif}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:#0b1220;color:var(--text);font-family:var(--font);user-select:none;-webkit-user-select:none}
canvas#gl{position:fixed;inset:0;width:100%;height:100%;display:block;outline:none}
#ui{position:fixed;inset:0;pointer-events:none}
#ui>*{pointer-events:none}
.screen{position:absolute;inset:0;display:none}
.screen.show{display:block}
.screen.show *{pointer-events:auto}
.title{font-weight:900;font-style:italic;letter-spacing:.04em;text-transform:uppercase}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;font:inherit;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--text);background:var(--panel2);border:2px solid var(--line);border-radius:12px;padding:12px 22px;cursor:pointer;transition:transform .12s,background .12s,border-color .12s}
.btn:hover{background:rgba(40,60,96,.95);border-color:rgba(255,255,255,.3)}
.btn:focus-visible,.seg-b:focus-visible,.card:focus-visible,.dot:focus-visible,input[type=range]:focus-visible{outline:3px solid var(--accent2);outline-offset:2px}
.btn.primary{background:linear-gradient(180deg,#ffa23a,#ff7a12);color:#1a0d00;border-color:#ffd9a8;box-shadow:0 6px 24px rgba(255,138,31,.35)}
.btn.primary:hover{transform:translateY(-1px);background:linear-gradient(180deg,#ffb257,#ff8a1f)}
.btn.ghost{background:rgba(255,255,255,.06)}
.btn[disabled]{opacity:.45;cursor:default}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:18px;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 16px 50px rgba(0,0,0,.4)}
.hint{color:var(--dim);font-size:13px;letter-spacing:.03em}
kbd{display:inline-block;min-width:22px;padding:2px 7px;margin:0 2px;border-radius:6px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22);border-bottom-width:3px;font:700 12px var(--font);color:var(--text);text-align:center}
.seg{display:inline-flex;background:rgba(0,0,0,.32);border:1px solid var(--line);border-radius:12px;padding:3px;gap:3px}
.seg-b{font:inherit;font-weight:700;font-size:14px;color:var(--dim);background:transparent;border:0;border-radius:9px;padding:8px 14px;cursor:pointer}
.seg-b.on{background:var(--accent);color:#1a0d00}
.seg-b:not(.on):hover{background:rgba(255,255,255,.1);color:var(--text)}

/* start */
#start .hero{position:absolute;left:6vw;top:50%;transform:translateY(-52%);width:min(520px,88vw)}
#start .logo{font-size:min(8.6vw,76px);line-height:.95;text-shadow:0 4px 0 rgba(0,0,0,.35),0 0 40px rgba(255,138,31,.3)}
#start .logo b{display:block;color:var(--accent);font-size:1.08em}
#start .tag{margin:16px 0 26px;color:#dbe6fa;font-size:18px;max-width:430px;line-height:1.4;text-shadow:0 2px 8px rgba(0,0,0,.6)}
#start .menu{display:flex;flex-direction:column;gap:12px;width:300px}
#start .menu .btn{justify-content:flex-start;padding:14px 22px;font-size:16px}
#start .foot{position:absolute;left:6vw;bottom:4vh;display:flex;flex-direction:column;gap:8px;align-items:flex-start;max-width:88vw}
#start .foot .hint{color:#e6eefc;text-shadow:0 1px 3px #000,0 0 10px rgba(0,0,0,.9)}
#start .foot .status{color:#e6eefc;text-shadow:0 1px 3px #000}
#start .stripe{position:absolute;left:0;top:0;bottom:0;width:min(640px,100vw);background:linear-gradient(90deg,rgba(8,14,28,.84),rgba(8,14,28,.55) 70%,transparent)}
.status{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:var(--dim)}
.status i{width:9px;height:9px;border-radius:50%;background:var(--good);box-shadow:0 0 10px var(--good)}
.status.bad i{background:var(--bad);box-shadow:0 0 10px var(--bad)}
.status.wait i{background:var(--gold);box-shadow:0 0 10px var(--gold)}

/* modal */
.modal{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(5,9,18,.62);z-index:20}
.modal.show{display:flex}
.modal .box{width:min(640px,94vw);max-height:92vh;overflow:auto;padding:26px 30px}
.modal h2{font-size:26px;margin-bottom:18px}
.modal .row{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:11px 0;border-bottom:1px solid rgba(255,255,255,.08)}
.modal .row:last-of-type{border-bottom:0}
.modal .row label{font-weight:700}
.modal .row small{display:block;color:var(--dim);font-weight:400;margin-top:2px}
.modal .actions{margin-top:18px;display:flex;justify-content:flex-end;gap:10px}
input[type=range]{width:200px;accent-color:var(--accent);height:24px;cursor:pointer}
.keys{display:grid;grid-template-columns:auto 1fr;gap:9px 16px;align-items:center;margin-bottom:14px}
.keys span.k{text-align:right;white-space:nowrap}
.items{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:10px 0 4px}
.items div{background:rgba(255,255,255,.06);border-radius:12px;padding:12px;font-size:13px;color:var(--dim);line-height:1.35}
.items b{display:flex;align-items:center;gap:7px;color:var(--text);font-size:15px;margin-bottom:4px}
.rec{margin-top:6px}
.rec h3{font-size:14px;color:var(--accent);margin:12px 0 6px;letter-spacing:.08em;text-transform:uppercase}
.rec li{list-style:none;display:flex;justify-content:space-between;padding:6px 10px;border-radius:8px;background:rgba(255,255,255,.05);margin-bottom:4px;font-size:15px}
.rec li.me{background:rgba(255,138,31,.2)}

/* lobby */
#lobby .side{position:absolute;left:3vw;top:5vh;bottom:5vh;width:min(330px,36vw);padding:20px;display:flex;flex-direction:column;gap:12px}
#lobby .side h3,#lobby .main h3{font-size:13px;letter-spacing:.14em;color:var(--dim);text-transform:uppercase}
.drivers{display:flex;flex-direction:column;gap:6px;overflow:auto;flex:1}
.drv{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:11px;background:rgba(255,255,255,.07);font-weight:700}
.drv.me{background:rgba(255,138,31,.2);box-shadow:inset 0 0 0 1px rgba(255,138,31,.55)}
.drv.bot{opacity:.7;font-weight:500}
.chip{width:16px;height:16px;border-radius:5px;flex:none;box-shadow:inset 0 -3px 0 rgba(0,0,0,.25)}
.drv .tagx{margin-left:auto;font-size:11px;letter-spacing:.1em;color:var(--gold);display:flex;gap:4px;align-items:center}
.dots{display:flex;gap:7px;flex-wrap:wrap}
.dot{width:28px;height:28px;border-radius:9px;border:2px solid transparent;cursor:pointer;box-shadow:inset 0 -4px 0 rgba(0,0,0,.25)}
.dot.on{border-color:#fff;transform:scale(1.1)}
.dot.taken{opacity:.25;cursor:default}
#lobby .main{position:absolute;right:3vw;top:5vh;bottom:5vh;width:min(560px,56vw);padding:22px 24px;display:flex;flex-direction:column;gap:14px}
.cards{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.card{font:inherit;color:inherit;text-align:left;background:rgba(255,255,255,.06);border:2px solid var(--line);border-radius:14px;padding:12px;cursor:pointer;display:flex;flex-direction:column;gap:6px}
.card.on{border-color:var(--accent);background:rgba(255,138,31,.14)}
.card canvas{width:100%;height:110px;border-radius:9px;background:rgba(0,0,0,.28)}
.card b{font-size:16px}
.card small{color:var(--dim);line-height:1.3;font-size:12px}
.opt{display:flex;align-items:center;justify-content:space-between;gap:12px}
.opt label{font-weight:700;font-size:14px}
.cta{margin-top:auto;display:flex;flex-direction:column;gap:8px}
.cta .btn{font-size:20px;padding:16px}

/* hud */
#hud{display:none}
#hud.show{display:block}
.hud-tl{position:absolute;left:2.2vw;top:2.4vh;display:flex;flex-direction:column;gap:6px}
.stat{background:var(--panel);border-radius:12px;padding:7px 14px;border:1px solid var(--line);min-width:170px;display:flex;justify-content:space-between;gap:16px;align-items:baseline}
.stat span{font-size:11px;letter-spacing:.14em;color:var(--dim);font-weight:700}
.stat b{font-size:21px;font-variant-numeric:tabular-nums;font-weight:800}
.stat.lap b{font-size:26px}
.pos{position:absolute;left:50%;top:1.6vh;transform:translateX(-50%);text-align:center;text-shadow:0 4px 0 rgba(0,0,0,.35)}
.pos b{font-size:min(9vw,86px);font-weight:900;font-style:italic;line-height:1}
.pos small{font-size:.5em;margin-left:2px;text-shadow:0 2px 4px #000}
.pos em{display:block;font-style:normal;font-size:15px;letter-spacing:.2em;color:#fff;font-weight:900;margin-top:-4px;text-shadow:0 1px 3px #000,0 0 8px #000,0 0 14px rgba(0,0,0,.8)}
.mini{position:absolute;right:2.2vw;top:2.4vh;width:178px;height:178px;border-radius:16px;overflow:hidden}
.mini canvas{width:100%;height:100%;display:block}
.board{position:absolute;right:2.2vw;top:calc(2.4vh + 192px);width:178px;padding:8px;display:flex;flex-direction:column;gap:3px;border-radius:14px}
.board div{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:700;padding:3px 6px;border-radius:7px}
.board div.me{background:rgba(255,138,31,.28)}
.board div i{font-style:normal;color:var(--dim);width:14px;text-align:right}
.board div span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.speed{position:absolute;left:2.2vw;bottom:3vh;text-shadow:0 3px 0 rgba(0,0,0,.35)}
.speed b{font-size:min(8vw,70px);font-weight:900;font-style:italic;font-variant-numeric:tabular-nums}
.speed small{font-size:15px;color:var(--dim);margin-left:6px;font-weight:700;letter-spacing:.12em}
.speed .bar{width:210px;height:7px;border-radius:5px;background:rgba(255,255,255,.18);margin-top:4px;overflow:hidden}
.speed .bar i{display:block;height:100%;background:linear-gradient(90deg,var(--accent2),var(--accent));width:0}
.itembox{position:absolute;right:2.4vw;bottom:3.2vh;width:104px;height:104px;border-radius:22px;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:2px}
.itembox svg{width:46px;height:46px}
.itembox small{font-size:11px;letter-spacing:.12em;color:var(--dim);font-weight:700}
.itembox.has{border-color:var(--gold);box-shadow:0 0 0 3px rgba(255,210,74,.35),0 16px 50px rgba(0,0,0,.4)}
.itembox.pop{animation:pop .35s}
@keyframes pop{0%{transform:scale(.7)}60%{transform:scale(1.15)}100%{transform:scale(1)}}
.drift{position:absolute;left:50%;bottom:17vh;transform:translateX(-50%);width:240px;height:10px;border-radius:6px;background:rgba(0,0,0,.4);overflow:hidden;opacity:0;transition:opacity .15s}
.drift.on{opacity:1}
.drift i{display:block;height:100%;width:0;background:#fff}
.big{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font-weight:900;font-style:italic;font-size:min(22vw,200px);text-shadow:0 8px 0 rgba(0,0,0,.3),0 0 60px rgba(0,0,0,.4);opacity:0}
.big.show{animation:count .9s ease-out}
@keyframes count{0%{opacity:0;transform:translate(-50%,-50%) scale(1.8)}18%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(.85)}}
.toast{position:absolute;left:50%;top:27%;transform:translateX(-50%);font-size:min(4.4vw,34px);font-weight:900;font-style:italic;text-shadow:0 3px 0 rgba(0,0,0,.4);opacity:0;transition:opacity .2s;white-space:nowrap}
.toast.on{opacity:1}
.wrong{position:absolute;left:50%;top:48%;transform:translateX(-50%);background:var(--bad);color:#fff;padding:10px 26px;border-radius:12px;font-weight:900;letter-spacing:.14em;font-size:26px;display:none;animation:blink .6s infinite alternate}
.wrong.on{display:block}
@keyframes blink{to{opacity:.55}}
.tags{position:absolute;inset:0;overflow:hidden}
.ntag{position:absolute;transform:translate(-50%,-100%);font-size:12px;font-weight:800;padding:2px 8px;border-radius:8px;background:rgba(8,14,28,.7);white-space:nowrap;border-bottom:3px solid #fff}
.watch{position:absolute;left:50%;bottom:4vh;transform:translateX(-50%);padding:10px 20px;border-radius:14px;text-align:center;display:none}
.watch.on{display:block;pointer-events:auto;cursor:pointer}
@media (max-width:600px){.watch{left:auto;right:3vw;transform:none;max-width:58vw;bottom:2vh;font-size:13px}}
.focus{position:absolute;left:50%;top:10vh;transform:translateX(-50%);padding:10px 18px;border-radius:12px;display:none;font-weight:700}
.focus.on{display:block}
.fin{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);text-align:center;display:none;text-shadow:0 5px 0 rgba(0,0,0,.35)}
.fin.on{display:block;animation:count 3.2s ease-out forwards}
.fin b{font-size:min(14vw,120px);font-weight:900;font-style:italic;display:block;line-height:1}
.fin span{font-size:20px;letter-spacing:.2em;font-weight:800}
.hud-hint{position:absolute;left:50%;bottom:calc(3vh + 96px);transform:translateX(-50%);font-size:12px;color:rgba(255,255,255,.85);text-shadow:0 1px 3px #000,0 0 8px #000;white-space:nowrap;opacity:0;pointer-events:none}
.hud-hint.fade{animation:hintfade 16s ease-out forwards}
@keyframes hintfade{0%,80%{opacity:1}100%{opacity:0}}
#hud.spec .itembox,#hud.spec .drift,#hud.spec .hud-hint{display:none}
#hud.spec .stat.lap{opacity:.6}

.touchpad{display:none}
.touchpad.on{display:block}
.touchpad .tp-steer{position:absolute;left:3vw;bottom:3.5vh;display:flex;gap:14px}
.touchpad .tp-acts{position:absolute;right:3vw;bottom:3.5vh;display:grid;grid-template-columns:auto auto;gap:12px;align-items:end}
.tp{pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;font:inherit;font-weight:900;color:#fff;background:rgba(12,18,34,.62);border:2px solid rgba(255,255,255,.35);border-radius:22px;width:84px;height:84px;font-size:16px;letter-spacing:.06em}
.tp.down{background:rgba(255,138,31,.75);border-color:#fff}
.tp-l,.tp-r{width:96px;height:96px;font-size:34px}
.tp-d{width:96px;height:96px}
.tp-x{grid-column:1/3;height:34px;width:auto;font-size:12px;border-radius:12px}
.tp-b{height:96px}
#hud.touch .itembox{pointer-events:auto;bottom:calc(3.5vh + 166px)}
@media (max-width:760px){.tp,.tp-d,.tp-b{width:74px;height:74px}.tp-l,.tp-r{width:80px;height:80px}.touchpad .tp-acts{gap:8px;right:2.5vw}.tp-x{height:34px;width:auto}}

/* results */
#results .box{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(680px,94vw);padding:26px 30px}
#results h2{font-size:34px;margin-bottom:4px}
#results table{width:100%;border-collapse:collapse;margin:14px 0 18px}
#results td,#results th{padding:8px 10px;text-align:left;font-size:15px}
#results th{font-size:11px;letter-spacing:.14em;color:var(--dim)}
#results tr.gone td{opacity:.5}
#results tr.me td{background:rgba(255,138,31,.2)}
#results tr.me td:first-child{border-radius:9px 0 0 9px}#results tr.me td:last-child{border-radius:0 9px 9px 0}
#results td.n{font-weight:900;font-size:19px;width:44px}
#results .nmw{display:flex;align-items:center;gap:8px;white-space:nowrap}
#results .nmw .chip{flex:none;margin-right:0!important}
#results .nmw .pill{margin-left:0}
#results .actions .btn{white-space:nowrap}
#results td.t{font-variant-numeric:tabular-nums}
#results .actions{display:flex;gap:10px;justify-content:space-between;align-items:center}
.sub{color:var(--dim);font-size:14px}
.champ{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 16px}
.champ span{padding:5px 11px;border-radius:9px;background:rgba(255,255,255,.08);font-weight:700;font-size:14px}
.champ span.me{background:rgba(255,138,31,.25)}
.pill{display:inline-block;font-size:10px;letter-spacing:.1em;padding:1px 7px;border-radius:6px;background:rgba(255,255,255,.14);margin-left:6px;vertical-align:middle;font-weight:800}
.banner{position:absolute;left:0;right:0;top:0;padding:10px;text-align:center;background:var(--bad);font-weight:700;display:none;z-index:30}
.banner.on{display:block}
.status.bad{display:none}
.btn:disabled{opacity:.45;cursor:not-allowed;pointer-events:none}
kbd.k{display:inline-block;min-width:18px;padding:1px 6px;margin:0 2px;border-radius:5px;border:1px solid rgba(255,255,255,.5);border-bottom-width:2px;background:rgba(0,0,0,.35);font:inherit;font-weight:800;font-size:11px}
@media (max-width:760px){#lobby .side{left:3vw;right:3vw;width:auto;top:1.5vh;bottom:auto;padding:8px 10px;gap:6px}#lobby .side h3{display:none}.drivers{flex-direction:row;flex-wrap:wrap;max-height:64px;flex:none}.drv{padding:3px 8px;font-size:13px;gap:6px}.dots{gap:5px}.dot{width:22px;height:22px;border-radius:7px}#lobby .main{left:3vw;width:auto;top:calc(1.5vh + 132px);bottom:calc(2vh + 64px);overflow:auto}#lobby .cta{margin-top:14px}.card small{display:none}.card canvas{height:84px}.cta .btn{padding:11px;font-size:17px}.hud-tl .stat{min-width:120px}.board{display:none}
.mini{width:112px;height:112px;border-radius:12px}
.pos{left:2.2vw;top:calc(2.4vh + 168px);transform:none;text-align:left}
.pos b{font-size:44px}.pos em{font-size:11px;margin-top:0}
.speed{bottom:calc(3.5vh + 100px)}.speed b{font-size:44px}.speed .bar{width:150px}
.itembox{width:76px;height:76px;bottom:calc(3.5vh + 100px);right:2.5vw}
#hud.touch .itembox{bottom:calc(3.5vh + 140px)}
.hud-hint{display:none}
#results .box{padding:18px 14px}#results td,#results th{padding:6px 4px;font-size:13px}#results td.n{width:26px;font-size:16px}#results th:nth-child(4),#results td:nth-child(4){display:none}#results .actions .btn{padding:11px 14px;font-size:15px}}
@media (max-height:640px){
#lobby .side{top:2.5vh;bottom:2.5vh;padding:14px}
#lobby .main{top:2.5vh;bottom:2.5vh;padding:14px 18px;gap:9px}
.card canvas{height:70px}.card small{display:none}.card{padding:8px}
.cta .btn{font-size:17px;padding:11px}.cta .hint{display:none}
.seg-b{padding:6px 12px}
.drv{padding:6px 10px}
#results .box{padding:16px 22px}#results td,#results th{padding:4px 8px}#results h2{font-size:26px}
#start .logo{font-size:min(8vw,58px)}
.stat b{font-size:18px}.stat{padding:5px 12px}
}
`;
