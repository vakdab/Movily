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
      /* plain title under the text logo: visible, centred, same width as the reactions row */
      P('.full-start-new__title.stv-has-logo', 'font-size:clamp(16px,4.6vw,22px)!important;line-height:1.2!important;color:#fff!important;display:flex!important;flex-direction:column!important;align-items:center!important;text-align:center!important;gap:8px!important;width:100%!important;box-sizing:border-box!important;padding:0 8px!important'),
      P('.full-start-new__title .snack-title-text', 'display:block!important;order:2!important;width:100%!important;font-size:clamp(16px,4.6vw,22px)!important;line-height:1.2!important;color:#fff!important;font-weight:800!important;text-align:center!important;margin:0!important;overflow:hidden;text-overflow:ellipsis;display:-webkit-box!important;-webkit-line-clamp:2;-webkit-box-orient:vertical'),
      /* favourites heart */
      P('.button--movily-like', 'cursor:pointer'),
      P('.button--movily-like svg', 'width:22px;height:22px;display:block;fill:transparent;stroke:currentColor;transition:fill .18s,stroke .18s,transform .18s'),
      P('.button--movily-like.is-on svg', 'fill:#ff3b5c;stroke:#ff3b5c'),
      P('.button--movily-like.is-pop svg', 'transform:scale(1.25)'),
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

  /* ---------- favourites heart, right after the bookmark ---------- */
  var HEART = '<svg viewBox="0 0 24 24" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 21s-7.5-4.7-9.6-9.3C.8 8.2 2.7 4.5 6.3 4.5c2 0 3.5 1.1 4.2 2.4h3c.7-1.3 2.2-2.4 4.2-2.4 3.6 0 5.5 3.7 3.9 7.2C19.5 16.3 12 21 12 21z" transform="translate(0 .3)"/></svg>';
  function activeCard() {
    try { var a = Lampa.Activity.active(); return a && a.component === 'full' ? a.card : null; } catch (e) { return null; }
  }
  function isLiked(card) {
    try { return !!(card && Lampa.Favorite.check(card).like); } catch (e) { return false; }
  }
  function paint(btn, card) {
    btn.classList.toggle('is-on', isLiked(card));
    btn.setAttribute('aria-pressed', isLiked(card) ? 'true' : 'false');
  }
  function toast(t) { try { Lampa.Noty.show(t); } catch (e) {} }
  function ensureHeart() {
    var card = activeCard();
    if (!card) return;
    var box = document.querySelector('.activity--active .full-start-new__buttons');
    if (!box) return;
    var b = box.querySelector('.button--movily-like');
    if (!b) {
      var book = box.querySelector('.button--book');
      if (!book) return;
      b = document.createElement('div');
      b.className = 'full-start__button selector button--movily-like';
      b.setAttribute('role', 'button');
      b.setAttribute('aria-label', 'В улюблене');
      b.setAttribute('title', 'В улюблене');
      b.innerHTML = HEART;
      var lastTap = 0;
      var act = function (e) {
        var now = Date.now();
        if (now - lastTap < 350) return;
        lastTap = now;
        if (e && e.type === 'click' && e.preventDefault) e.preventDefault();
        var c = activeCard();
        if (!c) return;
        try {
          var added = Lampa.Favorite.toggle('like', c);
          paint(b, c);
          b.classList.add('is-pop');
          setTimeout(function () { b.classList.remove('is-pop'); }, 220);
          toast(added ? 'Додано в улюблене' : 'Прибрано з улюбленого');
        } catch (err) {}
      };
      if (window.jQuery) window.jQuery(b).on('hover:enter click', act);
      else { b.addEventListener('click', act); }
      book.parentNode.insertBefore(b, book.nextSibling);
    } else if (b.previousElementSibling && !b.previousElementSibling.classList.contains('button--book')) {
      var bk = box.querySelector('.button--book');
      if (bk) bk.parentNode.insertBefore(b, bk.nextSibling);
    }
    paint(b, card);
  }
  function watchHeart() {
    var timer = 0;
    function run() { timer = 0; try { ensureHeart(); } catch (e) {} }
    function sched() { if (!timer) timer = setTimeout(run, 80); }
    try {
      new MutationObserver(sched).observe(document.body, { childList: true, subtree: true });
      Lampa.Listener.follow('activity', sched);
      Lampa.Listener.follow('full', sched);
      Lampa.Listener.follow('state:changed', sched);
    } catch (e) {}
    sched();
  }
  var wt = setInterval(function () {
    if (window.Lampa && Lampa.Listener && Lampa.Favorite && document.body) { clearInterval(wt); watchHeart(); }
  }, 300);

  addCss();
  var tries = 0;
  var t = setInterval(function () { if (patchBack() || ++tries > 60) clearInterval(t); }, 500);
})();
