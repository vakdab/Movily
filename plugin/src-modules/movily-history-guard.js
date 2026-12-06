/* Movily: захист від ліміту Safari «history.pushState() more than 100 times per 10 seconds».
   Safari кидає SecurityError і ламає сторінку, якщо історію міняти надто часто. Тут:
   1) pushState/replaceState рахуються у ковзному вікні; ближче до ліміту push тихо стає replace;
   2) однакові Activity.push (той самий компонент і параметри) поспіль за 500 мс ігноруються;
   3) SecurityError від history ніколи не виходить назовні. */
(function () {
  'use strict';
  if (window.__movily_history_guard) return;
  window.__movily_history_guard = true;

  var WINDOW = 10000, SOFT_LIMIT = 40;
  var stamps = [];
  var h = window.history;
  if (!h || typeof h.pushState !== 'function') return;
  var origPush = h.pushState, origReplace = h.replaceState;

  function used(now) {
    while (stamps.length && now - stamps[0] > WINDOW) stamps.shift();
    return stamps.length;
  }
  h.pushState = function () {
    var now = Date.now();
    var fn = used(now) >= SOFT_LIMIT ? origReplace : origPush;
    stamps.push(now);
    try { return fn.apply(this, arguments); } catch (e) { return undefined; }
  };
  h.replaceState = function () {
    stamps.push(Date.now());
    try { return origReplace.apply(this, arguments); } catch (e) { return undefined; }
  };

  function keyOf(p) {
    if (!p || typeof p !== 'object') return '';
    try {
      var card = p.card || p.movie || {};
      return [p.component, p.url || '', p.id || card.id || '', p.method || '', p.source || '', p.page || '', p.service_id || '', p.title || ''].join('|');
    } catch (e) { return ''; }
  }
  var lastKey = '', lastAt = 0;
  function wrapActivity() {
    var A = window.Lampa && window.Lampa.Activity;
    if (!A || typeof A.push !== 'function') return false;
    if (A.push.__movilyGuard) return true;
    var original = A.push;
    A.push = function (params) {
      var k = keyOf(params), now = Date.now();
      if (k && k === lastKey && now - lastAt < 500) return;
      lastKey = k; lastAt = now;
      return original.apply(this, arguments);
    };
    A.push.__movilyGuard = true;
    return true;
  }
  var tries = 0;
  (function wait() {
    if (wrapActivity() || ++tries > 200) return;
    setTimeout(wait, 100);
  })();
})();
