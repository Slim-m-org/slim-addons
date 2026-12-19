// Shared look for slim module apps: tokens and components that match the slim app (docs/design/design-language.md).
// Every module copies this file byte for byte (there is no shared import across modules); change it here, then re-copy.
export const SLIM_UI_CSS = `
:root{color-scheme:dark;
--surface-sunken:#0f1113;--surface:#17191c;--surface-raised:#1f2226;--surface-hover:#272b30;
--border:#2e333a;--border-strong:#6c757e;
--text:#ecedef;--text-2:#a7aeb6;--text-dim:#6c757e;
--accent:#58b4d8;--accent-on:#070e12;--accent-soft:#1d2b33;--accent-ring:rgba(88,180,216,.4);
--danger:#d4756b;--danger-border:#c0524a;--danger-soft:rgba(192,82,74,.14);
--warn:#c08a2e;--ok:#3fa45b;--scrim:rgba(8,10,12,.72);--hud:rgba(23,25,28,.86);
--r-sm:4px;--r:6px;--r-lg:10px;--r-xl:16px;
--s1:4px;--s2:8px;--s3:12px;--s4:16px;--s5:20px;--s6:24px;--s8:32px;
--fs-micro:11px;--fs-caption:12px;--fs-ui:14px;--fs-body:15px;--fs-heading:20px;--fs-title:24px;
--font:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
--mono:"IBM Plex Mono",ui-monospace,"SF Mono",Menlo,Consolas,monospace;
--t-fast:100ms;--t-base:180ms;--ease:cubic-bezier(.215,.61,.355,1)}
:root.light{color-scheme:light;--surface-sunken:#eceef0;--surface:#f7f8f9;--surface-raised:#fff;--surface-hover:#e8ebee;--border:#dce0e5;--border-strong:#8a929b;--text:#1b1e22;--text-2:#5b6169;--text-dim:#8a929b;--accent:#1b6f91;--accent-on:#fff;--accent-soft:#dcecf3;--accent-ring:rgba(27,111,145,.35);--danger:#a83b32;--scrim:rgba(20,23,26,.5);--hud:rgba(255,255,255,.9)}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;background:var(--surface);color:var(--text);font:400 var(--fs-ui)/1.4 var(--font);overscroll-behavior:none}
button,input,select{font:inherit;color:inherit}
button{cursor:pointer}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ui-num{font-family:var(--mono);font-variant-numeric:tabular-nums}
.ui-title{margin:0;font-size:var(--fs-title);font-weight:600;line-height:1.2}
.ui-heading{margin:0;font-size:var(--fs-heading);font-weight:600;line-height:1.25}
.ui-label{display:block;margin:0 0 var(--s2);font-size:var(--fs-caption);font-weight:500;color:var(--text-2)}
.ui-muted{color:var(--text-2)}
.ui-dim{color:var(--text-dim)}
.ui-icon{display:inline-flex;flex:none;width:18px;height:18px}
.ui-icon svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.ui-btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--s2);min-height:36px;padding:0 var(--s4);border:1px solid var(--border-strong);border-radius:var(--r);background:var(--surface-raised);font-size:var(--fs-ui);font-weight:500;line-height:1;white-space:nowrap;transition:background var(--t-fast) var(--ease),border-color var(--t-fast) var(--ease)}
.ui-btn:hover:not(:disabled){background:var(--surface-hover)}
.ui-btn:disabled{color:var(--text-dim);border-color:var(--border);cursor:default}
.ui-btn--primary{background:var(--accent);border-color:var(--accent);color:var(--accent-on);font-weight:600}
.ui-btn--primary:hover:not(:disabled){background:#7cc4e2;border-color:#7cc4e2}
.ui-btn--primary:disabled{background:var(--surface-raised);border-color:var(--border);color:var(--text-dim)}
.ui-btn--danger{border-color:var(--danger-border);color:var(--danger)}
.ui-btn--ghost{background:transparent;border-color:transparent}
.ui-btn--ghost:hover:not(:disabled){background:var(--surface-hover)}
.ui-btn--lg{min-height:44px;padding:0 var(--s6);font-size:var(--fs-body)}
.ui-btn--sm{min-height:28px;padding:0 var(--s3);font-size:var(--fs-caption)}
.ui-btn--icon{width:36px;padding:0}
.ui-btn--block{display:flex;width:100%}
.ui-btn.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
.ui-panel{background:var(--surface-raised);border:1px solid var(--border);border-radius:var(--r-lg);padding:var(--s4)}
.ui-panel--sunken{background:var(--surface-sunken)}
.ui-hud{background:var(--hud);border:1px solid var(--border);border-radius:var(--r);padding:var(--s2) var(--s3)}
.ui-list{margin:0;padding:0;list-style:none}
.ui-row{display:flex;align-items:center;gap:var(--s3);min-height:36px;padding:var(--s1) var(--s2);border-top:1px solid var(--border)}
.ui-row:first-child{border-top:0}
.ui-row--me{background:var(--accent-soft)}
.ui-row .grow{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ui-input,.ui-select{min-height:36px;width:100%;padding:0 var(--s3);border:1px solid var(--border-strong);border-radius:var(--r);background:var(--surface-sunken);font-size:var(--fs-ui)}
.ui-input:focus,.ui-select:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-ring)}
.ui-input:disabled{color:var(--text-dim);border-color:var(--border)}
.ui-field{margin:var(--s3) 0}
.ui-seg{display:flex;gap:var(--s1);flex-wrap:wrap}
.ui-seg>button{flex:1;min-width:48px;min-height:36px;padding:0 var(--s3);border:1px solid var(--border);border-radius:var(--r);background:var(--surface-sunken);font-weight:500;white-space:nowrap}
.ui-seg>button:hover:not(:disabled):not(.on):not([aria-pressed=true]){background:var(--surface-hover)}
.ui-seg>button.on,.ui-seg>button[aria-pressed=true]{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
.ui-seg>button:disabled{cursor:default}
.ui-seg>button:disabled:not(.on):not([aria-pressed=true]){color:var(--text-dim)}
.ui-choice{display:flex;flex-direction:column;gap:2px;padding:var(--s3);border:1px solid var(--border);border-radius:var(--r-lg);background:var(--surface-sunken);text-align:left}
.ui-choice:hover:not(.on){background:var(--surface-hover)}
.ui-choice.on{background:var(--accent-soft);border-color:var(--accent)}
.ui-choice b{font-weight:600}
.ui-choice small{font-size:var(--fs-caption);color:var(--text-2)}
.ui-toggle{display:flex;align-items:center;gap:var(--s3);margin:var(--s3) 0}
.ui-toggle input{appearance:none;flex:none;width:36px;height:20px;margin:0;border-radius:99px;background:var(--surface-hover);border:1px solid var(--border-strong);position:relative;cursor:pointer;transition:background var(--t-base) var(--ease)}
.ui-toggle input::after{content:'';position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--text-2);transition:transform var(--t-base) var(--ease)}
.ui-toggle input:checked{background:var(--accent);border-color:var(--accent)}
.ui-toggle input:checked::after{transform:translateX(16px);background:var(--accent-on)}
.ui-slider{display:flex;align-items:center;gap:var(--s3);margin:var(--s3) 0}
.ui-slider>span:first-child{flex:none;width:120px;color:var(--text-2)}
.ui-slider input{flex:1;min-width:0;accent-color:var(--accent)}
.ui-slider output{flex:none;min-width:40px;text-align:right;font-family:var(--mono);font-size:var(--fs-caption);color:var(--text-2)}
.ui-overlay{position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;padding:var(--s4);background:var(--scrim)}
.ui-overlay.on{display:flex}
.ui-sheet{width:min(520px,100%);max-height:100%;overflow:auto;padding:var(--s6);background:var(--surface-raised);border:1px solid var(--border);border-radius:var(--r-lg)}
.ui-sheet h2{margin:0 0 var(--s3);font-size:var(--fs-heading);font-weight:600}
.ui-sheet p,.ui-sheet li{color:var(--text-2)}
.ui-sheet b{color:var(--text);font-weight:600}
.ui-pill{display:inline-block;padding:1px var(--s2);border-radius:99px;background:var(--accent-soft);color:var(--accent);font-size:var(--fs-micro);font-weight:500;line-height:16px}
.ui-pill--muted{background:var(--surface-hover);color:var(--text-2)}
.ui-kbd{display:inline-block;min-width:22px;padding:1px 6px;border:1px solid var(--border-strong);border-radius:var(--r-sm);background:var(--surface-raised);font:500 var(--fs-caption)/18px var(--mono);text-align:center}
.ui-notice{padding:var(--s2) var(--s3);border:1px solid var(--border);border-radius:var(--r);background:var(--surface-raised);color:var(--text-2);font-size:var(--fs-ui)}
.ui-notice--bad{border-color:var(--danger-border);background:var(--danger-soft);color:var(--danger)}
.ui-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--text-dim)}
.ui-dot--ok{background:var(--ok)}
.ui-avatar{display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:50%;font-weight:600;color:var(--accent-on);background:hsl(var(--hue,200) 45% 62%)}
.ui-bar{height:6px;border-radius:99px;background:var(--surface-hover);overflow:hidden}
.ui-bar>i{display:block;height:100%;width:100%;background:var(--accent);transition:width var(--t-base) var(--ease)}
.ui-bar.low>i{background:var(--danger-border)}
.ui-table{width:100%;border-collapse:collapse;font-size:var(--fs-ui)}
.ui-table th{padding:var(--s1) var(--s2);font-size:var(--fs-caption);font-weight:500;color:var(--text-2);text-align:right}
.ui-table td{padding:var(--s2);text-align:right;border-top:1px solid var(--border);font-variant-numeric:tabular-nums}
.ui-table th:first-child,.ui-table td:first-child{text-align:left}
.ui-table tr.me td{color:var(--accent)}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;
