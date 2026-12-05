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
    cardAnim: 'appletv_agnative_card_anim',
    cardAnimOrbit: 'appletv_agnative_card_anim_orbit',
    logoLang: 'appletv_agnative_logo_lang',
    fontSize: 'appletv_agnative_font_size',
    categorySize: 'appletv_agnative_category_size',
    cacheSize: 'appletv_agnative_cache_size',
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

  /* The built-in AgNative listens to the storage change and reacts itself (like the original onChange),
     so no page reload is needed. */
  function refresh() {}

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

  /* Texts: taken word for word from the original AppleTV AgNative dictionaries (it registers them in
     Lampa.Lang under the same keys, in ru / en / uk / be), in the language chosen in the plugin. */
  function ui() {
    var v = '';
    try { v = String(Lampa.Storage.get('appletv_agnative_ui_lang', 'auto') || 'auto'); } catch (e) {}
    if (v === 'ru' || v === 'en' || v === 'uk' || v === 'be') return v;
    var l = lang();
    return l.indexOf('uk') === 0 || l === 'ua' ? 'uk' : l.indexOf('en') === 0 ? 'en' : l.indexOf('be') === 0 ? 'be' : 'ru';
  }
  function tr(key, fallback) {
    try {
      if (window.Lampa && Lampa.Lang && typeof Lampa.Lang.translate === 'function') {
        var value = Lampa.Lang.translate(key, ui());
        if (value && value !== key) return value;
      }
    } catch (e) {}
    return fallback || key;
  }

  function addTitle(text) {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api) return;
    api.__movily_interface_image_settings = api.__movily_interface_image_settings || {};
    if (api.__movily_interface_image_settings['__title_' + text]) return;
    api.__movily_interface_image_settings['__title_' + text] = true;
    api.addParam({ component: 'interface', param: { type: 'title' }, field: { name: text } });
  }

  function addImageSettings() {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api || typeof api.addParam !== 'function') return false;
    /* the original strings are registered by the built-in AgNative a moment later: wait for them */
    if (!window.Lampa.Lang || tr('set_card_size_name', 'set_card_size_name') === 'set_card_size_name') return false;
    api.__movily_interface_image_settings = api.__movily_interface_image_settings || {};
    var sizes = function () { return { xs: tr('val_size_xs'), sm: tr('val_size_sm'), md: tr('val_size_md'), lg: tr('val_size_lg'), xl: tr('val_size_xl') }; };
    var langs = function () { return { auto: tr('val_auto'), ru: 'Русский', en: 'English', uk: 'Українська', be: 'Беларуская' }; };
    var t = labels();

    /* ----- Cards (original section 4, same order) ----- */
    addTitle(tr('set_section_cards'));
    addSetting(KEYS.backdrop, { on: tr('val_on'), off: tr('val_off') }, tr('set_backdrop_name'), tr('set_backdrop_desc'), 'on', refresh);
    addSetting(KEYS.imageMode, { backdrop: tr('val_card_image_backdrop'), poster: tr('val_card_image_poster') }, tr('set_card_image_mode_name'), tr('set_card_image_mode_desc'), 'backdrop', refresh);
    addSetting(KEYS.cardSize, sizes(), tr('set_card_size_name'), tr('set_card_size_desc'), 'md', refresh);
    addSetting(KEYS.overlayAlign, { start: tr('val_overlay_align_start'), center: tr('val_overlay_align_center'), end: tr('val_overlay_align_end') }, tr('set_overlay_align_name'), tr('set_overlay_align_desc'), 'start', refresh);
    addSetting(KEYS.badge, { on: tr('val_on'), off: tr('val_off') }, tr('set_badge_name'), tr('set_badge_desc'), 'on', refresh);
    addSetting(KEYS.rating, { on: tr('val_on'), off: tr('val_off') }, tr('title_rating', tr('set_rating_name')), tr('set_rating_desc'), 'off', refresh);
    addSetting(KEYS.ratingStyle, { color: tr('val_rating_color'), mono: tr('val_rating_mono') }, tr('set_rating_style_name'), tr('set_rating_style_desc'), 'color', refresh);
    addSetting(KEYS.cardAnim, { off: tr('val_card_anim_off'), veoveo: tr('val_card_anim_veoveo'), appletv: tr('val_card_anim_appletv') }, tr('set_card_anim_name'), tr('set_card_anim_desc'), 'veoveo', refresh);
    addSetting(KEYS.cardAnimOrbit, {}, tr('set_card_anim_orbit_name'), tr('set_card_anim_orbit_desc'), 'false', refresh, 'trigger');

    /* ----- Logos and posters (original section 5) ----- */
    addTitle(tr('set_section_logos'));
    addSetting(KEYS.logoLang, langs(), tr('set_logo_lang_name'), tr('set_logo_lang_desc'), 'auto', refresh);
    addSetting(KEYS.logoTitle, {}, tr('set_logo_title_name'), tr('set_logo_title_desc'), 'false', refresh, 'trigger');
    addSetting(KEYS.logoSize, sizes(), tr('set_logo_size_name'), tr('set_logo_size_desc'), 'md', refresh);
    addSetting(KEYS.poster, { w185: tr('val_size_xs'), w342: tr('val_size_sm'), w500: tr('val_size_md'), w780: tr('val_size_lg'), original: tr('val_size_xl') }, tr('set_poster_quality_name'), tr('set_poster_quality_desc'), 'w500', refresh);
    /* Movily's own extras, not in the original */
    addSetting(KEYS.backdropQuality, { w300: t.tiny, w500: t.small, w780: t.normal, w1280: t.large, original: t.original }, t.horizontalQuality, t.horizontalQualityDesc, 'w780', refresh);

    /* ----- Text and fonts (original section 6) ----- */
    addTitle(tr('set_section_text'));
    addSetting(KEYS.fontSize, sizes(), tr('set_font_size_name'), tr('set_font_size_desc'), 'md', refresh);
    addSetting(KEYS.categorySize, sizes(), tr('set_category_size_name'), tr('set_category_size_desc'), 'md', refresh);

    /* ----- Data (original section 8): the image cache ----- */
    addTitle(tr('set_section_data'));
    addSetting(KEYS.cacheSize, { '50': '50 MB', '100': '100 MB', '200': '200 MB', '500': '500 MB', unlimited: tr('val_unlimited') }, tr('set_cache_size_name'), tr('set_cache_size_desc'), '100', refresh);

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
    var added = addImageSettings();
    if (api.__movily_hidden_legacy_settings) return added;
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
    return added;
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
      var done = patch();
      hideRows();
      if (!done && tries++ < 300) setTimeout(wait, 100);
    })();
    setInterval(hideRows, 500);
    if (window.MutationObserver && document.body) {
      new MutationObserver(hideRows).observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
