/* Keep legacy theme folders hidden, but expose the AppleTV image/card controls
   in Lampa's visible «Interface» settings. */
(function () {
  'use strict';
  if (window.__movily_hide_legacy_settings) return;
  window.__movily_hide_legacy_settings = true;

  var NAMES = ['закусь tv', 'zakus tv', 'snack tv', 'agnative', 'appletv agnative', 'apple tv agnative'];
  var KEYS = {
    backdrop: 'appletv_agnative_backdrop',
    imageMode: 'appletv_agnative_card_image_mode',
    cardSize: 'appletv_agnative_card_size',
    overlayAlign: 'appletv_agnative_overlay_align',
    badge: 'appletv_agnative_badge',
    rating: 'appletv_agnative_rating',
    ratingStyle: 'appletv_agnative_rating_style',
    logoTitle: 'appletv_agnative_logo_title_fallback',
    logoSize: 'appletv_agnative_logo_size',
    poster: 'appletv_agnative_poster_quality',
    backdropQuality: 'appletv_agnative_backdrop_quality',
    hero: 'appletv_agnative_hero_quality'
  };

  function lc(text) {
    return String(text || '').replace(/<[^>]*>/g, '').trim().toLowerCase();
  }

  function lang() {
    try { return String(Lampa.Storage.get('language', 'uk') || 'uk').toLowerCase(); } catch (e) { return 'uk'; }
  }

  function labels() {
    var l = lang();
    var uk = l !== 'en' && l !== 'ru' && l !== 'be';
    var ru = l === 'ru' || l === 'be';
    return {
      section: uk ? 'Постери та картки' : ru ? 'Постеры и карточки' : 'Posters and cards',
      on: uk ? 'Увімкнено' : ru ? 'Включено' : 'On',
      off: uk ? 'Вимкнено' : ru ? 'Выключено' : 'Off',
      poster: uk ? 'Постер' : ru ? 'Постер' : 'Poster',
      backdrop: uk ? 'Широке зображення' : ru ? 'Широкое изображение' : 'Backdrop',
      tiny: uk ? 'Дуже мала' : ru ? 'Очень маленькое' : 'Very small',
      small: uk ? 'Мала' : ru ? 'Маленькое' : 'Small',
      normal: uk ? 'Звичайна' : ru ? 'Обычная' : 'Standard',
      large: uk ? 'Велика' : ru ? 'Большая' : 'Large',
      original: uk ? 'Оригінальна' : ru ? 'Оригинал' : 'Original',
      cardSize: uk ? 'Розмір карток' : ru ? 'Размер карточек' : 'Card size',
      cardSizeDesc: uk ? 'Фізичний розмір карток Apple TV' : ru ? 'Физический размер карточек Apple TV' : 'Physical Apple TV card size',
      imageMode: uk ? 'Зображення картки' : ru ? 'Изображение карточки' : 'Card image',
      imageModeDesc: uk ? 'Показувати постери або широкі зображення на картках' : ru ? 'Показывать постеры или широкие изображения на карточках' : 'Show posters or backdrops on cards',
      backdropSetting: uk ? 'Фон картки' : ru ? 'Фон карточки' : 'Card backdrop',
      quality: uk ? 'Якість постерів' : ru ? 'Качество постеров' : 'Poster quality',
      qualityDesc: uk ? 'Роздільна здатність постерів з TMDB. Зміна перебудовує картки.' : ru ? 'Разрешение постеров с TMDB. Изменение перестраивает карточки.' : 'TMDB poster resolution. Changing it rebuilds the cards.',
      horizontalQuality: uk ? 'Якість горизонтальних постерів' : ru ? 'Качество горизонтальных постеров' : 'Horizontal poster quality',
      horizontalQualityDesc: uk ? 'Роздільна здатність широких зображень карток з TMDB.' : ru ? 'Разрешение широких изображений карточек с TMDB.' : 'TMDB resolution for wide card images.',
      overlay: uk ? 'Вирівнювання тексту на постері' : ru ? 'Выравнивание текста на постере' : 'Poster text alignment',
      start: uk ? 'Зліва' : ru ? 'Слева' : 'Start', center: uk ? 'По центру' : ru ? 'По центру' : 'Center', end: uk ? 'Справа' : ru ? 'Справа' : 'End',
      badges: uk ? 'Бейджі на картках' : ru ? 'Бейджи на карточках' : 'Card badges',
      ratings: uk ? 'Рейтинги на картках' : ru ? 'Рейтинги на карточках' : 'Card ratings',
      ratingStyle: uk ? 'Стиль рейтингу' : ru ? 'Стиль рейтинга' : 'Rating style',
      color: uk ? 'Кольоровий' : ru ? 'Цветной' : 'Color', mono: uk ? 'Монохромний' : ru ? 'Монохромный' : 'Monochrome',
      logoTitle: uk ? 'Назва, якщо немає логотипу' : ru ? 'Название, если нет логотипа' : 'Title when no logo',
      logoSize: uk ? 'Розмір логотипу' : ru ? 'Размер логотипа' : 'Logo size',
      heroQuality: uk ? 'Якість hero-фону' : ru ? 'Качество hero-фона' : 'Hero background quality',
      heroDesc: uk ? 'Роздільна здатність широкого зображення на сторінці тайтлу' : ru ? 'Разрешение широкого изображения на странице тайтла' : 'Resolution of the wide image on the title page'
    };
  }

  function refresh() {
    try {
      if (Lampa.Activity && Lampa.Activity.refresh) setTimeout(function () { Lampa.Activity.refresh(true); }, 0);
    } catch (e) {}
  }

  function addSetting(key, values, title, description, defaultValue, onChange, type) {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api || typeof api.addParam !== 'function') return false;
    api.__movily_interface_image_settings = api.__movily_interface_image_settings || {};
    if (api.__movily_interface_image_settings[key]) return true;
    var param = { name: key, type: type || 'select', default: defaultValue || Object.keys(values)[0] };
    if (!type || type === 'select') param.values = values;
    api.addParam({
      component: 'interface',
      param: param,
      field: { name: title, description: description || '' },
      onChange: onChange || refresh
    });
    api.__movily_interface_image_settings[key] = true;
    return true;
  }

  function addImageSettings() {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api || typeof api.addParam !== 'function') return false;
    var t = labels();
    addSetting(KEYS.backdrop, { on: t.on, off: t.off }, t.backdropSetting, '', 'on', refresh);
    addSetting(KEYS.imageMode, { backdrop: t.backdrop, poster: t.poster }, t.imageMode, t.imageModeDesc, 'backdrop', refresh);
    addSetting(KEYS.cardSize, { xs: t.tiny, sm: t.small, md: t.normal, lg: t.large, xl: t.original }, t.cardSize, t.cardSizeDesc, 'md', refresh);
    addSetting(KEYS.overlayAlign, { start: t.start, center: t.center, end: t.end }, t.overlay, '', 'start', refresh);
    addSetting(KEYS.badge, { on: t.on, off: t.off }, t.badges, '', 'on', refresh);
    addSetting(KEYS.rating, { on: t.on, off: t.off }, t.ratings, '', 'off', refresh);
    addSetting(KEYS.ratingStyle, { color: t.color, mono: t.mono }, t.ratingStyle, '', 'color', refresh);
    addSetting(KEYS.logoTitle, {}, t.logoTitle, '', 'false', refresh, 'trigger');
    addSetting(KEYS.logoSize, { xs: t.tiny, sm: t.small, md: t.normal, lg: t.large, xl: t.original }, t.logoSize, '', 'md', refresh);
    addSetting(KEYS.poster, { w185: t.tiny, w342: t.small, w500: t.normal, w780: t.large, original: t.original }, t.quality, t.qualityDesc, 'w500', refresh);
    addSetting(KEYS.backdropQuality, { w300: t.tiny, w500: t.small, w780: t.normal, w1280: t.large, original: t.original }, t.horizontalQuality, t.horizontalQualityDesc, 'w780', refresh);
    addSetting(KEYS.hero, { w780: t.normal, w1280: t.large, original: t.original }, t.heroQuality, t.heroDesc, 'w1280', refresh);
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
    addImageSettings();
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
