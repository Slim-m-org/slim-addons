export const CSS = `
:root{--bg:#06142a;--card:rgba(7,20,42,.88);--line:rgba(255,255,255,.14);--txt:#eaf4ff;--mut:#9db6d1;--acc:#3fe0d0;--acc2:#ff7a59;--good:#7dffb2;--r:16px}
*{box-sizing:border-box}
html,body{margin:0;height:100%;overflow:hidden;background:radial-gradient(ellipse at center,#12365a 0,#050d1a 75%);color:var(--txt);font:600 15px/1.35 "Trebuchet MS","Segoe UI",system-ui,sans-serif;-webkit-user-select:none;user-select:none;touch-action:none}
canvas{position:fixed;inset:0;display:block}
#ui{position:fixed;inset:0;pointer-events:none}
#ui>*{pointer-events:auto}
.hidden{display:none!important}
button{font:inherit;color:inherit;cursor:pointer}
button:focus-visible,input:focus-visible{outline:3px solid #fff;outline-offset:2px}
.btn{border:0;border-radius:14px;padding:12px 22px;font-weight:800;letter-spacing:.02em;background:rgba(255,255,255,.1);border:1px solid var(--line);transition:transform .08s,background .15s,box-shadow .15s}
.btn:hover{background:rgba(255,255,255,.17)}
.btn:active{transform:translateY(1px) scale(.99)}
.btn.primary{background:linear-gradient(180deg,#59f0df,#1fb6cc);color:#03222e;border:0;box-shadow:0 6px 0 #0c6f86,0 14px 28px rgba(0,0,0,.35);font-size:19px;padding:14px 34px}
.btn.primary:hover{background:linear-gradient(180deg,#7bf6e7,#2fc7dc)}
.btn.primary:active{transform:translateY(4px);box-shadow:0 2px 0 #0c6f86,0 8px 16px rgba(0,0,0,.35)}
.btn[disabled]{opacity:.45;cursor:not-allowed;box-shadow:none;transform:none}
.btn.small{padding:8px 14px;font-size:14px}
.icon{display:inline-block;width:20px;height:20px;vertical-align:-4px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.screen{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;padding:24px;background:radial-gradient(ellipse at center,rgba(5,13,26,.15) 0%,rgba(5,13,26,.78) 78%)}
.logo{margin:0;font-weight:900;line-height:.92;letter-spacing:.03em;font-size:clamp(46px,11vw,112px);text-transform:uppercase;color:#fff;text-shadow:0 5px 0 #0a3b5e,0 10px 0 #072a45,0 18px 34px rgba(0,0,0,.5)}
.logo span{display:block;color:var(--acc2);text-shadow:0 5px 0 #8a2d1c,0 10px 0 #5d1d12,0 18px 34px rgba(0,0,0,.5)}
.tag-line{margin:0;color:#cfe3f8;font-size:clamp(15px,2.4vw,20px)}
.row{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
.stats-line{color:var(--mut);font-size:14px;min-height:20px}
.who{color:var(--mut);font-size:14px}
.who b{color:#fff}
.panel,.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);backdrop-filter:blur(10px);box-shadow:0 20px 50px rgba(0,0,0,.45)}
#lobby{position:fixed;right:18px;top:16px;bottom:72px;width:340px;padding:16px;display:flex;flex-direction:column;gap:10px}
#lobby .scroll{flex:1 1 0;min-height:0;overflow:auto;padding-bottom:12px;display:flex;flex-direction:column;gap:10px;padding-right:4px}
#lobby .more{flex:none;display:none;text-align:center;font-size:12px;font-weight:700;color:var(--muted,#a9cdf0)}
#lobby .more.on{display:block;padding-top:6px;border-top:1px solid var(--line)}
#lobby .more::after{content:' \\25BE'}
#lobby .foot{flex:none;display:flex;flex-direction:column;gap:8px}
#lobby .foot .btn.primary{width:100%;font-size:18px;padding:12px}
h2{margin:0;font-size:22px;font-weight:900}
h3{margin:0 0 6px;font-size:13px;letter-spacing:.09em;text-transform:uppercase;color:var(--mut)}
.sub{margin:0;color:var(--mut);font-size:13px;font-weight:600}
#lobby .hint{margin:8px 0 0}ul.roster{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
ul.roster li{display:flex;align-items:center;gap:10px;padding:4px 10px;border-radius:12px;background:rgba(255,255,255,.06)}
.dot{display:inline-block;vertical-align:-2px;width:14px;height:14px;border-radius:50%;flex:none;box-shadow:inset 0 -3px 0 rgba(0,0,0,.25),0 0 0 2px rgba(255,255,255,.25)}
.nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:800}
.pill{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;border-radius:999px;padding:2px 8px;background:rgba(255,255,255,.14);color:#dbeaff}
.pill.you{background:var(--acc);color:#03222e}
.pill.bot{background:rgba(255,255,255,.08);color:var(--mut)}
.wait{display:flex;align-items:center;gap:10px;color:var(--mut);padding:8px 10px;border:1px dashed var(--line);border-radius:12px;font-size:14px}
.wait i{width:8px;height:8px;border-radius:50%;background:var(--acc);animation:pulse 1.2s infinite ease-in-out}
@keyframes pulse{0%,100%{opacity:.25;transform:scale(.7)}50%{opacity:1;transform:scale(1)}}
.seg{display:flex;border:1px solid var(--line);border-radius:12px;overflow:hidden}
.seg button{flex:1;border:0;background:transparent;padding:8px 2px;font-weight:800;font-size:13px;color:var(--mut);white-space:nowrap}
.seg button+button{border-left:1px solid var(--line)}
.seg button[aria-pressed=true]{background:var(--acc);color:#03222e}
.seg button:not([aria-pressed=true]):hover{background:rgba(255,255,255,.1);color:#fff}
.field{display:flex;flex-direction:column;gap:6px}
.step{display:flex;align-items:center;justify-content:space-between;border:1px solid var(--line);border-radius:12px;padding:4px}
.step button{width:38px;height:34px;border:0;border-radius:9px;background:rgba(255,255,255,.1);font-size:20px;font-weight:900}
.step button:hover:not([disabled]){background:rgba(255,255,255,.2)}
.step button[disabled]{opacity:.35;cursor:not-allowed}
.step b{font-size:17px;white-space:nowrap;padding:0 6px}
.step-field{flex-direction:row!important;align-items:center;justify-content:space-between}.step-field h3{margin:0}.step-field .step{flex:1;min-width:150px;max-width:200px}
.hint{font-size:13px;color:var(--mut);margin:0}
.hint kbd,.keys kbd{display:inline-block;min-width:22px;padding:1px 7px;border-radius:7px;border:1px solid rgba(255,255,255,.3);border-bottom-width:3px;background:rgba(255,255,255,.1);color:#fff;font:800 12px "Trebuchet MS",system-ui,sans-serif;text-align:center}
.modal{z-index:30;position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(3,9,20,.62)}
.modal .card{width:min(560px,100%);max-height:calc(100% - 20px);overflow:auto;padding:22px;display:flex;flex-direction:column;gap:16px}
.modal header{display:flex;align-items:center;justify-content:space-between;gap:12px}
.x{width:38px;height:38px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.08);font-size:20px;line-height:1}
.x:hover{background:rgba(255,255,255,.2)}
table{border-collapse:collapse;width:100%}
th,td{padding:8px 8px;text-align:left;border-bottom:1px solid rgba(255,255,255,.08);font-size:14px}
th{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut)}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
tr.champ td{background:rgba(255,227,138,.12)}
tr.champ td:first-child{box-shadow:inset 3px 0 0 #ffe38a}
.champ-name{font-size:clamp(24px,5vw,34px);font-weight:900;text-align:center;margin:0}
.crown{display:block;margin:0 auto;width:56px;height:56px;stroke:#ffe38a;fill:rgba(255,227,138,.2);stroke-width:1.6}
.idle{text-align:center;color:var(--mut);font-size:13px;margin:0}
.awards{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:0}.awards span{padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.08);font-size:13px;font-weight:800}
.slider{display:grid;grid-template-columns:1fr auto;gap:6px 12px;align-items:center}
.slider label{font-weight:800}
.slider output{color:var(--mut);font-variant-numeric:tabular-nums;min-width:38px;text-align:right}
input[type=range]{grid-column:1/-1;width:100%;accent-color:var(--acc);height:28px;margin:0}
.topbar{z-index:10;position:fixed;right:12px;bottom:12px;display:flex;gap:8px}
.topbar .btn{padding:9px 11px;background:rgba(7,20,42,.8)}
.chip{position:fixed;left:12px;bottom:12px;padding:6px 12px;border-radius:999px;background:rgba(7,20,42,.8);border:1px solid var(--line);font-size:12px;color:var(--mut);display:flex;gap:8px;align-items:center}
.chip i{width:8px;height:8px;border-radius:50%;background:var(--good)}
.chip.warn i{background:#ffd166}
.chip.bad i{background:#ff6b6b}
.banner{position:fixed;left:50%;top:70px;transform:translateX(-50%);padding:9px 18px;border-radius:999px;background:rgba(255,209,102,.95);color:#2b1d00;font-weight:800}
.help-grid{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;align-items:center}
.keys{display:flex;gap:6px;flex-wrap:wrap}
.pk{display:grid;grid-template-columns:44px 1fr;gap:12px;align-items:center}
.pk svg{width:44px;height:44px}
.pk b{display:block}
.pk span{color:var(--mut);font-size:13px}
.big-msg{text-align:center;padding:10px 4px}
.big-msg p{margin:8px 0 0;color:var(--mut)}
#stick{position:fixed;width:124px;height:124px;border-radius:50%;border:2px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);display:none;pointer-events:none}
#knob{position:absolute;left:36px;top:36px;width:52px;height:52px;border-radius:50%;background:rgba(255,255,255,.55);box-shadow:0 4px 12px rgba(0,0,0,.4)}
#tbtns{position:fixed;right:14px;bottom:70px;display:none;flex-direction:column;gap:12px;align-items:flex-end}
body.touch.playing #tbtns{display:flex}
#tbtns button{width:84px;height:84px;border-radius:50%;border:3px solid rgba(255,255,255,.5);background:rgba(63,224,208,.35);font-weight:900;letter-spacing:.04em;font-size:15px}
#tbtns button#tuse{width:62px;height:62px;background:rgba(125,255,178,.3);font-size:12px}
@media (min-width:901px){.screen{align-items:flex-start;text-align:left;padding-left:max(28px,6vw);width:min(640px,48vw);background:linear-gradient(90deg,rgba(5,13,26,.9) 0,rgba(5,13,26,.7) 70%,rgba(5,13,26,0))}.screen .row{justify-content:flex-start}}
@media (max-width:900px){
.screen{justify-content:flex-end;padding-bottom:max(18px,4vh);background:linear-gradient(0deg,rgba(5,13,26,.92) 0,rgba(5,13,26,.8) 45%,rgba(5,13,26,0) 72%)}
.logo{font-size:clamp(40px,12vw,84px)}
#lobby{right:0;left:0;top:auto;bottom:0;width:auto;height:54%;border-radius:20px 20px 0 0;padding:14px 16px}
#lobby .scroll{padding-bottom:10px}
#lobby .foot .hint{display:none}
ul.roster{display:grid;grid-template-columns:1fr 1fr;gap:4px}
ul.roster li{padding:3px 8px;min-width:0}
.topbar{bottom:auto;top:78px;right:8px}
.chip{display:none}
}
@media (max-width:600px){.help-grid{grid-template-columns:1fr;gap:4px}.modal .card{padding:16px;padding-top:max(16px,env(safe-area-inset-top))}.modal{align-items:flex-start;padding-top:70px}.modal .card{max-height:calc(100% - 12px)}}
@media (min-width:700px) and (max-height:560px){#lobby{left:auto;right:12px;top:12px;bottom:60px;width:min(340px,42vw);height:auto;border-radius:var(--r);padding:12px}.topbar{top:auto;bottom:12px;right:12px}}
@media (max-height:560px){ul.roster{display:grid;grid-template-columns:1fr 1fr}#lobby .sub{display:none}#lobby .scroll{gap:6px}ul.roster{gap:2px}ul.roster li{padding:2px 10px}#lobby h2{font-size:18px}.logo{font-size:clamp(34px,9vw,64px)}.screen{gap:10px}}
@media (prefers-reduced-motion:reduce){.wait i{animation:none}}
`;
