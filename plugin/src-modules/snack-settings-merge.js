/* Keep legacy theme folders hidden, but expose the shared TMDB poster quality
   control in Lampa's visible «Interface» settings. */
(function () {
  'use strict';
  if (window.__movily_hide_legacy_settings) return;
  window.__movily_hide_legacy_settings = true;

  var NAMES = ['закусь tv', 'zakus tv', 'snack tv', 'agnative', 'appletv agnative', 'apple tv agnative'];
  var POSTER_KEY = 'appletv_agnative_poster_quality';

  function lc(text) {
    return String(text || '').replace(/<[^>]*>/g, '').trim().toLowerCase();
  }

  function lang() {
    try { return String(Lampa.Storage.get('language', 'uk') || 'uk').toLowerCase(); } catch (e) { return 'uk'; }
  }

  function labels() {
    var l = lang();
    if (l === 'ru' || l === 'be') return {
      title: 'Качество постеров',
      description: 'Разрешение изображений постеров с TMDB',
      values: { w185: 'Очень маленькое', w342: 'Маленькое', w500: 'Обычное', w780: 'Большое', original: 'Оригинал' }
    };
    if (l === 'en') return {
      title: 'Poster quality',
      description: 'Resolution of poster images from TMDB',
      values: { w185: 'Very small', w342: 'Small', w500: 'Standard', w780: 'Large', original: 'Original' }
    };
    return {
      title: 'Якість постерів',
      description: 'Роздільна здатність зображень постерів з TMDB',
      values: { w185: 'Дуже мала', w342: 'Мала', w500: 'Звичайна', w780: 'Велика', original: 'Оригінальна' }
    };
  }

  function addPosterQuality() {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api || typeof api.addParam !== 'function') return false;
    if (api.__movily_interface_poster_quality) return true;
    var text = labels();
    api.addParam({
      component: 'interface',
      param: { name: POSTER_KEY, type: 'select', values: text.values, default: 'w500' },
      field: { name: text.title, description: text.description },
      onChange: function () {
        try {
          if (Lampa.Activity && Lampa.Activity.refresh) setTimeout(function () { Lampa.Activity.refresh(true); }, 0);
        } catch (e) {}
      }
    });
    api.__movily_interface_poster_quality = true;
    return true;
  }

  function hiddenComponent(id, item) {
    var key = String(id || '').toLowerCase();
    var name = lc(item && item.name);
    return NAMES.indexOf(name) >= 0 || key.indexOf('agnative') === 0 || key.indexOf('appletv_agnative') === 0;
  }

  function patch() {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api || typeof api.allComponents !== 'function') return false;
    addPosterQuality();
    if (api.__movily_hidden_legacy_settings) return true;
    api.__movily_hidden_legacy_settings = true;

    var allComponents = api.allComponents;
    api.allComponents = function () {
      var components = allComponents.apply(api, arguments) || {};
      var visible = {};
      for (var id in components) {
        if (!hiddenComponent(id, components[id])) visible[id] = components[id];
      }
      return visible;
    };
    return true;
  }

  function hideRows() {
    try {
      var rows = document.querySelectorAll('.settings-folder');
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var label = row.querySelector('.settings-folder__name');
        var id = row.getAttribute('data-component') || '';
        if (!hiddenComponent(id, { name: label ? label.textContent : '' })) continue;
        row.style.setProperty('display', 'none', 'important');
        row.classList.remove('selector');
        if (row.parentNode) row.parentNode.removeChild(row);
      }
    } catch (e) {}
  }

  function start() {
    var tries = 0;
    (function wait() {
      if (patch()) hideRows();
      else if (tries++ < 200) setTimeout(wait, 100);
    })();
    setInterval(hideRows, 500);
    if (window.MutationObserver && document.body) {
      new MutationObserver(hideRows).observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
