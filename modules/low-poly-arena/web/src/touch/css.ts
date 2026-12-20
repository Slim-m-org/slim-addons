// The touch pad and every rule that only applies while it shows (html.touch). Sizes follow the design scale.
export const TOUCH_CSS = `
html.touch{touch-action:none;overscroll-behavior:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
html.touch #card{touch-action:pan-y;overscroll-behavior:contain}
#touch{position:absolute;inset:0;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none}
#touch.hidden{display:none!important}
.tlook{position:absolute;inset:0;pointer-events:auto;touch-action:none}
.tstick{position:absolute;left:0;bottom:0;width:44%;height:72%;pointer-events:auto;touch-action:none}
.tghost{position:absolute;left:calc(64px + env(safe-area-inset-left));bottom:calc(52px + env(safe-area-inset-bottom));width:112px;height:112px;border-radius:50%;border:2px dashed var(--border-strong);opacity:.45;pointer-events:none}
.tring{position:absolute;width:116px;height:116px;margin:-58px 0 0 -58px;border-radius:50%;border:2px solid var(--border-strong);background:var(--hud);opacity:.85;pointer-events:none}
.tknob{position:absolute;left:50%;top:50%;width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:50%;background:var(--accent);opacity:.9}
.tbtns{position:absolute;right:calc(12px + env(safe-area-inset-right));bottom:calc(12px + env(safe-area-inset-bottom));display:grid;gap:8px;grid-template-columns:repeat(4,56px);grid-template-rows:repeat(3,56px);grid-template-areas:"use grenade melee reload" "aim swap fire fire" "crouch jump fire fire"}
.tbtn{pointer-events:auto;touch-action:none;min-width:44px;min-height:44px;padding:0;border-radius:50%;border:1px solid var(--border-strong);background:var(--hud);color:var(--text);font:inherit;font-size:var(--fs-caption);font-weight:600;display:flex;align-items:center;justify-content:center;cursor:default}
.tbtn.on{background:var(--accent);border-color:var(--accent);color:var(--accent-on)}
.tbtn.fire{border-color:var(--accent);border-width:2px;font-size:var(--fs-ui)}
.tmenu{position:absolute;top:calc(8px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right));min-width:64px;min-height:44px;pointer-events:auto;touch-action:none}
@media(orientation:portrait){
.tbtns{grid-template-columns:repeat(3,56px);grid-template-rows:repeat(4,56px);grid-template-areas:"use grenade melee" "swap aim reload" "crouch fire fire" "jump fire fire"}
}
html.touch{--tl:calc(12px + env(safe-area-inset-left))}
html.touch #cornerL{left:var(--tl);top:calc(10px + env(safe-area-inset-top));bottom:auto;gap:2px}
html.touch #leftcol{left:var(--tl);top:calc(122px + env(safe-area-inset-top));max-width:230px}
html.touch #cornerR{right:auto;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom));align-items:center}
html.touch #topcol{top:calc(8px + env(safe-area-inset-top));max-width:calc(100vw - 480px)}
html.touch #hpnum,html.touch #ammonum{font-size:var(--fs-title)}
html.touch #vote{width:220px;padding:8px 10px}
html.touch .svt-prompt kbd,html.touch .svt-ready kbd,html.touch #vote kbd,html.touch #eschint,html.touch #zipHint kbd,html.touch #streaks .chip b>span:first-child{display:none!important}
html.touch #streaks .chip .chipname{display:inline!important}
html.touch #streaks{max-width:calc(100vw - 540px);flex-wrap:wrap;justify-content:center;gap:6px}
html.touch #streaks .chip b{font-size:var(--fs-caption)}
html.touch #streaks .chip,html.touch .svt-prompt,html.touch #zipHint{pointer-events:auto;touch-action:none}
html.touch #streaks .chip{min-height:44px;min-width:0;padding:4px 8px;display:flex;flex-direction:column;justify-content:center}
html.touch #feed{top:calc(60px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right));width:240px}
html.touch #streaks{bottom:calc(86px + env(safe-area-inset-bottom))}
html.touch #notice{bottom:calc(150px + env(safe-area-inset-bottom))}
html.touch #card .ui-btn,html.touch #card .opt,html.touch #card summary,html.touch #card select.ui-select{min-height:44px}
html.touch #play{position:sticky;top:0;z-index:3}
html.touch .set{grid-template-columns:104px 1fr 44px;margin:8px 0}
html.touch input[type=range]{min-height:32px}
.touchonly{display:none!important}
html.touch .pick:not(.shut) .set.touchonly{display:grid!important}
.touchhelp{display:none}
html.touch .touchhelp{display:block;margin:0 0 16px}
html.touch .touchhelp p{margin:0 0 6px;font-size:var(--fs-ui);line-height:1.4}
html.touch .touchhelp b{font-weight:600}
html.touch #keysPanel .keys{display:none}
html.touch .pick.fold>h3{display:flex;align-items:center;justify-content:space-between;min-height:44px;margin:0;cursor:pointer}
html.touch .pick.fold>h3::after{content:'';width:8px;height:8px;margin-right:6px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg)}
html.touch .pick.fold.shut>h3::after{transform:rotate(-45deg)}
html.touch .pick.fold.shut>:not(h3){display:none}
html.touch .pick.fold{margin:0;border-bottom:1px solid var(--border)}
html.touch .pick.fold:not(.shut){padding-bottom:12px}
@media(orientation:portrait){
html.touch #topcol{top:calc(100px + env(safe-area-inset-top));max-width:calc(100vw - 24px)}
html.touch #leftcol{top:calc(160px + env(safe-area-inset-top))}
html.touch #cornerR{left:auto;right:calc(12px + env(safe-area-inset-right));transform:none;bottom:calc(284px + env(safe-area-inset-bottom));align-items:flex-end}
html.touch #feed{top:calc(400px + env(safe-area-inset-top));width:200px}
html.touch #streaks{max-width:calc(100vw - 24px);bottom:calc(272px + env(safe-area-inset-bottom))}
html.touch #notice{bottom:calc(380px + env(safe-area-inset-bottom))}
html.touch .svt-story{left:var(--tl);transform:none;bottom:calc(290px + env(safe-area-inset-bottom));max-width:calc(100vw - 160px);text-align:left}
}
`;
