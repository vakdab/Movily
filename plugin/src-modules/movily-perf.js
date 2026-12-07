/* Movily performance layer.
   Lampa renders hundreds of cards. The visual skin put will-change, preserve-3d, clip-path,
   multi-layer shadows and backdrop blur on every one of them, which makes scrolling stutter
   on phones. This module keeps the look but removes the per-frame cost:
   - touch devices: no tilt/glare/3D, no permanent will-change, no blur on cards;
   - off-screen rows are skipped by the renderer (content-visibility);
   - while the finger/wheel is scrolling, shadows/filters/transitions are paused. */
(function () {
  'use strict';
  if (window.__movily_perf) return;
  window.__movily_perf = true;

  var ID = 'movily-perf-css';
  var SCROLLING = 'movily-scrolling';
  var TOUCH = 'movily-touch';

  var isTouch = false;
  try {
    isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0 ||
      (window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
  } catch (e) {}

  /* Prefix each selector so these rules win over the skin's `body.<class> .card ... !important`. */
  function T(sels, decl) { return sels.split('|').map(function (x) { return 'html body.' + TOUCH + '.' + TOUCH + ':not(#mv) ' + x; }).join(',') + '{' + decl + '}'; }
  function S(sels, decl) { return sels.split('|').map(function (x) { return 'html body.' + SCROLLING + '.' + SCROLLING + ':not(#mv) ' + x; }).join(',') + '{' + decl + '}'; }

  function addCss() {
    if (document.getElementById(ID)) return;
    var s = document.createElement('style');
    s.id = ID;
    s.textContent = [
      /* Skip layout/paint of rows that are far off-screen. */
      '.activity--active .items-line{content-visibility:auto;contain-intrinsic-size:auto 22em}',
      '.activity--active .items-line:nth-child(-n+2){content-visibility:visible}',
      /* A card change must not re-layout the whole page. */
      '.card,.card-episode{contain:layout style}',

      /* Touch devices: remove the expensive hover/3D skin. */
      T('.card|.card-episode', 'will-change:auto!important;transform-style:flat!important;transition:none!important'),
      T('.card.focus|.card.hover|.card.traverse|.card-episode.focus|.card-episode.hover|.card-episode.traverse', 'transform:none!important;box-shadow:none!important'),
      T('.card.focus ~ .card|.card.hover ~ .card', 'transform:none!important'),
      T('.card .card__view|.card-episode .full-episode__img', 'will-change:auto!important;filter:none!important'),
      T('.card .card__view', 'box-shadow:none!important'),
      T('.card *|.card-episode *|.items-line *', '-webkit-backdrop-filter:none!important;backdrop-filter:none!important'),

      /* While scrolling: pause everything that costs paint time. */
      S('.card|.card *|.card-episode|.card-episode *', 'transition:none!important;animation:none!important;box-shadow:none!important;filter:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important'),

      '@media (prefers-reduced-motion:reduce){.card,.card-episode{transition:none!important}}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(s);
  }

  function bindScroll() {
    var timer = 0, on = false;
    function stop() { on = false; timer = 0; if (document.body) document.body.classList.remove(SCROLLING); }
    function bump() {
      if (!document.body) return;
      if (!on) { on = true; document.body.classList.add(SCROLLING); }
      clearTimeout(timer);
      timer = setTimeout(stop, 140);
    }
    var opt = { passive: true, capture: true };
    document.addEventListener('scroll', bump, opt);
    document.addEventListener('touchmove', bump, opt);
    document.addEventListener('wheel', bump, opt);
  }

  function init() {
    if (!document.body) { setTimeout(init, 50); return; }
    if (isTouch) document.body.classList.add(TOUCH);
    addCss();
    bindScroll();
  }
  init();
})();
