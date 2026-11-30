/* Movily: separate TMDB carousels on the Home screen. */
(function () {
  'use strict';
  if (window.__movily_home_rails) return;
  window.__movily_home_rails = true;

  var cache = {};
  var TTL = 20 * 60 * 1000;

  function L() { return window.Lampa; }
  function language() {
    try { return String(L().Storage.get('language', 'uk') || 'uk'); } catch (e) { return 'uk'; }
  }
  function tmdbLanguage() {
    try { return String(L().Storage.field('tmdb_lang') || language()); } catch (e) { return language(); }
  }
  function titleFor(row) {
    var lang = language();
    return lang === 'ru' || lang === 'be' ? row.ru : lang === 'en' ? row.en : row.uk;
  }
  function request(path, ok, fail) {
    try {
      var lampa = L();
      var query = (path.indexOf('?') < 0 ? '?' : '&') + 'api_key=' + lampa.TMDB.key() + '&language=' + encodeURIComponent(tmdbLanguage());
      var url = lampa.TMDB.api(path + query);
      new lampa.Reguest().silent(url, ok, fail || function () {});
    } catch (e) {
      if (fail) fail(e);
    }
  }
  function isAnime(item) {
    var language = String(item && item.original_language || '').toLowerCase();
    var animation = false;
    (item && item.genre_ids || []).forEach(function (id) { if (Number(id) === 16) animation = true; });
    return animation && /^(ja|zh|ko)$/.test(language);
  }
  function visibleItems(row, list) {
    return (list || []).filter(function (item) {
      if (!item || !item.id || item.adult || !item.poster_path) return false;
      if (row.kind === 'cartoons') return !isAnime(item);
      if (row.kind === 'anime') return isAnime(item);
      return true;
    }).slice(0, 20);
  }
  function card(item, type) {
    var data = {};
    Object.keys(item).forEach(function (key) { data[key] = item[key]; });
    data.source = 'tmdb';
    data.method = type;
    data.media_type = type;
    if (!data.title) data.title = data.name || '';
    if (type === 'tv' && !data.original_title) data.original_title = data.original_name || '';
    data.params = data.params || {};
    data.params.createInstance = function () {
      return L().Maker.make('Card', this, function (module) { return module.only('Card', 'Callback'); });
    };
    data.params.emit = {
      onlyEnter: function () {
        L().Activity.push({ url: '', component: 'full', id: data.id, method: type, card: data, source: 'tmdb' });
      }
    };
    return data;
  }
  function deliver(row, callback, list) {
    var results = visibleItems(row, list).map(function (item) { return card(item, row.type); });
    callback({
      title: titleFor(row),
      results: results,
      params: { items: { view: 15, mapping: 'line' } }
    });
  }
  function load(row, callback) {
    var key = row.kind + ':' + tmdbLanguage();
    var saved = cache[key];
    if (saved && Date.now() - saved.time < TTL) return deliver(row, callback, saved.items);
    request(row.url, function (json) {
      var items = json && Array.isArray(json.results) ? json.results : [];
      cache[key] = { time: Date.now(), items: items };
      deliver(row, callback, items);
    }, function () {
      deliver(row, callback, []);
    });
  }
  function addRows() {
    var lampa = L();
    if (!lampa || !lampa.ContentRows || !lampa.ContentRows.add || !lampa.TMDB || !lampa.Reguest) return false;
    var rows = [
      { kind: 'movies', type: 'movie', index: 2, url: 'trending/movie/week', uk: 'Фільми', ru: 'Фильмы', en: 'Movies' },
      { kind: 'series', type: 'tv', index: 3, url: 'trending/tv/week', uk: 'Серіали', ru: 'Сериалы', en: 'TV Series' },
      { kind: 'cartoons', type: 'movie', index: 4, url: 'discover/movie?with_genres=16&sort_by=popularity.desc', uk: 'Мультфільми', ru: 'Мультфильмы', en: 'Cartoons' },
      { kind: 'anime', type: 'tv', index: 5, url: 'discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc', uk: 'Аніме', ru: 'Аниме', en: 'Anime' }
    ];
    rows.forEach(function (row) {
      lampa.ContentRows.add({
        name: 'movily_home_' + row.kind,
        title: titleFor(row),
        index: row.index,
        screen: ['main'],
        call: function () {
          return function (callback) { load(row, callback); };
        }
      });
    });
    return true;
  }
  function start() {
    if (addRows()) return;
    var tries = 0;
    var timer = setInterval(function () {
      if (addRows() || ++tries >= 100) clearInterval(timer);
    }, 200);
  }
  if (window.appready) start();
  else if (L() && L().Listener) L().Listener.follow('app', function (event) { if (event.type === 'ready') start(); });
})();
