export const CSS = `
:root{--panel:var(--hud);--line:var(--border);--dim:var(--text-2);--bad:var(--danger-border);--good:var(--ok)}
*{margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:var(--surface-sunken);user-select:none;-webkit-user-select:none}
canvas#gl{position:fixed;inset:0;width:100%;height:100%;display:block;outline:none}
#ui{position:fixed;inset:0;pointer-events:none}
#ui>*{pointer-events:none}
.screen{position:absolute;inset:0;display:none}
.screen.show{display:block}
.screen.show *{pointer-events:auto}
.title{font-weight:600}
.btn:focus-visible,.card:focus-visible,.dot:focus-visible,input[type=range]:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.panel{background:var(--hud);border:1px solid var(--border);border-radius:var(--r-lg)}
.hint{color:var(--text-2);font-size:var(--fs-caption)}
kbd{display:inline-block;min-width:22px;padding:1px 6px;margin:0 2px;border-radius:var(--r-sm);background:var(--surface-raised);border:1px solid var(--border-strong);font:500 var(--fs-caption)/18px var(--mono);text-align:center}

/* start */
#start .hero{position:absolute;left:6vw;top:50%;transform:translateY(-52%);width:min(520px,88vw)}
#start .logo{font-size:min(8vw,48px);line-height:1.1}
#start .logo b{display:block;color:var(--accent);font-size:1em}
#start .tag{margin:var(--s3) 0 var(--s6);color:var(--text-2);font-size:var(--fs-body);max-width:430px;line-height:1.45}
#start .menu{display:flex;flex-direction:column;gap:12px;width:300px}
#start .menu .ui-btn{justify-content:flex-start;min-height:44px;font-size:var(--fs-body)}
#start .foot{position:absolute;left:6vw;bottom:4vh;display:flex;flex-direction:column;gap:8px;align-items:flex-start;max-width:88vw}
#start .foot .hint,#start .foot .status{color:var(--text)}
#start .foot,#start .foot *{pointer-events:none}
#start .stripe{position:absolute;left:0;top:0;bottom:0;width:min(640px,100vw);background:linear-gradient(90deg,rgba(15,17,19,.88),rgba(15,17,19,.6) 70%,transparent)}
.light #start .stripe{background:linear-gradient(90deg,rgba(255,255,255,.9),rgba(255,255,255,.65) 70%,transparent)}
#lobby.guest .card:disabled,#lobby.guest .ui-seg button:disabled{opacity:.55;cursor:default}
.status{display:inline-flex;align-items:center;gap:var(--s2);font-size:var(--fs-caption);color:var(--text-2)}
.status i{width:8px;height:8px;border-radius:50%;background:var(--ok)}
.status.bad i{background:var(--danger-border)}
.status.wait i{background:var(--warn)}

/* modal */
.modal{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:var(--scrim);z-index:20}
.modal.show{display:flex}
.modal.show,.modal.show *{pointer-events:auto}
.modal .box{width:min(560px,94vw);max-height:92vh;overflow:auto;padding:var(--s6);background:var(--surface-raised)}
.modal h2{font-size:var(--fs-heading);margin-bottom:var(--s4)}
.modal .row{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:var(--s3) 0;border-bottom:1px solid var(--border)}
.modal .row:last-of-type{border-bottom:0}
.modal .row label{font-weight:500}
.modal .row small{display:block;color:var(--text-2);font-weight:400;margin-top:2px}
.modal .actions{margin-top:18px;display:flex;justify-content:flex-end;gap:10px;position:sticky;bottom:calc(-1 * var(--s6));padding:var(--s3) 0 var(--s6);margin-bottom:calc(-1 * var(--s6));background:var(--surface-raised);z-index:1}
input[type=range]{width:200px;flex:none;accent-color:var(--accent);height:24px;cursor:pointer}
.ui-seg{display:inline-flex;flex-wrap:nowrap}
.ui-seg>button{flex:none;padding:0 var(--s3);min-height:32px;font-size:var(--fs-ui)}
.modal .row>.ui-seg,.opt>.ui-seg{flex:none}
@media (max-width:520px){.modal .row{flex-wrap:wrap;gap:8px 20px}.modal .row>input[type=range]{flex:1 1 140px;width:140px;min-width:0}}
.keys{display:grid;grid-template-columns:auto 1fr;gap:9px 16px;align-items:center;margin-bottom:14px}
.keys span.k{text-align:right;white-space:nowrap}
.items{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:10px 0 4px}
.items div{background:var(--surface-sunken);border:1px solid var(--border);border-radius:var(--r-lg);padding:var(--s3);font-size:var(--fs-caption);color:var(--text-2);line-height:1.35}
.items b{display:flex;align-items:center;gap:var(--s2);color:var(--text);font-size:var(--fs-ui);font-weight:500;margin-bottom:var(--s1)}
@media (max-width:760px){.items{grid-template-columns:repeat(2,1fr)}}
.rec{margin-top:6px}
.rec h3{font-size:var(--fs-caption);font-weight:500;color:var(--text-2);margin:var(--s3) 0 var(--s2)}
.rec li{list-style:none;display:flex;justify-content:space-between;padding:var(--s2) var(--s3);border-top:1px solid var(--border);font:var(--fs-ui) var(--mono)}
.rec li.me{background:var(--accent-soft)}

/* lobby */
#lobby .side{position:absolute;left:3vw;top:5vh;bottom:5vh;width:min(330px,36vw);padding:var(--s5);background:var(--surface-raised);display:flex;flex-direction:column;gap:12px}
#lobby .side h3,#lobby .main h3{font-size:var(--fs-caption);font-weight:500;color:var(--text-2)}
.drivers{display:flex;flex-direction:column;gap:6px;overflow:auto;flex:1}
.drv{display:flex;align-items:center;gap:var(--s3);min-height:36px;padding:var(--s1) var(--s2);border-top:1px solid var(--border);font-weight:500}
.drv.me{background:var(--accent-soft)}
.drv.bot{color:var(--text-2)}
.chip{width:12px;height:12px;border-radius:3px;flex:none}
.drv .tagx{margin-left:auto;font-size:var(--fs-micro);color:var(--text-2);display:flex;gap:var(--s1);align-items:center}
.dots{display:flex;gap:7px;flex-wrap:wrap}
.dot{width:28px;height:28px;border-radius:var(--r);border:2px solid transparent;cursor:pointer;padding:0}
.dot.on{border-color:var(--text);box-shadow:0 0 0 2px var(--surface-raised) inset}
.dot.taken{opacity:.25;cursor:default}
#lobby .main{position:absolute;right:3vw;top:5vh;bottom:5vh;width:min(560px,56vw);padding:var(--s5);background:var(--surface-raised);display:flex;flex-direction:column;gap:14px}
.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.card{font:inherit;color:inherit;text-align:left;background:var(--surface-sunken);border:1px solid var(--border);border-radius:var(--r-lg);padding:var(--s3);cursor:pointer;display:flex;flex-direction:column;gap:var(--s2)}
.card:hover:not(.on){background:var(--surface-hover)}
.card.on{border-color:var(--accent);background:var(--accent-soft)}
.card canvas{width:100%;height:110px;border-radius:var(--r);background:var(--surface)}
.card b{font-size:var(--fs-ui);font-weight:600}
.card small{color:var(--text-2);line-height:1.3;font-size:var(--fs-caption)}
.opt{display:flex;align-items:center;justify-content:space-between;gap:12px}
.opt label{font-weight:500;font-size:var(--fs-ui)}
.cta{margin-top:auto;display:flex;flex-direction:column;gap:8px}
.cta .ui-btn{width:100%}

/* hud */
#hud{display:none}
#hud.show{display:block}
.hud-tl{position:absolute;left:2.2vw;top:2.4vh;display:flex;flex-direction:column;gap:var(--s2)}
.stat{background:var(--hud);border-radius:var(--r);padding:var(--s2) var(--s3);border:1px solid var(--border);min-width:170px;display:flex;justify-content:space-between;gap:var(--s4);align-items:baseline}
.stat span{font-size:var(--fs-caption);color:var(--text-2);font-weight:500}
.stat b{font:500 var(--fs-heading) var(--mono)}
.stat.lap b{font-size:var(--fs-heading)}
.pos{position:absolute;left:50%;top:1.6vh;transform:translateX(-50%);text-align:center;padding:var(--s2) var(--s4);background:var(--hud);border:1px solid var(--border);border-radius:var(--r)}
.pos b{font:500 min(9vw,56px)/1 var(--mono)}
.pos small{font-size:.45em;margin-left:2px;color:var(--text-2)}
.pos em{display:block;font-style:normal;font-size:var(--fs-caption);color:var(--text-2);font-weight:500;margin-top:2px}
.mini{position:absolute;right:2.2vw;top:2.4vh;width:178px;height:178px;border-radius:var(--r-lg);overflow:hidden}
.mini canvas{width:100%;height:100%;display:block}
.board{position:absolute;right:2.2vw;top:calc(2.4vh + 192px);width:178px;padding:var(--s2);display:flex;flex-direction:column;gap:2px;border-radius:var(--r-lg)}
.board div{display:flex;align-items:center;gap:var(--s2);font-size:var(--fs-caption);font-weight:500;padding:2px var(--s2);border-radius:var(--r-sm)}
.board div.me{background:var(--accent-soft)}
.board div i{font:var(--fs-caption) var(--mono);font-style:normal;color:var(--text-2);width:14px;text-align:right}
.board div span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.endclock{position:absolute;left:50%;top:calc(1.6vh + 96px);transform:translateX(-50%);opacity:0;transition:opacity .2s;pointer-events:none;white-space:nowrap;padding:var(--s1) var(--s3);border-radius:var(--r);background:var(--hud);border:1px solid var(--border);font:500 var(--fs-body) var(--mono)}
.endclock.on{opacity:1}
.endclock.urgent{border-color:var(--danger-border);color:var(--text)}
.speed{position:absolute;left:2.2vw;bottom:3vh;padding:var(--s2) var(--s4);background:var(--hud);border:1px solid var(--border);border-radius:var(--r)}
.speed b{font:500 min(8vw,44px)/1.1 var(--mono)}
.speed small{font-size:var(--fs-caption);color:var(--text-2);margin-left:var(--s2);font-weight:500}
.speed .bar{width:180px;height:6px;border-radius:99px;background:var(--surface-hover);margin-top:var(--s2);overflow:hidden}
.speed .bar i{display:block;height:100%;background:var(--accent);width:0}
.itembox{position:absolute;right:2.4vw;bottom:3.2vh;width:96px;height:96px;border-radius:var(--r-lg);display:flex;align-items:center;justify-content:center;flex-direction:column;gap:2px}
.itembox svg{width:40px;height:40px}
.itembox small{font-size:var(--fs-micro);color:var(--text-2);font-weight:500}
.itembox.has{border-color:var(--accent)}
.itembox.pop{animation:pop .2s}
@keyframes pop{0%{transform:scale(.9)}100%{transform:scale(1)}}
.drift{position:absolute;left:50%;bottom:calc(3vh + 134px);transform:translateX(-50%);width:240px;height:6px;border-radius:99px;background:var(--hud);border:1px solid var(--border);box-sizing:content-box;opacity:0;transition:opacity .1s}
.drift.on{opacity:1}
.drift i{display:block;height:100%;width:0;background:var(--text);border-radius:99px}
.drift b{position:absolute;top:-3px;bottom:-3px;width:2px;margin-left:-1px;background:var(--text);opacity:.7;border-radius:1px}
.big{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);font:500 min(22vw,160px)/1 var(--mono);opacity:0}
.big.show{animation:count .9s ease-out}
@keyframes count{0%{opacity:0;transform:translate(-50%,-50%) scale(1.3)}18%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(.9)}}
.toast{position:absolute;left:50%;top:22vh;transform:translateX(-50%);font-size:var(--fs-heading);font-weight:600;opacity:0;transition:opacity .2s;white-space:nowrap;padding:var(--s2) var(--s4);border-radius:var(--r);background:var(--hud);border:1px solid var(--border)}
.toast.on{opacity:1}
.wrong{position:absolute;left:50%;top:48%;transform:translateX(-50%);background:var(--danger-soft);border:1px solid var(--danger-border);color:var(--danger);padding:var(--s2) var(--s5);border-radius:var(--r);font-weight:600;font-size:var(--fs-body);display:none}
.wrong.on{display:block}
.alert{position:absolute;left:50%;top:30vh;transform:translateX(-50%);background:var(--danger);border:1px solid var(--danger-border);color:#fff;padding:var(--s2) var(--s5);border-radius:var(--r);font-weight:600;font-size:var(--fs-body);white-space:nowrap;display:none;animation:alert var(--pulse,.6s) ease-in-out infinite alternate}
.alert.on{display:block}
@keyframes alert{from{opacity:.78}to{opacity:1}}
.tags{position:absolute;inset:0;overflow:hidden}
.ntag{position:absolute;transform:translate(-50%,-100%);font-size:var(--fs-caption);font-weight:500;padding:1px var(--s2);border-radius:var(--r-sm);background:var(--hud);white-space:nowrap;border-bottom:2px solid #fff}
.watch{position:absolute;left:50%;bottom:4vh;transform:translateX(-50%);padding:var(--s3) var(--s5);text-align:center;display:none}
.watch.on{display:block;pointer-events:auto;cursor:pointer}
@media (max-width:600px){.watch{left:auto;right:3vw;transform:none;max-width:58vw;bottom:2vh;font-size:var(--fs-caption)}}
.focus{position:absolute;left:50%;top:10vh;transform:translateX(-50%);padding:var(--s2) var(--s4);display:none;font-weight:500}
.focus.on{display:block}
.fin{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);text-align:center;display:none}
.fin.on{display:block;animation:count 3.2s ease-out forwards}
.fin b{font:500 min(14vw,96px)/1 var(--mono);display:block}
.fin span{font-size:var(--fs-body);color:var(--text-2);font-weight:500}
.hud-hint{position:absolute;left:50%;bottom:calc(3vh + 96px);transform:translateX(-50%);font-size:var(--fs-caption);color:var(--text);white-space:nowrap;opacity:0;pointer-events:none;padding:var(--s1) var(--s3);border-radius:var(--r);background:var(--hud)}
.hud-hint.fade{animation:hintfade 16s ease-out forwards}
@keyframes hintfade{0%,80%{opacity:1}100%{opacity:0}}
#hud.spec .itembox,#hud.spec .drift,#hud.spec .hud-hint{display:none}
#hud.spec .stat.lap{opacity:.6}

.touchpad{display:none}
.touchpad.on{display:block}
.touchpad .tp-steer{position:absolute;left:3vw;bottom:3.5vh;display:flex;gap:14px}
.touchpad .tp-acts{position:absolute;right:3vw;bottom:3.5vh;display:grid;grid-template-columns:auto auto;gap:12px;align-items:end}
.tp{pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;font:inherit;font-weight:600;color:var(--text);background:var(--hud);border:1px solid var(--border-strong);border-radius:var(--r-lg);width:84px;height:84px;font-size:var(--fs-body)}
.tp.down{background:var(--accent);color:var(--accent-on);border-color:var(--accent)}
.tp-wheel{pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;position:relative;width:228px;height:96px;background:var(--hud);border:1px solid var(--border-strong);border-radius:var(--r-lg)}
.tp-wheel .tp-mid{position:absolute;left:50%;top:22px;bottom:22px;width:2px;margin-left:-1px;background:var(--border-strong)}
.tp-wheel .tp-thumb{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:var(--text-2);opacity:.55;transform:translateX(calc(var(--x,0) * 83px))}
.tp-wheel.down .tp-thumb{background:var(--accent);opacity:1}
.tp-d{width:96px;height:96px}
.tp-x{grid-column:1/3;height:34px;width:auto;font-size:12px;border-radius:12px}
.tp-b{height:96px}
#hud.touch .itembox{pointer-events:auto;bottom:calc(3.5vh + 166px)}
@media (max-width:760px){.tp,.tp-d,.tp-b{width:74px;height:74px}.tp-wheel{width:176px;height:80px}.tp-wheel .tp-thumb{width:48px;height:48px;margin:-24px 0 0 -24px;transform:translateX(calc(var(--x,0) * 64px))}.touchpad .tp-acts{gap:8px;right:2.5vw}.tp-x{height:34px;width:auto}}

/* results */
#results .box{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(640px,94vw);padding:var(--s6);background:var(--surface-raised)}
#results h2{font-size:var(--fs-title);margin-bottom:var(--s1)}
#results table{width:100%;border-collapse:collapse;margin:14px 0 18px}
#results td,#results th{padding:8px 10px;text-align:left;font-size:15px}
#results th{font-size:var(--fs-caption);font-weight:500;color:var(--text-2)}
#results tr.gone td{opacity:.5}
#results tr.me td{background:var(--accent-soft)}
#results td{border-top:1px solid var(--border)}
#results td .gap{display:block;color:var(--text-2);font:var(--fs-caption) var(--mono)}
#results td.n{font:500 var(--fs-body) var(--mono);width:44px}
#results .nmw{display:flex;align-items:center;gap:8px;white-space:nowrap}
#results .nmw .chip{flex:none;margin-right:0!important}
#results .nmw .pill{margin-left:0}
#results .actions .btn{white-space:nowrap}
#results td.t{font-family:var(--mono)}
#results .actions{display:flex;gap:10px;justify-content:space-between;align-items:center}
.sub{color:var(--text-2);font-size:var(--fs-ui)}
.champ{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 16px}
.champ span{padding:5px 11px;border-radius:99px;background:var(--surface-hover);font-weight:500;font-size:var(--fs-caption)}
.champ span.me{background:var(--accent-soft);color:var(--accent)}
.pill{display:inline-block;font-size:var(--fs-micro);padding:1px var(--s2);border-radius:99px;background:var(--surface-hover);color:var(--text-2);margin-left:var(--s2);vertical-align:middle;font-weight:500}
.banner{position:absolute;left:0;right:0;top:0;padding:var(--s2);text-align:center;background:var(--danger-soft);border-bottom:1px solid var(--danger-border);color:var(--danger);font-weight:500;display:none;z-index:30}
.banner.on{display:block}
.status.bad{display:none}
.btn:disabled{opacity:.45;cursor:not-allowed;pointer-events:none}
kbd.k{min-width:18px;font-size:var(--fs-micro);padding:0 5px}
@media (max-width:760px){#lobby .side{left:3vw;right:3vw;width:auto;top:1.5vh;bottom:auto;padding:8px 10px;gap:6px}#lobby .side h3{display:none}.drivers{flex-direction:row;flex-wrap:wrap;max-height:64px;flex:none}.drv{padding:3px 8px;font-size:13px;gap:6px}.dots{gap:5px}.dot{width:22px;height:22px;border-radius:7px}#lobby .main{left:3vw;width:auto;top:calc(1.5vh + 132px);bottom:calc(2vh + 64px);overflow:auto}#lobby .cta{margin-top:14px}.card small{display:none}.card canvas{height:70px}.card b{font-size:var(--fs-caption)}.card{padding:8px;gap:6px}.cta .btn{padding:11px;font-size:17px}.hud-tl .stat{min-width:120px}.board{display:none}
.mini{width:112px;height:112px;border-radius:12px}
.pos{left:2.2vw;top:calc(2.4vh + 168px);transform:none;text-align:left}
.pos b{font-size:44px}.pos em{font-size:11px;margin-top:0}
.speed{bottom:calc(3.5vh + 100px)}.drift{bottom:calc(3.5vh + 186px);width:190px}.speed b{font-size:44px}.speed .bar{width:150px}
.itembox{width:76px;height:76px;bottom:calc(3.5vh + 100px);right:2.5vw}
#hud.touch .itembox{bottom:calc(3.5vh + 140px)}
.hud-hint{display:none}
#results .box{padding:18px 14px}#results td,#results th{padding:6px 4px;font-size:13px}#results td.n{width:26px;font-size:16px}#results th:nth-child(4),#results td:nth-child(4){display:none}#results .actions .btn{padding:11px 14px;font-size:15px}}
@media (max-height:640px) and (min-width:761px){
#lobby .side{top:2.5vh;bottom:2.5vh;padding:14px}
#lobby .main{top:2.5vh;bottom:2.5vh;padding:14px 18px;gap:9px}
}
@media (max-height:640px){
.card canvas{height:70px}.card small{display:none}.card{padding:8px}
.cta .btn{font-size:17px;padding:11px}.cta .hint{color:var(--text-2);font-size:var(--fs-caption)}
.seg-b{padding:6px 12px}
.drv{padding:6px 10px}
#results .box{padding:16px 22px}#results td,#results th{padding:4px 8px}#results h2{font-size:26px}
#start .logo{font-size:min(8vw,58px)}
.stat b{font-size:18px}.stat{padding:5px 12px}
}
@media (max-width:760px){.focus{top:34vh}}
@media (max-height:520px){
.board,.hud-hint{display:none}
.mini{width:96px;height:96px;border-radius:12px}
.hud-tl .stat{min-width:120px;padding:3px 10px}.stat b,.stat.lap b{font-size:16px}
.pos{padding:2px 12px}.pos b{font-size:32px}.pos em{display:none}.endclock{top:calc(1.6vh + 46px);font-size:var(--fs-caption)}
.speed{left:50%;right:auto;transform:translateX(-50%);bottom:2vh;padding:4px 14px}.speed b{font-size:28px}.speed .bar{width:110px;margin-top:2px}
.itembox,#hud.touch .itembox{width:64px;height:64px;right:2.5vw;top:calc(2.4vh + 104px);bottom:auto}
.itembox svg{width:30px;height:30px}
.touchpad .tp-steer{left:2vw;bottom:2.5vh;gap:10px}.touchpad .tp-acts{right:2vw;bottom:2.5vh;gap:8px}
.tp,.tp-d,.tp-b{width:74px;height:74px}.tp-wheel{height:74px}.tp-x{height:30px;width:auto}
.drift{bottom:calc(2vh + 64px)}
#start .hero{left:4vw;top:0;bottom:0;width:92vw;transform:none;display:grid;grid-template-columns:minmax(0,1fr) 280px;grid-template-rows:1fr auto 1fr;column-gap:4vw;align-content:center}
#start .logo{grid-column:1;grid-row:2;font-size:34px;align-self:end}
#start .tag{grid-column:1;grid-row:3;margin:8px 0 0;font-size:var(--fs-ui);align-self:start}
#start .menu{grid-column:2;grid-row:1/4;align-self:center;width:auto;gap:8px}
#start .menu .ui-btn{min-height:42px}
#start .foot{bottom:2vh;max-width:50vw}
#start .stripe{width:100vw}
}

/* second pass */
.dot.taken{position:relative;opacity:.5;filter:grayscale(.7);cursor:not-allowed;border:2px dashed var(--text-2)}
.dot.taken::after{content:"";position:absolute;inset:2px;background:linear-gradient(to top right,transparent 45%,var(--text) 46% 54%,transparent 55%)}
.board div.away{opacity:.55}
.board div small{font-size:var(--fs-micro);color:var(--text-2);font-weight:500}
.boostpop{position:absolute;left:50%;bottom:calc(3vh + 190px);transform:translateX(-50%);font:600 var(--fs-heading) var(--mono);opacity:0;pointer-events:none;text-shadow:0 1px 3px rgba(0,0,0,.55)}
.boostpop.show{animation:bpop .9s ease-out}
@keyframes bpop{0%{opacity:0;transform:translate(-50%,8px) scale(.9)}15%{opacity:1;transform:translate(-50%,0) scale(1)}70%{opacity:1}100%{opacity:0;transform:translate(-50%,-14px)}}
#results .newbest{margin:var(--s2) 0 0;font:600 var(--fs-ui) var(--mono);color:var(--accent)}
#results .choosing{text-align:right;margin-top:var(--s2)}
.modal .box{scrollbar-width:thin;scrollbar-color:var(--text-2) transparent;overscroll-behavior:contain}
.modal .box::-webkit-scrollbar{width:8px}
.modal .box::-webkit-scrollbar-thumb{background:var(--text-2);border-radius:99px}
#how .box{width:min(780px,96vw)}
#how .items{grid-template-columns:repeat(4,1fr);gap:8px}
#how .items div{padding:var(--s2) var(--s3)}
#how .keys{gap:6px 16px;margin-bottom:10px}
@media (max-height:760px){#how .box{padding:var(--s4) var(--s5)}#how h2{margin-bottom:var(--s2)}#how .actions{margin-top:var(--s2);padding:var(--s2) 0 var(--s4);bottom:calc(-1 * var(--s4));margin-bottom:calc(-1 * var(--s4))}}
@media (max-width:760px){#how .items{grid-template-columns:repeat(2,1fr)}
#lobby .side h3:last-of-type{display:block}
.pos{left:auto;right:2.2vw;top:calc(2.4vh + 124px);text-align:right}}
@media (max-height:520px){
.modal .box{max-height:100dvh;height:auto;width:min(720px,96vw);padding:var(--s3) var(--s5);border-radius:0}
.modal .actions{bottom:calc(-1 * var(--s3));padding:var(--s2) 0 var(--s3);margin-bottom:calc(-1 * var(--s3));margin-top:var(--s3)}
.modal h2{margin-bottom:var(--s2)}
#how .items{grid-template-columns:repeat(4,1fr)}
#lobby .cta .hint{display:none}
#lobby .main{overflow:auto;scrollbar-width:thin;scrollbar-color:var(--text-2) transparent}
.pos{display:flex;align-items:baseline;gap:6px}
.pos em{display:block;margin:0;font-size:12px}
#hud.touch .itembox{top:auto;bottom:2.5vh;right:calc(2vw + 164px);width:74px;height:74px}
}
@media (max-width:760px) and (min-height:700px){
#lobby .main{gap:20px;padding:var(--s6) var(--s5)}
.card canvas{height:130px}.card b{font-size:var(--fs-ui)}
#lobby .cta{margin-top:auto}
.hud-tl{gap:4px}.endclock{left:2.2vw;transform:none;top:calc(2.4vh + 118px);max-width:calc(95vw - 110px);white-space:normal;font-size:var(--fs-caption)}#hud.touch .hud-hint{display:block;bottom:calc(2.5vh + 215px);max-width:90vw;white-space:normal;text-align:center}.hud-tl .stat{min-width:116px;padding:4px 10px}.hud-tl .stat b,.hud-tl .stat.lap b{font-size:15px}.hud-tl .stat span{font-size:12px}
}
#results .box{max-height:96vh;overflow:auto}
#results .actions{position:sticky;bottom:calc(-1 * var(--s6));background:var(--surface-raised);padding-top:var(--s2)}
@media (max-height:520px){
#results .box{padding:12px 22px 0}#results td,#results th{padding:3px 8px}#results h2{font-size:22px}#results table{margin:8px 0 6px}
#results td .gap{display:inline;margin-left:8px}
#results .actions{bottom:0;padding:8px 0 12px}
#hud.touch .hud-hint{display:block;bottom:calc(2vh + 84px);white-space:nowrap}
}
`;
