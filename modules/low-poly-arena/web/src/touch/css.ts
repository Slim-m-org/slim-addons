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
html.touch #gear>.row:last-child,html.touch .sv .prompt kbd,html.touch #eschint,html.touch #gear kbd,html.touch #zipHint kbd,html.touch .sv .cards kbd,html.touch #streaks .chip b>span:first-child{display:none!important}
html.touch .sv .prompt::first-letter{text-transform:uppercase}
html.touch #streaks .chip .chipname{display:inline!important}
html.touch #streaks{max-width:calc(100vw - 540px);flex-wrap:wrap;justify-content:center;gap:6px}
html.touch #streaks .chip b{font-size:var(--fs-caption)}
html.touch #streaks .chip,html.touch .sv .cards div,html.touch .sv .prompt,html.touch #zipHint{pointer-events:auto;touch-action:none}
html.touch #streaks .chip{min-height:44px;min-width:0;padding:4px 8px;display:flex;flex-direction:column;justify-content:center}
html.touch #vitals{left:var(--tl);top:calc(10px + env(safe-area-inset-top));bottom:auto;box-sizing:border-box;width:150px;min-width:0;padding:6px 10px}
html.touch #hpnum{font-size:var(--fs-title)}
html.touch #gear{right:auto;left:calc(var(--tl) + 160px);top:calc(10px + env(safe-area-inset-top));bottom:auto;align-items:flex-start}
html.touch .sv .team{left:var(--tl);top:calc(72px + env(safe-area-inset-top))}
html.touch #armor{left:var(--tl);top:calc(150px + env(safe-area-inset-top));bottom:auto}
html.touch #leftcol{left:var(--tl);top:calc(190px + env(safe-area-inset-top))}
html.touch #feed{top:calc(60px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right));width:240px}
html.touch #match{top:calc(8px + env(safe-area-inset-top));min-width:150px;padding:4px 12px}
html.touch #clock{font-size:var(--fs-heading)}
html.touch #ammo{right:auto;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom));min-width:150px;padding:6px 12px;text-align:center}
html.touch #ammonum{font-size:var(--fs-title)}
html.touch #streaks{bottom:calc(86px + env(safe-area-inset-bottom))}
html.touch #notice{bottom:calc(150px + env(safe-area-inset-bottom))}
html.touch .sv .cards{bottom:auto;top:calc(64px + env(safe-area-inset-top));gap:8px}
html.touch .sv .cards div{width:150px;padding:8px 10px;background:rgba(8,12,24,.94)}
html.touch .sv.offering .wave,html.touch .sv.offering .count{display:none}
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
@media(max-height:460px){html.touch .sv .dnote{left:190px;transform:none;max-width:calc(100vw - 474px)}}
@media(orientation:portrait){
html.touch #match{top:calc(64px + env(safe-area-inset-top))}
html.touch .sv .col{padding-top:calc(70px + env(safe-area-inset-top))}
html.touch .sv .team{top:calc(190px + env(safe-area-inset-top))}
html.touch .sv .pts{top:calc(310px + env(safe-area-inset-top));bottom:auto;left:var(--tl)}
html.touch #ammo{left:auto;right:calc(12px + env(safe-area-inset-right));transform:none;top:calc(322px + env(safe-area-inset-top));bottom:auto;text-align:right}
html.touch #feed{top:calc(400px + env(safe-area-inset-top));width:200px}
html.touch #leftcol{top:calc(410px + env(safe-area-inset-top))}
html.touch #streaks{max-width:calc(100vw - 24px);bottom:calc(272px + env(safe-area-inset-bottom))}
html.touch #notice{bottom:calc(380px + env(safe-area-inset-bottom))}
html.touch .sv .cards{flex-direction:column;left:12px;right:12px;margin:0 auto;top:calc(116px + env(safe-area-inset-top));width:min(300px,calc(100vw - 24px))}
html.touch .sv.offering .team,html.touch .sv.offering .pts,html.touch body:has(.sv.offering) #ammo{display:none}
html.touch .sv .cards div{width:auto}
}
`;
