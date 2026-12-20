// Timed here and not by the end of the animation, which never comes for someone who turned motion off.
export const POP_MS = 1500;
// How long the extra lines stay after the wave or the phase changed.
export const DETAIL_MS = 2500;

// The survival screen: plain type with a shadow and one accent, every part in a slot that slots.ts places.
export const CSS = `
.sv{position:fixed;inset:0;pointer-events:none;font:600 15px system-ui,sans-serif;color:#eaf2ff;text-shadow:0 1px 3px #000,0 0 8px rgba(0,0,0,.75);z-index:6}
.sv[hidden]{display:none}
.svt-wave{text-align:center;font-size:16px;letter-spacing:.06em;white-space:nowrap}
.svt-wave b{font-weight:700;color:var(--accent)}
.svt-wave small{display:block;margin-top:4px;font-size:13px;font-weight:500}
.svt-ready{pointer-events:auto}
html.touch .svt-ready{display:inline-block;padding:10px 14px;margin:-8px -14px}
.svt-wave i{font-style:normal;opacity:.75;font-weight:500}
.svt-wave .bar{width:200px;height:3px;margin:4px auto 0;background:rgba(255,255,255,.2);border-radius:2px;overflow:hidden}
.svt-wave .bar div{height:100%;background:var(--accent)}
.svt-boss{width:min(420px,70vw);font-size:13px;letter-spacing:.14em}
.svt-boss div{position:relative;height:7px;margin-top:3px;background:rgba(255,255,255,.18);border-radius:4px;overflow:hidden}
.svt-boss div div{height:100%;margin:0;border:0;border-radius:0;background:#ff5a2a}
.svt-boss i{position:absolute;top:0;bottom:0;width:2px;background:rgba(0,0,0,.7)}
.svt-status{text-align:center;font-size:22px;color:#ff8a7a;text-shadow:0 0 3px #000,0 1px 8px #000,0 0 18px rgba(0,0,0,.9)}
.svt-status.watch{font-size:15px;color:#eaf2ff}
.svt-status .bar{width:180px;height:4px;margin:5px auto 0;background:rgba(255,255,255,.2);border-radius:2px;overflow:hidden}
.svt-status .bar div{height:100%;background:#ff6a5a}
.svt-detail{text-align:center;font-size:13px;font-weight:500;opacity:.85;line-height:1.4}
.svt-detail:empty{display:none}
.svt-team{display:flex;flex-direction:column;gap:2px;font-size:14px}
.svt-team div{display:flex;gap:10px;justify-content:space-between;min-width:120px;white-space:nowrap}
.svt-team div.me{color:var(--accent)}
.svt-team div.dn{color:#ff8a7a}
.svt-team div.out{opacity:.5}
.svt-team small{font-size:12px;font-weight:500;opacity:.8}
.svt-pts{font-size:13px;letter-spacing:.06em;font-variant-numeric:tabular-nums}
.svt-pts b{font-size:22px;margin-right:6px}
.svt-pts i{font-style:normal;opacity:.7;font-weight:500}
.svt-pts .perks{display:flex;gap:6px;align-items:center;margin-top:4px}
.svt-pts small{font-size:12px}
.perk{vertical-align:middle;margin-right:6px;filter:drop-shadow(0 1px 2px #000)}
.svt-prompt{position:absolute;left:50%;top:60%;transform:translateX(-50%);white-space:nowrap;font-size:16px;text-align:center;padding:6px 12px;border-radius:8px;background:rgba(10,12,16,.62)}
.svt-prompt.no{color:#ff9b8f}
.svt-prompt b{color:var(--accent);margin-left:8px}
.svt-prompt.no b{color:#ff9b8f}
.svt-prompt small{margin-left:8px;font-size:12px;font-weight:500;opacity:.85}
.svt-prompt .about{display:block;margin-top:3px;text-align:center;font-size:13px;font-weight:500;color:#e8edf2;opacity:.9}
.svt-prompt .bar{height:3px;background:rgba(255,255,255,.2);border-radius:2px;margin-top:5px;overflow:hidden}
.svt-prompt .bar div{height:100%;background:var(--accent)}
.sv kbd{display:inline-block;min-width:18px;padding:0 5px;margin-right:6px;border:1px solid rgba(255,255,255,.55);border-radius:4px;background:rgba(0,0,0,.35);font:700 12px system-ui,sans-serif;text-align:center}




.sv .tag{position:absolute;transform:translate(-50%,-100%);text-align:center;font-size:12px;white-space:nowrap}
.sv .tag b{display:block;font-size:13px}
.sv .tag.down b{color:#ff8a7a;font-size:15px}
.sv .tag.pad{color:#c9ffd6}
.sv .tag em{font-style:normal;display:block;height:3px;margin-top:3px;background:rgba(255,255,255,.2)}
.sv .tag em div{height:100%;background:var(--accent)}
.sv .tag.torn{transform:translate(-50%,-50%)}
.sv .tag.torn i{display:block;width:12px;height:12px;border-radius:50%;background:#ff9a4a;box-shadow:0 0 0 2px rgba(0,0,0,.6),0 0 10px rgba(255,140,60,.8)}
.sv .edge{position:absolute;top:50%;width:0;height:0;border-top:11px solid transparent;border-bottom:11px solid transparent;filter:drop-shadow(0 0 3px #000)}
.sv .edge.left{left:8px;border-right:16px solid #ff9a4a}
.sv .edge.right{right:8px;border-left:16px solid #ff9a4a}
.sv .pops{position:absolute;left:calc(50% + 70px);top:50%;width:0;height:0}
.sv .pop{position:absolute;white-space:nowrap;font-size:20px;letter-spacing:.06em;animation:svpop ${POP_MS}ms ease-out forwards}
@keyframes svpop{from{opacity:1;margin-top:0}to{opacity:0;margin-top:-44px}}
.sv .mood{position:absolute;inset:0;opacity:0;transition:opacity 1.6s}
.sv .mood.white{opacity:1;background:radial-gradient(ellipse at center,rgba(214,230,255,.12) 20%,rgba(214,230,255,.5) 100%)}
.sv .mood.black{opacity:1;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 28%,rgba(0,0,0,.6) 100%)}
.sv .mood.rush{opacity:1;background:radial-gradient(ellipse at center,rgba(255,60,30,0) 45%,rgba(255,60,30,.22) 100%)}
.sv .over{position:absolute;inset:0;background:rgba(4,8,18,.82);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}
.sv .over h1{margin:0;font-size:36px;letter-spacing:.14em;text-align:center}
.sv .over h1.win{color:#9dffb0}
.sv .over p{margin:0;font-size:17px}
.sv .over table{margin-top:12px;border-collapse:collapse;font-size:15px;width:auto;min-width:420px}
.sv .over th{padding:3px 12px;text-align:right;font-weight:600;font-size:12px;letter-spacing:.08em;opacity:.7;border-bottom:1px solid rgba(255,255,255,.25)}
.sv .over td{padding:4px 12px;text-align:right;font-variant-numeric:tabular-nums}
.sv .over td:first-child,.sv .over th:first-child{text-align:left}
.sv .over tr.best td{color:#ffd36a}
.sv .over .next{opacity:.7;font-size:14px;margin-top:14px}
body:has(#overlay:not(.hidden)) .sv{display:none}
@media(prefers-reduced-motion:reduce){.sv .pop{position:static;animation:none}}
`;
