/* Movily: separate TMDB carousels on the Home screen. */
(function () {
  'use strict';
  if (window.__movily_home_rails) return;
  window.__movily_home_rails = true;

  var cache = {};
  var TTL = 20 * 60 * 1000;
  var searchCache = {};
  var searchQuery = '';
  var searchRefreshTimer = 0;
  var searchOrderObserver = null;
  var searchOrderTimer = 0;
  var SEARCH_TTL = 5 * 60 * 1000;

  function refreshHomeSearch() {
    try {
      var lampa = L();
      var active = lampa && lampa.Activity && lampa.Activity.active();
      if (active && active.component === 'main' && active.activity && typeof active.activity.refresh === 'function') active.activity.refresh();
    } catch (e) {}
  }

  function setHomeSearchQuery(value) {
    var query = String(value || '').replace(/\s+/g, ' ').trim();
    if (query.length < 2) query = '';
    if (query === searchQuery) return;
    searchQuery = query;
    window.__movily_search_title = query ? searchResultsTitle() : '';
    clearTimeout(searchRefreshTimer);
    searchRefreshTimer = setTimeout(function () {
      searchRefreshTimer = 0;
      refreshHomeSearch();
    }, 400);
  }
  window.__movilySetHomeSearchQuery = setHomeSearchQuery;
  window.__movilySubmitHomeSearch = function (value) {
    var query = String(value || '').replace(/\s+/g, ' ').trim();
    if (query.length < 2) query = '';
    searchQuery = query;
    window.__movily_search_title = query ? searchResultsTitle() : '';
    clearTimeout(searchRefreshTimer);
    searchRefreshTimer = 0;
    refreshHomeSearch();
  };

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
    }).slice(0, 14);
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
      return L().Maker.make('Card', data, function (module) { return module.only('Card', 'Callback'); });
    };
    data.params.emit = {
      onlyEnter: function () {
        L().Activity.push({ url: '', component: 'full', id: data.id, method: type, card: data, source: 'tmdb' });
      }
    };
    return data;
  }
  function searchResultsTitle() {
    var lang = language();
    return lang === 'ru' || lang === 'be' ? 'Результаты поиска' : lang === 'en' ? 'Search results' : 'Результати пошуку';
  }
  function deliverSearch(callback, items) {
    var results = (items || []).filter(function (item) {
      return item && item.id && !item.adult && item.poster_path && (item.media_type === 'movie' || item.media_type === 'tv');
    }).slice(0, 20).map(function (item) {
      return card(item, item.media_type === 'tv' ? 'tv' : 'movie');
    });
    callback({ title: searchResultsTitle(), results: results, params: { items: { view: 15, mapping: 'line' } } });
  }
  function loadSearch(query, callback) {
    var key = tmdbLanguage() + ':' + query.toLowerCase();
    var saved = searchCache[key];
    if (saved && Date.now() - saved.time < SEARCH_TTL) return deliverSearch(callback, saved.items);
    request('search/multi?query=' + encodeURIComponent(query) + '&include_adult=false&page=1', function (json) {
      var items = json && Array.isArray(json.results) ? json.results : [];
      searchCache[key] = { time: Date.now(), items: items };
      if (query !== searchQuery) return;
      deliverSearch(callback, items);
    }, function () {
      if (query === searchQuery) deliverSearch(callback, []);
    });
  }
  function placeSearchBeforeStreamings() {
    searchOrderTimer = 0;
    window.__movily_search_title = searchQuery.length >= 2 ? searchResultsTitle() : '';
    if (searchQuery.length < 2) return;
    try {
      var lampa = L();
      var active = lampa && lampa.Activity && lampa.Activity.active();
      if (!active || active.component !== 'main') return;
      var streamTitle = String(window.__movily_streamings_title || 'Стрімінги').trim();
      var headings = document.querySelectorAll('.items-line__title');
      var searchRow = null;
      var streamRow = null;
      Array.prototype.forEach.call(headings, function (heading) {
        var title = String(heading.textContent || '').trim();
        if (title === searchResultsTitle()) searchRow = heading.parentElement && heading.parentElement.parentElement;
        if (title === streamTitle) streamRow = heading.parentElement && heading.parentElement.parentElement;
      });
      if (!searchRow || !streamRow || searchRow === streamRow || searchRow.parentNode !== streamRow.parentNode) return;
      var sibling = streamRow.nextElementSibling;
      while (sibling && sibling !== searchRow) sibling = sibling.nextElementSibling;
      if (sibling === searchRow) searchRow.parentNode.insertBefore(searchRow, streamRow);
    } catch (e) {}
  }
  function observeSearchOrder() {
    if (searchOrderObserver || !window.MutationObserver || !document.body) return;
    searchOrderObserver = new MutationObserver(function () {
      if (searchQuery.length < 2 || searchOrderTimer) return;
      searchOrderTimer = setTimeout(placeSearchBeforeStreamings, 80);
    });
    searchOrderObserver.observe(document.body, { childList: true, subtree: true });
  }
  function moreTitle() {
    var lang = language();
    return lang === 'ru' || lang === 'be' ? 'Ещё' : lang === 'en' ? 'More' : 'Ще';
  }
  function openMore(row) {
    var lampa = L();
    var source = row.kind === 'anime' ? 'cub' : 'tmdb';
    if (row.kind !== 'anime') {
      try { source = lampa.Storage.field('source') || source; } catch (e) {}
    }
    var page = { url: row.more.url, title: titleFor(row), component: 'category', source: source, page: 1 };
    if (row.more.genres) page.genres = row.more.genres;
    lampa.Activity.push(page);
  }
  function moreCard(row, posterPath) {
    var label = moreTitle();
    var data = {
      id: 'movily_more_' + row.kind,
      title: label,
      name: label,
      source: 'tmdb',
      method: row.type,
      media_type: row.type,
      params: {}
    };
    if (posterPath) data.poster_path = posterPath;
    else data.img = './img/img_load.svg';
    data.params.createInstance = function () {
      return L().Maker.make('Card', data, function (module) { return module.only('Card', 'Callback'); });
    };
    data.params.emit = {
      onCreate: function () {
        var root = this.html && (this.html[0] || this.html);
        var view = root && root.querySelector && root.querySelector('.card__view');
        if (!view) return;
        if (root.classList) root.classList.add('card--movily-more');
        view.style.position = 'relative';
        var overlay = document.createElement('div');
        overlay.className = 'movily-more-label';
        overlay.textContent = label;
        overlay.style.cssText = 'position:absolute;top:0;right:0;bottom:0;left:0;display:flex;align-items:center;justify-content:center;padding:8px;background:linear-gradient(145deg,rgba(4,10,26,.38),rgba(4,10,26,.82));color:#fff;font-size:22px;font-weight:700;text-shadow:0 2px 5px rgba(0,0,0,.9);pointer-events:none;';
        view.appendChild(overlay);
      },
      onlyEnter: function () { openMore(row); }
    };
    return data;
  }
  function deliver(row, callback, list) {
    var items = visibleItems(row, list);
    var results = items.map(function (item) { return card(item, row.type); });
    results.push(moreCard(row, items.length ? items[items.length - 1].poster_path : ''));
    callback({
      title: titleFor(row),
      results: results,
      params: { items: { view: 15, mapping: 'line' } }
    });
  }
  var rowsRegistered = false;
  var homeRows = {
    movily_home_search_results: true,
    movily_streamings_row: true,
    movily_home_movies: true,
    movily_home_series: true,
    movily_home_cartoons: true,
    movily_home_anime: true
  };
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
    if (rowsRegistered) return true;
    lampa.ContentRows.add({
      name: 'movily_home_search_results',
      title: searchResultsTitle(),
      index: 0,
      screen: ['main'],
      call: function () {
        if (searchQuery.length < 2) return undefined;
        var query = searchQuery;
        return function (callback) { loadSearch(query, callback); };
      }
    });
    var rows = [
      { kind: 'movies', type: 'movie', index: 3, url: 'trending/movie/week', more: { url: 'movie' }, uk: 'Фільми', ru: 'Фильмы', en: 'Movies' },
      { kind: 'series', type: 'tv', index: 4, url: 'trending/tv/week', more: { url: 'tv' }, uk: 'Серіали', ru: 'Сериалы', en: 'TV Series' },
      { kind: 'cartoons', type: 'movie', index: 5, url: 'discover/movie?with_genres=16&sort_by=popularity.desc', more: { url: 'movie', genres: 16 }, uk: 'Мультфільми', ru: 'Мультфильмы', en: 'Cartoons' },
      { kind: 'anime', type: 'tv', index: 6, url: 'discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc', more: { url: 'anime' }, uk: 'Аніме', ru: 'Аниме', en: 'Anime' }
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
    rowsRegistered = true;
    return true;
  }
  function filterHomeSource(source, api) {
    if (!source || typeof source.main !== 'function' || source.main.__movily_home_filter) return false;
    var originalMain = source.main;
    var filteredMain = function () {
      var lampa = L();
      var contentRows = lampa && lampa.ContentRows;
      var storage = lampa && lampa.Storage;
      var originalRowsCall = contentRows && contentRows.call;
      var originalPartNext = api.partNext;
      var originalStorageGet = storage && storage.get;
      if (typeof originalRowsCall !== 'function' || typeof originalPartNext !== 'function' || typeof originalStorageGet !== 'function') {
        return originalMain.apply(this, arguments);
      }

      var allowed = [];
      var sawMainRows = false;
      contentRows.call = function (screen, params, calls) {
        if (screen !== 'main' || !Array.isArray(calls)) return originalRowsCall.apply(this, arguments);
        sawMainRows = true;
        var rowCalls = [];
        storage.get = function (key, fallback) {
          if (typeof key === 'string' && key.indexOf('content_rows_') === 0 && !homeRows[key.slice('content_rows_'.length)]) return false;
          return originalStorageGet.apply(this, arguments);
        };
        try {
          originalRowsCall.call(this, screen, params, rowCalls);
        } finally {
          storage.get = originalStorageGet;
        }
        rowCalls.forEach(function (rowCall) { allowed.push(rowCall); });
        Array.prototype.push.apply(calls, rowCalls);
      };
      api.partNext = function (parts) {
        if (sawMainRows && Array.isArray(parts)) {
          for (var i = parts.length - 1; i >= 0; i--) {
            if (allowed.indexOf(parts[i]) < 0) parts.splice(i, 1);
          }
        }
        return originalPartNext.apply(this, arguments);
      };
      try {
        return originalMain.apply(this, arguments);
      } finally {
        contentRows.call = originalRowsCall;
        api.partNext = originalPartNext;
        storage.get = originalStorageGet;
      }
    };
    filteredMain.__movily_home_filter = true;
    source.main = filteredMain;
    return true;
  }
  function filterHome() {
    var lampa = L();
    var api = lampa && lampa.Api;
    var sources = api && api.sources;
    if (!api || typeof api.partNext !== 'function' || !sources) return false;
    var installed = 0;
    Object.keys(sources).forEach(function (name) {
      if (filterHomeSource(sources[name], api)) installed++;
    });
    return installed > 0;
  }
  function setup() {
    if (!addRows()) return false;
    observeSearchOrder();
    /* Keep Lampa's original Home categories. Movily's dedicated rows are added
       alongside them instead of replacing the native catalog. */
    return true;
  }
  function start() {
    if (setup()) return;
    var tries = 0;
    var timer = setInterval(function () {
      if (setup() || ++tries >= 100) clearInterval(timer);
    }, 200);
  }
  if (window.appready) start();
  else if (L() && L().Listener) L().Listener.follow('app', function (event) { if (event.type === 'ready') start(); });
})();
