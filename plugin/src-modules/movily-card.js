/* Movily title card layout.
   - reactions sit directly under the text logo, in ONE even row (never wrap, shrink to fit);
   - the glass "back" button is a small round icon without a label. */
(function () {
  'use strict';
  if (window.__movily_card) return;
  window.__movily_card = true;

  var ID = 'movily-card-css';
  function P(sels, decl) { return sels.split('|').map(function (x) { return 'html body.stv:not(#mv) ' + x; }).join(',') + '{' + decl + '}'; }

  function addCss() {
    if (document.getElementById(ID)) return;
    var s = document.createElement('style');
    s.id = ID;
    s.textContent = [
      /* order: logo/title, reactions, meta, buttons, description */
      P('.full-start-new__right', 'display:flex!important;flex-direction:column!important'),
      P('.full-start-new__title', 'order:1!important'),
      P('.full-start-new__reactions', 'order:2!important;display:flex!important;flex-wrap:nowrap!important;justify-content:center!important;align-items:center!important;gap:clamp(4px,1.6vw,8px)!important;margin:2px 0 12px!important;padding:0 8px!important;min-height:0!important;width:100%!important;box-sizing:border-box!important;overflow:visible!important'),
      P('.full-start-new__reactions > div', 'flex:1 1 0!important;min-width:0!important;max-width:84px!important;padding:0!important;margin:0!important'),
      /* every reaction pill identical in size, content centred */
      P('.full-start-new__reactions .reaction', 'width:100%!important;box-sizing:border-box!important;justify-content:center!important;padding:.42em .3em!important;gap:.15em;white-space:nowrap'),
      P('.full-start-new__reactions .reaction__icon', 'flex:none;width:1.35em!important;height:1.35em!important'),
      P('.full-start-new__reactions .reaction__count', 'padding:0 .2em!important;font-size:.95em!important;min-width:0'),
      P('.stv-meta', 'order:3!important'),
      P('.full-start-new__buttons', 'order:4!important'),
      P('.stv-desc', 'order:5!important')
    ].join('\n');
    (document.head || document.documentElement).appendChild(s);
  }

  /* glass round back button, inside the shell's shadow root */
  var BACK_CSS = [
    '.card-back{width:42px!important;height:42px!important;min-height:0!important;padding:0!important;gap:0!important;border-radius:50%!important;',
    'background:rgba(255,255,255,.14)!important;border:1px solid rgba(255,255,255,.28)!important;',
    '-webkit-backdrop-filter:blur(22px) saturate(180%)!important;backdrop-filter:blur(22px) saturate(180%)!important;',
    'box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(255,255,255,.06),0 4px 16px rgba(0,0,0,.28)!important;',
    'left:14px!important}',
    '.card-back span{display:none!important}',
    '.card-back svg{width:20px!important;height:20px!important;margin-right:2px}'
  ].join('');

  function patchBack() {
    var all = document.querySelectorAll('*'), done = false;
    for (var i = 0; i < all.length; i++) {
      var sr = all[i].shadowRoot;
      if (!sr) continue;
      if (!sr.getElementById('card-back')) continue;
      if (!sr.getElementById('movily-card-back-css')) {
        var st = document.createElement('style');
        st.id = 'movily-card-back-css';
        st.textContent = BACK_CSS;
        sr.appendChild(st);
      }
      done = true;
    }
    return done;
  }

  addCss();
  var tries = 0;
  var t = setInterval(function () { if (patchBack() || ++tries > 60) clearInterval(t); }, 500);
})();
