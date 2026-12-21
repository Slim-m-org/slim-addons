// The 5v5 screen: plain type with the HUD shadow, team colours from the team marks, sizes from the shared scale.
export const BOMB_CSS = `
.bz{position:fixed;inset:0;pointer-events:none;z-index:6;color:#eaf2ff}
.bz-buy,.bz-board{color:var(--text)}
.bz[hidden],.bz-top[hidden],.bz-money[hidden],.bz [hidden],.bz-money [hidden]{display:none!important}
.bz-top{color:#eaf2ff;display:flex;align-items:flex-start;gap:14px;white-space:nowrap}
.bz-team{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:86px}
.bz-team .row{display:flex;align-items:center;gap:6px}
.bz-team b{font:600 var(--fs-title)/1.1 var(--mono);font-variant-numeric:tabular-nums}
.bz-team span{font-size:var(--fs-caption);font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:rgba(234,242,255,.9)}
.bz-team.mine span{color:#fff}
.bz-pips{display:flex;gap:3px;height:7px}
.bz-pips i{width:10px;height:7px;border-radius:1px;background:currentColor;opacity:.9}
.bz-pips i.out{opacity:.22}
.bz-clock{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:110px}
.bz-clock b{font:600 var(--fs-title)/1.1 var(--mono);font-variant-numeric:tabular-nums}
.bz-clock b.hot{color:#ff8a7a}
.bz-clock small{font-size:var(--fs-ui);font-weight:500;color:rgba(234,242,255,.92)}
.bz-clock small.planted{color:#ffb53c;font-weight:600}
.bz-money{color:#eaf2ff;display:flex;flex-direction:column;gap:2px;margin-bottom:4px}
.bz-money b{font:600 var(--fs-heading)/1.1 var(--mono);color:#8fe39b;font-variant-numeric:tabular-nums}
.bz-money small{font-size:var(--fs-caption);color:rgba(234,242,255,.9)}
.bz-money small.carry{color:#ffb53c;font-weight:600}
.bz-money small.carry::before{content:'';display:inline-block;width:22px;height:11px;margin-right:8px;vertical-align:-1px;border-radius:2px;background:linear-gradient(90deg,#c8b27a 0 30%,#23272e 30% 34%,#c8b27a 34% 64%,#23272e 64% 68%,#c8b27a 68%);box-shadow:inset 0 -3px #3c4a3a,0 0 0 1px #15181c;animation:bz-led 1.2s steps(1) infinite}
@keyframes bz-led{0%{outline:2px solid #ff2a18}50%{outline:2px solid transparent}}
.bz-work{position:absolute;left:50%;top:58%;transform:translateX(-50%);width:240px;text-align:center;font-size:var(--fs-body);text-shadow:var(--hud-shadow)}
.bz-work div{height:5px;margin-top:5px;border-radius:3px;background:rgba(255,255,255,.2);overflow:hidden}
.bz-work div i{display:block;height:100%;background:var(--accent)}
.bz-work.foe div i{background:#ff6a5a}
.bz-prompt{position:absolute;left:50%;top:66%;transform:translateX(-50%);white-space:nowrap;font-size:var(--fs-body);padding:6px 12px;border-radius:8px;background:rgba(10,12,16,.62);text-shadow:var(--hud-shadow)}
.bz-prompt kbd,.bz-buybtn kbd,.bz-buy kbd{display:inline-block;min-width:18px;padding:0 5px;margin-right:6px;border:1px solid rgba(255,255,255,.55);border-radius:4px;background:rgba(0,0,0,.35);font:700 var(--fs-caption) system-ui,sans-serif;text-align:center}
.bz-buybtn{position:absolute;left:50%;bottom:118px;transform:translateX(-50%);pointer-events:auto;min-height:36px;padding:6px 14px;border-radius:var(--r);border:1px solid var(--line);background:rgba(10,12,16,.72);color:#eaf2ff;font:600 var(--fs-ui) system-ui,sans-serif;cursor:pointer}
.bz-buybtn small{margin-left:8px;font-weight:500;color:rgba(234,242,255,.72)}
.bz-end{position:absolute;left:50%;top:22%;transform:translateX(-50%);text-align:center;white-space:nowrap;padding:var(--s2) var(--s5);background:var(--hud);border:1px solid var(--border);border-radius:var(--r);text-shadow:var(--hud-shadow)}
.bz-end b{display:block;font-size:var(--fs-title);font-weight:600}
.bz-end span{font-size:var(--fs-body);color:var(--text)}
.bz-marks{position:absolute;inset:0}
.bz-mark{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;font:700 var(--fs-heading)/1 system-ui,sans-serif;text-shadow:var(--hud-shadow)}
.bz-mark small{font:600 var(--fs-micro) system-ui,sans-serif;letter-spacing:.08em;margin-top:3px;white-space:nowrap}
.bz-mark.site{opacity:.9}
.bz-mark .ring{display:flex;align-items:center;justify-content:center;width:30px;height:30px;border:2px solid currentColor;border-radius:50%;background:rgba(10,12,16,.45)}
.bz-mark.charge{color:#ff6a3d}
.bz-mark.charge i{width:12px;height:12px;border-radius:2px;background:currentColor;box-shadow:0 0 10px currentColor}
.bz-buy{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(760px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;pointer-events:auto;padding:14px 16px;text-shadow:none}
.bz-buy header{display:flex;align-items:center;gap:12px;margin-bottom:10px}
.bz-buy header h2{margin:0;font-size:var(--fs-heading);font-weight:600}
.bz-buy header b{font:600 var(--fs-heading) var(--mono);color:var(--ok)}
.bz-buy header span{flex:1;color:var(--muted);font-size:var(--fs-caption);text-align:right}
.bz-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.bz-grid h3{grid-column:1/-1;margin:6px 0 0;font-size:var(--fs-micro);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);font-weight:600}
.bz-item{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:52px;padding:7px 10px;border-radius:var(--r);border:1px solid var(--line);background:var(--surface-raised);color:var(--text);font:500 var(--fs-ui) system-ui,sans-serif;text-align:left;cursor:pointer}
.bz-item:hover:not(:disabled){border-color:var(--accent)}
.bz-item .name{display:flex;align-items:center;font-weight:600}
.bz-item .price{font:500 var(--fs-caption) var(--mono);color:var(--ok)}
.bz-item.own{border-color:var(--accent);background:var(--accent-soft)}
.bz-item.own .price,.bz-item:disabled .price{color:var(--muted);font-family:system-ui,sans-serif}
.bz-item:disabled{opacity:.55;cursor:default}
.bz-buy footer{display:flex;justify-content:flex-end;margin-top:10px}
.bz-board{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(680px,94vw);max-height:calc(100vh - 24px);overflow:auto;padding:14px 18px;text-shadow:none}
.bz-board h2{display:flex;justify-content:center;align-items:center;gap:12px;margin:0 0 8px;font-size:var(--fs-title);font-weight:600}
.bz-board h2 b{font-family:var(--mono)}
.bz-hist{display:flex;flex-wrap:wrap;gap:3px;justify-content:center;margin:0 0 12px}
.bz-hist i{width:18px;height:18px;border-radius:3px;font:700 var(--fs-micro)/18px system-ui,sans-serif;font-style:normal;text-align:center;color:#111}
.bz-hist i.gap{width:6px;background:none}
.bz-hist i.todo{background:rgba(255,255,255,.1)}
.bz-board table{width:100%;border-collapse:collapse;font-size:var(--fs-ui)}
.bz-board th{text-align:left;font-weight:600;font-size:var(--fs-caption);color:var(--muted);padding:3px 6px}
.bz-board td{padding:3px 6px;border-top:1px solid var(--line)}
.bz-board td.n,.bz-board th.n{text-align:right;font-variant-numeric:tabular-nums}
.bz-board tr.me td{color:var(--accent);font-weight:600}
.bz-board tr.dead td{opacity:.55}
.bz-board tr.teamrow td{border-top:0;padding-top:10px;font-weight:600}
.bz-board .tag{margin-left:6px;font-size:var(--fs-micro);color:var(--muted);font-weight:600;letter-spacing:.06em}
@media(max-width:900px){
.bz-top{gap:8px}
.bz-team{min-width:64px}
.bz-clock{min-width:0}
.bz-clock small{font-size:var(--fs-caption);white-space:normal;max-width:9.5em;text-align:center;line-height:1.2}
}
html.touch .bz-buy kbd,html.touch .bz-buybtn kbd,html.touch .bz-prompt kbd{display:none}
html.touch .bz-prompt{pointer-events:auto;touch-action:none;min-height:44px;display:flex;align-items:center}
html.touch .bz-buybtn{min-height:44px;left:var(--tl);top:calc(104px + env(safe-area-inset-top));bottom:auto;transform:none}
html.touch .bz-work{top:52%}
html.touch .bz-prompt{top:auto;bottom:calc(120px + env(safe-area-inset-bottom))}
@media(max-height:420px){
.bz-buy{padding:8px 12px}
.bz-buy header{margin-bottom:4px}
.bz-grid{gap:4px}
.bz-grid h3{margin:2px 0 0}
.bz-item{min-height:44px;padding:4px 8px;flex-direction:row;align-items:center;justify-content:space-between;gap:6px}
.bz-board h2{font-size:var(--fs-heading);margin-bottom:4px}
.bz-hist{margin-bottom:6px}
.bz-hist i{width:14px;height:14px;line-height:14px}
.bz-board{padding:6px 12px}
.bz-board table{font-size:var(--fs-caption)}
.bz-board th{padding:0 6px}
.bz-board td{padding:0 6px;line-height:16px}
.bz-board tr.teamrow td{padding-top:4px}
}
body:has(#overlay:not(.hidden)) .bz{visibility:hidden}
`;
