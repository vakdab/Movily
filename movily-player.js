/*!
 * Movily Player: плагін для Lampa (Налаштування > Розширення > Додати плагін).
 * Містить: інтерфейс плеєра (liquid-glass), озвучки, «Наступна серія», нормалізацію потоків,
 * Shaka Player (з відкатом на hls.js) і PiP.
 */
(function () {
  'use strict';
  if (window.__movily_player_plugin) return;
  window.__movily_player_plugin = true;
  var __cs = document.currentScript && document.currentScript.src;
  if (!__cs) { var __ss = document.getElementsByTagName('script'); for (var i = __ss.length - 1; i >= 0; i--) { if (/movily-player\.js/.test(__ss[i].src)) { __cs = __ss[i].src; break; } } }
  window.__movily_player_base = (__cs || '').replace(/[^\/]*(\?.*)?$/, '');

/* ===== movily-reset-player ===== */
/* Movily: SenPlayer-інтеграцію прибрано. Один раз скидає плеєр, який раніше сам виставляв модуль (SenPlayer за замовчуванням),
   на стандартний вбудований плеєр Lampa і чистить службові дані. Вибір, зроблений вручну пізніше, не чіпається. */
(function () {
  'use strict';
  try {
    var ls = window.localStorage;
    if (ls.getItem('movily_sp_default_done') === '1' && ls.getItem('movily_sp_reset_done') !== '1') {
      ['player', 'player_torrent'].forEach(function (k) {
        var v = ls.getItem(k);
        if (v === 'senplayer' || v === '"senplayer"') ls.setItem(k, 'inner');
      });
    }
    ['movily_sp_default_done', 'movily_sp_pending', 'movily_sp_log', 'movily_sp_topic', 'movily_sp_channel', 'movily_sp_reset_done'].forEach(function (k) { ls.removeItem(k); });
    ls.setItem('movily_sp_reset_done', '1');
  } catch (e) {}
})();


/* ===== movily-stream-url ===== */
/* Movily: нормалізація URL потоків перед передачею в Lampa Player. */
(function () {
  'use strict';
  if (window.__movily_stream_url) return;
  window.__movily_stream_url = true;

  var HLS_PROXY = 'https://movily-hls-proxy.vakdabpro.workers.dev/';

  function proxyAshdiHls(url) {
    if (typeof url !== 'string' || !url) return url;
    if (/^https:\/\/movily-hls-proxy\.vakdabpro\.workers\.dev\//i.test(url)) return url;
    try {
      var parsed = new URL(url, window.location.href);
      if (!/^https?:$/i.test(parsed.protocol)) return url;
      if (!/(^|\.)ashdi\.vip$/i.test(parsed.hostname)) return url;
      if (!/\.m3u8(?:$|[?#])/i.test(parsed.pathname + parsed.search + parsed.hash)) return url;
      return HLS_PROXY + '?url=' + encodeURIComponent(url);
    } catch (e) {
      return url;
    }
  }

  function clean(value) {
    if (typeof value !== 'string') return value;
    var url = value.trim().replace(/^['"]|['"]$/g, '').replace(/&amp;/g, '&');
    if (/^https?:\/\//i.test(url)) return url;
    if (/^\/\//.test(url)) return window.location.protocol + url;
    return url;
  }

  function urlFrom(value) {
    if (typeof value === 'string') {
      var text = clean(value);
      if ((text.charAt(0) === '{' || text.charAt(0) === '[')) {
        try { return urlFrom(JSON.parse(text)); } catch (e) {}
      }
      return proxyAshdiHls(text);
    }
    if (Array.isArray(value)) {
      for (var i = 0; i < value.length; i++) {
        var found = urlFrom(value[i]);
        if (typeof found === 'string' && found) return found;
      }
      return '';
    }
    if (value && typeof value === 'object') {
      return urlFrom(value.url || value.src || value.file || value.stream || value.source || '');
    }
    return value || '';
  }

  function normalizeItem(item) {
    if (!item || typeof item !== 'object') return item;
    if (item.url != null) item.url = urlFrom(item.url);
    else if (item.stream != null) item.url = urlFrom(item.stream);
    else if (item.source != null) item.url = urlFrom(item.source);
    if (item.src != null) item.src = urlFrom(item.src);
    if (item.stream && typeof item.stream === 'object' && item.stream.url != null) item.stream.url = urlFrom(item.stream.url);
    if (item.quality && typeof item.quality === 'object') {
      Object.keys(item.quality).forEach(function (key) {
        var entry = item.quality[key];
        if (typeof entry === 'string') item.quality[key] = urlFrom(entry);
        else if (entry && typeof entry === 'object' && entry.url != null) entry.url = urlFrom(entry.url);
      });
    }
    return item;
  }

  function install() {
    var L = window.Lampa;
    if (!L || !L.Player || !L.PlayerVideo || L.Player.__movilyStreamUrl) return !!(L && L.Player && L.Player.__movilyStreamUrl);
    L.Player.__movilyStreamUrl = true;
    var originalPlay = L.Player.play;
    var originalPlaylist = L.Player.playlist;
    var originalVideoUrl = L.PlayerVideo.url;
    L.Player.play = function (data) {
      return originalPlay.call(this, normalizeItem(data));
    };
    if (originalPlaylist) {
      L.Player.playlist = function (list) {
        if (Array.isArray(list)) list.forEach(normalizeItem);
        return originalPlaylist.call(this, list);
      };
    }
    if (originalVideoUrl) {
      L.PlayerVideo.url = function (url) {
        var args = Array.prototype.slice.call(arguments);
        args[0] = urlFrom(url);
        return originalVideoUrl.apply(this, args);
      };
    }
    return true;
  }

  if (!install()) {
    var timer = setInterval(function () { if (install()) clearInterval(timer); }, 200);
    setTimeout(function () { clearInterval(timer); }, 30000);
  }
})();


/* ===== movily-player-voices ===== */
/* Movily: озвучки зовнішніх source-плагінів у штатному меню «Аудіодоріжки».
   UAFresh/L-vid віддають озвучки як окремі group/URL, а не як embedded HLS audio tracks. */
(function () {
  'use strict';
  if (window.__movily_player_voices) return;
  window.__movily_player_voices = true;
  var originalSetTracks = null;
  var baseTracks = [];
  var activeGroup = window.__movily_voice_group || '';
  var appliedKey = '';
  var syncTimer = 0;

  function L() { return window.Lampa; }
  function number(value) {
    if (value == null || value === '') return null;
    var parsed = parseInt(value, 10);
    return isFinite(parsed) ? parsed : null;
  }
  function directUrl(item) {
    if (!item) return '';
    if (item.stream && typeof item.stream.url === 'string' && item.stream.url) return item.stream.url;
    return typeof item.url === 'string' ? item.url : '';
  }
  function sourceItems() {
    var out = [];
    try {
      var nodes = document.querySelectorAll('.uakino-online__item');
      for (var i = 0; i < nodes.length; i++) {
        var item = window.jQuery ? window.jQuery(nodes[i]).data('item') : null;
        if (item && item.group && number(item.episode) !== null && directUrl(item)) out.push(item);
      }
    } catch (e) {}
    return out;
  }
  function current() {
    try { return L().Player.playdata() || {}; } catch (e) { return {}; }
  }
  function sourceSeason() {
    try {
      var nodes = document.querySelectorAll('.uakino-online__filter--active, .uakino-online__tabs .active, .uakino-online__tabs .focus');
      for (var i = 0; i < nodes.length; i++) {
        var match = /(?:сезон|season)\s*(\d{1,2})/i.exec(nodes[i].textContent || '');
        if (match) return parseInt(match[1], 10);
      }
    } catch (e) {}
    return null;
  }
  function episodeFromText(value) {
    var text = String(value || '').replace(/<[^>]*>/g, ' ');
    var match = /\bs\d{1,2}[\s._-]*e(?:p)?\s*(\d{1,3})\b/i.exec(text);
    if (!match) match = /(?:сер(?:ія|ия|ии)?|episode|ep\.?|епізод|эпизод)\s*(\d{1,3})/i.exec(text);
    if (!match) match = /^\s*(\d{1,3})[.\s)]/.exec(text);
    return match ? number(match[1]) : null;
  }
  function seasonFromText(value) {
    var match = /(?:\bs|season|сезон\s*)(\d{1,2})/i.exec(String(value || '').replace(/<[^>]*>/g, ' '));
    return match ? number(match[1]) : null;
  }
  function playbackUrl(play) {
    return directUrl(play) || (play && typeof play.src === 'string' ? play.src : '');
  }
  function sameUrl(a, b) {
    return !!a && !!b && String(a).replace(/#.*$/, '') === String(b).replace(/#.*$/, '');
  }
  function context(play, items) {
    var season = number(play && play.season);
    var episode = number(play && play.episode);
    if (play && play.timeline) {
      if (season === null) season = number(play.timeline.season);
      if (episode === null) episode = number(play.timeline.episode);
    }
    var url = playbackUrl(play);
    var match = null;
    if (url) {
      for (var i = 0; i < items.length; i++) {
        if (sameUrl(url, directUrl(items[i]))) { match = items[i]; break; }
      }
    }
    if (!match && episode === null) episode = episodeFromText(play && (play.title || play.name));
    if (match) {
      if (episode === null) episode = number(match.episode);
      if (season === null) season = number(match.season);
    }
    if (episode === null) {
      try {
        var playlist = L().PlayerPlaylist.get() || [];
        var selected = null;
        for (var p = 0; p < playlist.length; p++) {
          if (sameUrl(url, directUrl(playlist[p]))) { selected = playlist[p]; break; }
          if (!selected && playlist[p].selected) selected = playlist[p];
        }
        if (selected) {
          episode = number(selected.episode);
          if (season === null) season = number(selected.season);
        }
      } catch (e) {}
    }
    if (season === null) season = seasonFromText(play && (play.title || play.name || play.url));
    if (season === null) season = sourceSeason();
    if (season === null && episode !== null) {
      var seasons = [];
      items.forEach(function (item) {
        var itemSeason = number(item.season);
        if (number(item.episode) === episode && itemSeason !== null && seasons.indexOf(itemSeason) < 0) seasons.push(itemSeason);
      });
      if (seasons.length === 1) season = seasons[0];
      else if (seasons.length > 1) return null;
    }
    if (episode === null) return null;
    return { season: season, episode: episode, url: url, match: match };
  }
  function itemsForCurrent() {
    var play = current();
    var bridge = window.__movily_uafresh_voice_bridge;
    if (bridge && typeof bridge.list === 'function') {
      try {
        var bridged = bridge.list(play) || [];
        if (bridged.length) {
          var meta = play && play.movily_uafresh || {};
          var season = number(meta.season);
          var episode = number(meta.episode);
          var url = playbackUrl(play);
          var match = null;
          for (var b = 0; b < bridged.length; b++) {
            if (meta.group && bridged[b].group === meta.group) { match = bridged[b]; break; }
            if (url && sameUrl(url, directUrl(bridged[b]))) { match = bridged[b]; }
          }
          if (match) {
            if (season === null) season = number(match.season);
            if (episode === null) episode = number(match.episode);
          }
          return {
            play: play,
            context: { season: season, episode: episode, url: url, match: match, uafresh: true },
            items: bridged
          };
        }
      } catch (e) {}
    }
    var all = sourceItems();
    var episode = context(play, all);
    if (!episode) return { play: play, context: null, items: [] };
    var items = all.filter(function (item) {
      if (number(item.episode) !== episode.episode) return false;
      var itemSeason = number(item.season);
      return episode.season === null || itemSeason === null || itemSeason === episode.season;
    });
    return { play: play, context: episode, items: items };
  }
  function voiceGroups(items) {
    var groups = [];
    items.forEach(function (item) {
      if (item.group && groups.indexOf(item.group) < 0) groups.push(item.group);
    });
    return groups;
  }
  function playbackTime(play) {
    var video = null;
    try { video = L().PlayerVideo.video(); } catch (e) {}
    if (!video) video = document.querySelector('.player video');
    var time = video && isFinite(video.currentTime) ? Math.max(0, Number(video.currentTime)) : null;
    var duration = video && isFinite(video.duration) ? Number(video.duration) : 0;
    if (time === null && play && play.timeline && isFinite(play.timeline.time)) time = Math.max(0, Number(play.timeline.time));
    if (duration <= 0 && play && play.timeline && isFinite(play.timeline.duration)) duration = Number(play.timeline.duration);
    var source = video && (video.currentSrc || video.src) || '';
    return { video: video, source: source, time: time === null ? 0 : time, duration: duration, paused: !!(video && video.paused) };
  }
  function makeTimeline(play, state) {
    var timeline = {};
    if (play && play.timeline && typeof play.timeline === 'object') {
      Object.keys(play.timeline).forEach(function (key) { timeline[key] = play.timeline[key]; });
    }
    timeline.time = state.time;
    if (state.duration > 0) timeline.duration = state.duration;
    // Не показувати запит «продовжити з…» при зміні озвучення; час нижче відновлюється напряму.
    timeline.percent = 0;
    timeline.continued = false;
    return timeline;
  }
  function restorePlayback(state) {
    if (!state || state.time <= 0) return;
    var previousSrc = state.source || state.video && (state.video.currentSrc || state.video.src) || '';
    var tries = 0;
    var timer = setInterval(function () {
      var video = null;
      try { video = L().PlayerVideo.video(); } catch (e) {}
      if (!video) video = document.querySelector('.player video');
      tries++;
      if (!video || tries > 60) { clearInterval(timer); return; }
      var src = video.currentSrc || video.src || '';
      var changed = !previousSrc || (src && !sameUrl(previousSrc, src));
      if (!changed || video.readyState < 1 || !isFinite(video.duration) || video.duration <= 0) return;
      var target = Math.min(state.time, Math.max(0, video.duration - 1));
      try { video.currentTime = target; } catch (e) { return; }
      if (state.paused) {
        try { video.pause(); } catch (e) {}
      } else if (video.paused) {
        try { var promise = video.play(); if (promise && promise.catch) promise.catch(function () {}); } catch (e) {}
      }
      clearInterval(timer);
    }, 150);
  }
  function makePlaylist(items, group, oldList, season) {
    var byEpisode = {};
    (oldList || []).forEach(function (item) {
      if (!item || item.episode == null) return;
      var itemSeason = number(item.season);
      byEpisode[(itemSeason === null ? '' : itemSeason) + ':' + number(item.episode)] = item;
    });
    return items.filter(function (item) {
      var itemSeason = number(item.season);
      return item.group === group && directUrl(item) && (season === null || itemSeason === null || itemSeason === season);
    }).sort(function (a, b) {
      return number(a.episode) - number(b.episode);
    }).map(function (item) {
      var itemSeason = number(item.season);
      var key = (itemSeason === null ? '' : itemSeason) + ':' + number(item.episode);
      var old = byEpisode[key] || {};
      var out = {};
      Object.keys(old).forEach(function (name) {
        if (name !== 'url' && name !== 'playlist' && name !== 'selected') out[name] = old[name];
      });
      out.url = directUrl(item);
      out.title = old.title || item.title || ('Серія ' + item.episode);
      out.episode = number(item.episode);
      out.season = itemSeason === null ? season : itemSeason;
      return out;
    });
  }
  function switchVoice(item, group) {
    var data = itemsForCurrent();
    var play = data.play || {};
    var episode = data.context;
    var season = episode ? episode.season : number(item && item.season);
    var currentEpisode = episode ? episode.episode : number(item && item.episode);
    if (episode && episode.uafresh) {
      var state = playbackTime(play);
      var bridge = window.__movily_uafresh_voice_bridge;
      if (bridge && typeof bridge.switchVoice === 'function') {
        var bridgePlay = {};
        Object.keys(play).forEach(function (key) { bridgePlay[key] = play[key]; });
        bridgePlay.movily_uafresh = {
          provider: 'uafresh',
          group: episode.match && episode.match.group || '',
          season: season,
          episode: currentEpisode
        };
        if (bridge.switchVoice(group, bridgePlay, makeTimeline(play, state))) {
          restorePlayback(state);
          activeGroup = group;
          window.__movily_voice_group = group;
        }
      }
      return;
    }
    var oldList = [];
    try { oldList = L().PlayerPlaylist.get() || []; } catch (e) {}
    var next = makePlaylist(sourceItems(), group, oldList, season);
    var target = next.filter(function (entry) { return number(entry.episode) === currentEpisode; })[0];
    if (!target) target = { url: directUrl(item), title: play.title || item.title, episode: currentEpisode, season: season };
    if (!target.url) return;
    var state = playbackTime(play);
    target.timeline = makeTimeline(play, state);
    target.selected = true;
    activeGroup = group;
    window.__movily_voice_group = group;
    try {
      L().Player.play(target);
      restorePlayback(state);
      if (next.length > 1) {
        setTimeout(function () { try { L().Player.playlist(next); } catch (e) {} }, 0);
      }
    } catch (e) {}
  }
  function buildVoiceTracks(items, episode) {
    var groups = voiceGroups(items);
    if (groups.length < 2) return [];
    var selected = episode && episode.uafresh && episode.match ? episode.match.group : '';
    if (!selected) selected = activeGroup && groups.indexOf(activeGroup) >= 0 ? activeGroup : '';
    if (!selected && episode && episode.match) selected = episode.match.group;
    if (!selected) selected = groups[0];
    activeGroup = selected;
    return groups.map(function (group) {
      var item = items.filter(function (entry) { return entry.group === group; })[0];
      var track = { name: group, language: group, label: '', ignore_translate: true, __movily_voice: true };
      Object.defineProperty(track, 'selected', {
        get: function () { return group === selected; },
        set: function (value) { if (value) selected = group; }
      });
      Object.defineProperty(track, 'enabled', {
        get: function () { return group === selected; },
        set: function (value) {
          if (!value || group === selected) return;
          selected = group;
          switchVoice(item, group);
        }
      });
      return track;
    });
  }
  function mergeTracks(tracks) {
    var base = Array.isArray(tracks) ? tracks.filter(function (track) { return !track || !track.__movily_voice; }) : [];
    var data = itemsForCurrent();
    if (!data.context || data.items.length < 2) return base;
    var external = buildVoiceTracks(data.items, data.context);
    return external.length ? base.concat(external) : base;
  }
  function signature(tracks) {
    var data = itemsForCurrent();
    if (!data.context) return '';
    var groups = voiceGroups(data.items);
    if (groups.length < 2) return '';
    var card = data.play && data.play.card;
    var cardId = card && (card.id || card.tmdb_id) || '';
    return [cardId, data.context.season, data.context.episode, groups.join('|'), (tracks || []).length].join(':');
  }
  function applyTracks(tracks) {
    if (!originalSetTracks) return false;
    var list = mergeTracks(tracks);
    var key = signature(tracks);
    if (!key || list.length === (tracks || []).length) return false;
    if (key === appliedKey) return true;
    appliedKey = key;
    try { originalSetTracks.call(L().PlayerPanel, list); return true; } catch (e) { return false; }
  }
  function install() {
    if (!L() || !L().PlayerPanel || !L().PlayerPanel.setTracks) return false;
    if (!originalSetTracks) {
      originalSetTracks = L().PlayerPanel.setTracks;
      L().PlayerPanel.setTracks = function (tracks) {
        baseTracks = Array.isArray(tracks) ? tracks.filter(function (track) { return !track || !track.__movily_voice; }) : [];
        var list = mergeTracks(baseTracks);
        var key = signature(baseTracks);
        if (key) appliedKey = key;
        return originalSetTracks.call(this, list);
      };
    }
    return applyTracks(baseTracks);
  }
  function scheduleSync() {
    if (syncTimer) clearInterval(syncTimer);
    var tries = 0;
    syncTimer = setInterval(function () {
      install();
      if (++tries >= 80) {
        clearInterval(syncTimer);
        syncTimer = 0;
      }
    }, 250);
  }
  function boot() {
    if (!L() || !L().Player || !L().Player.listener) return false;
    try {
      install();
      L().Player.listener.follow('start', function (data) {
        baseTracks = data && Array.isArray(data.voiceovers) ? data.voiceovers.slice() : [];
        appliedKey = '';
        scheduleSync();
      });
      L().Player.listener.follow('destroy', function () {
        if (syncTimer) clearInterval(syncTimer);
        syncTimer = 0;
        baseTracks = [];
        appliedKey = '';
      });
    } catch (e) {}
    return true;
  }
  if (!boot()) {
    var timer = setInterval(function () { if (boot()) clearInterval(timer); }, 300);
    setTimeout(function () { clearInterval(timer); }, 30000);
  }
})();


/* ===== movily-player-next ===== */
/* Movily: «Наступна серія» (кадр + назва) і плейлист із кадрами в ВБУДОВАНОМУ плеєрі завжди, з будь-якого джерела.
   Причина: Lampa малює картку «Наступна серія» і картинки в плейлисті лише коли елемент плейлиста має thumbnail.
   Джерела (UAFresh, L-vid та ін.) віддають тільки {title, url}, тому на частині джерел картки не було.
   Тут перед тим, як плейлист потрапляє в плеєр, кожному елементу без кадру додаються: номер серії, кадр (still з TMDB,
   запасний варіант: backdrop картки) і справжня назва серії, якщо джерело дало лише «2 серия».
   TMDB вантажиться асинхронно, тому після відповіді «Наступна серія» і плейлист оновлюються на місці.
   Те, що джерело вже віддало (власний thumbnail, назва), не чіпається. */
(function () {
  'use strict';
  if (window.__movily_player_next) return;
  window.__movily_player_next = true;

  var cache = {};          // 'id:season' -> {state, eps, wait[]}
  var lastSet = null;      // останній плейлист, який ми обробили

  function L() { return window.Lampa; }
  function activeCard(data) {
    try {
      if (data && data.card && typeof data.card === 'object') return data.card;
      var a = L().Activity.active();
      return a && (a.card || a.movie);
    } catch (e) { return null; }
  }
  function tmdbId(card) {
    var id = card && card.id;
    if (card && ['cub', 'tmdb'].indexOf(card.source || 'tmdb') === -1) id = card.tmdb_id;
    return typeof id === 'number' ? id : null;
  }
  function isSerial(card) { return !!(card && (card.name || card.original_name || card.number_of_seasons)); }

  function isBare(txt) { return /^\s*(\d+\s*)?(сери[яи]|серія|episode|ep\.?|эпизод)\s*(\d+)?\s*$/i.test(txt || ''); }

  // номер серії з самого елемента: поле, інакше з назви («2 серия», «Серія 2», «Episode 2», «02. ...»), інакше позиція
  function episodeOf(it, index) {
    var n = it.episode !== undefined ? it.episode : (it.timeline && it.timeline.episode);
    if (n !== undefined && n !== null && /^\d+$/.test(String(n))) return parseInt(n, 10);
    var t = String(it.title || '').replace(/<[^>]*>/g, '');
    var m = /(\d+)\s*(?:сери|серія|серия|ep|episode|эпизод)|(?:сери[яі]|серія|episode|ep\.?|эпизод)\s*(\d+)|^\s*(\d+)[.\s)]/i.exec(t);
    if (m) return parseInt(m[1] || m[2] || m[3], 10);
    return index + 1;
  }
  function explicitSeasonOf(it) {
    var text = String(it && (it.title || it.name || it.url) || '').replace(/<[^>]*>/g, '');
    var m = /(?:\bs|season|сезон\s*)(\d{1,2})/i.exec(text);
    return m ? parseInt(m[1], 10) : null;
  }
  function sourceSeason() {
    try {
      var nodes = document.querySelectorAll('.uakino-online__filter--active, .uakino-online__tabs .active, .uakino-online__tabs .focus');
      for (var i = 0; i < nodes.length; i++) {
        var m = /(?:сезон|season)\s*(\d{1,2})/i.exec(nodes[i].textContent || '');
        if (m) return parseInt(m[1], 10);
      }
    } catch (e) {}
    return null;
  }
  function seasonOf(list, playdata) {
    var s;
    // UAFresh/L-vid мають реальний активний сезон у своєму source-екрані, але
    // при запуску вони передають у Lampa.Player.play() лише {url,title}.
    // Він має перевагу над playdata, який може залишитися від попереднього сезону.
    s = sourceSeason();
    if (s !== null) return s;
    // Під час запуску Lampa вже знає сезон поточної серії. Він має пріоритет над
    // першим елементом плейлиста: джерела часто створюють список без season або
    // помилково ставлять усім елементам season=1.
    s = playdata && (playdata.season !== undefined ? playdata.season : (playdata.timeline && playdata.timeline.season));
    if (s !== undefined && s !== null && /^\d+$/.test(String(s))) return parseInt(s, 10);
    try {
      var card = activeCard();
      s = card && (card.season !== undefined ? card.season : (card.season_number !== undefined ? card.season_number : (card.timeline && card.timeline.season)));
      if (s !== undefined && s !== null && /^\d+$/.test(String(s))) return parseInt(s, 10);
    } catch (e) {}
    // Поточна серія іноді зберігає сезон тільки в назві/шляху.
    try {
      var current = playdata && (playdata.title || playdata.name || playdata.url || '');
      var currentMatch = /(?:s|season|сезон\s*)(\d{1,2})/i.exec(String(current));
      if (currentMatch) return parseInt(currentMatch[1], 10);
    } catch (e) {}
    // Фільтр на сторінці джерела: «Сезон: 2 сезон».
    try {
      var chips = document.querySelectorAll('.explorer__files-head .simple-button, .filter--filter, .torrent-filter .simple-button');
      for (var c = 0; c < chips.length; c++) {
        var m = /(?:сезон|season)\D{0,3}(\d+)|(\d+)\s*(?:сезон|season)/i.exec(chips[c].textContent || '');
        if (m) return parseInt(m[1] || m[2], 10);
      }
    } catch (e) {}
    // Лише після всіх контекстних джерел дивимося на елементи плейлиста.
    for (var i = 0; i < list.length; i++) {
      s = list[i].season !== undefined ? list[i].season : (list[i].timeline && list[i].timeline.season);
      if (s !== undefined && s !== null && /^\d+$/.test(String(s))) return parseInt(s, 10);
    }
    return 1;
  }

  function load(id, season, done) {
    var key = id + ':' + season, c = cache[key];
    if (c && c.state === 'ok') return done(c.eps);
    if (c && c.state === 'fail') return done(null);
    if (c) { c.wait.push(done); return; }
    c = cache[key] = { state: 'loading', eps: {}, wait: [done] };
    function fin(ok) { c.state = ok ? 'ok' : 'fail'; var w = c.wait; c.wait = []; w.forEach(function (f) { f(ok ? c.eps : null); }); }
    try {
      L().Api.sources.tmdb.get('tv/' + id + '/season/' + season, {}, function (j) {
        // повний список серій сезону лежить в episodes_original (Lampa ріже сезони з довгими паузами)
        (j.episodes_original || j.episodes || []).forEach(function (e) { c.eps[e.episode_number] = e; });
        fin(Object.keys(c.eps).length > 0);
      }, function () { fin(false); });
    } catch (e) { fin(false); }
  }

  function img(path, size) {
    try { return L().TMDB.image('t/p/' + (size || 'w300') + path); } catch (e) { return null; }
  }
  // кадр цієї серії, інакше backdrop/постер картки: картка не лишається без картинки
  function pic(ep, card) {
    var p = (ep && ep.still_path) || (card && (card.backdrop_path || card.poster_path));
    return p ? img(p) : null;
  }

  // дописує елементу те, чого не вистачає. Повертає true, якщо щось змінилось
  function enrich(it, ep, card, n, season) {
    var changed = false;
    if (it.episode === undefined || it.episode === null) { it.episode = n; changed = true; }
    var explicitSeason = explicitSeasonOf(it);
    if (isSerial(card) && (it.season === undefined || it.season === null || (it.season === 1 && season !== 1 && explicitSeason === null))) {
      it.season = explicitSeason || season;
      changed = true;
    }
    if (!it.thumbnail || it.__mv_thumb) {
      var p = pic(ep, card);
      // реальний кадр серії замінює запасний backdrop, але не чужий thumbnail від джерела
      if (p && it.thumbnail !== p && (!it.thumbnail || (it.__mv_thumb !== 'real' && ep && ep.still_path))) {
        it.thumbnail = p;
        it.__mv_thumb = (ep && ep.still_path) ? 'real' : 'fallback';
        changed = true;
      }
    }
    if (ep && ep.name && isBare(String(it.title || '').replace(/<[^>]*>/g, '')) && !isBare(ep.name)) {
      it.title = ep.name;
      changed = true;
    }
    return changed;
  }

  // оновити вже намальовану «Наступну серію» і відкритий плейлист
  function redraw(list) {
    try {
      var P = L().PlayerPlaylist;
      if (!P || P.get() !== list) return;
      P.active();
      var pos = 0;
      for (var i = 0; i < list.length; i++) if (list[i].selected) { pos = i; break; }
      // повторне 'set' змушує Lampa перемалювати «Наступну серію» (вона слухає цю подію)
      P.listener.send('set', { playlist: list, position: pos });
    } catch (e) {}
  }

  function process(list) {
    if (!list || !list.length || !isSerial(activeCard())) return;
    var card = activeCard();
    var id = tmdbId(card);
    var play = null;
    try { play = L().Player.playdata(); } catch (e) {}
    var season = seasonOf(list, play);
    var nums = list.map(function (it, i) { return episodeOf(it, i); });

    // 1) одразу, без очікування TMDB: хоча б запасний кадр і номер, щоб картка з'явилась миттєво
    var any = false;
    list.forEach(function (it, i) { if (enrich(it, null, card, nums[i], season)) any = true; });

    // 2) коли прийде TMDB: справжні кадри і назви. Групуємо за сезоном,
    // щоб плейлист іншого сезону не отримував назви/кадри першого.
    if (id) {
      var groups = {};
      list.forEach(function (it, i) {
        // Якщо Lampa/джерело віддало всім елементам season=1, контекст плеєра
        // важливіший. Явний S02/Season 2 у назві все ж має перевагу.
        var explicitSeason = explicitSeasonOf(it);
        var itemSeason = explicitSeason || season;
        if (!groups[itemSeason]) groups[itemSeason] = [];
        groups[itemSeason].push({ item: it, index: i, episode: nums[i] });
      });
      Object.keys(groups).forEach(function (seasonKey) {
        var groupSeason = parseInt(seasonKey, 10);
        load(id, groupSeason, function (eps) {
          if (!eps) return;
          var ch = false;
          groups[seasonKey].forEach(function (entry) {
            if (enrich(entry.item, eps[entry.episode], card, entry.episode, groupSeason)) ch = true;
          });
          if (ch) redraw(list);
        });
      });
    }
    return any;
  }

  function hook() {
    var P = L().PlayerPlaylist;
    if (!P || P.__mv_wrapped) return false;
    P.__mv_wrapped = true;
    var orig = P.set;
    P.set = function (list) {
      try { lastSet = list; process(list); } catch (e) {}
      return orig.apply(this, arguments);
    };
    // PlayerPlaylist.init слухає Player 'start' і сам викликає внутрішній set (не через P.set), тому обробляємо й цей шлях
    try {
      L().Player.listener.follow('start', function (data) {
        setTimeout(function () {
          try {
            var list = P.get();
            if (list && list.length && list !== lastSet) { lastSet = list; process(list); redraw(list); }
          } catch (e) {}
        }, 0);
      });
    } catch (e) {}
    return true;
  }

  function boot() {
    if (!L() || !L().PlayerPlaylist || !L().Player || !L().Player.listener) return false;
    return hook();
  }
  if (!boot()) {
    var t = setInterval(function () { if (boot()) clearInterval(t); }, 300);
    setTimeout(function () { clearInterval(t); }, 30000);
  }
})();


/* ===== movily-player-ui ===== */
/* Movily: liquid-glass overlay для вбудованого відеоплеєра Lampa.
   Адаптує реальні елементи плеєра під макет: PiP/закриття зверху, назва та метадані по центру,
   перемотка і play/pause у центрі, картка наступної серії, час над timeline та нижні дії.
   Не масштабує DOM до фіксованого полотна і не додає штучний фон чи регулятор гучності. */
(function () {
  'use strict';
  if (window.__movily_player_ui) return;
  window.__movily_player_ui = true;

  var STEP = 10;
  function L() { return window.Lampa; }

  var css = [
    /* Єдина liquid-glass поверхня для панелей, кнопок і чипів. */
    '.player-panel .player-panel__box-buttons,.player .mv-glass,.player .mv-skip,.player .mv-btn,.player-info__values>div,.player-panel__timenow,.player-panel__timeend,.player-panel__time{background:rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 6px 20px rgba(0,0,0,.25);color:#fff;}',
    '.player-panel .button{background:transparent;color:#fff;transition:background .15s;} ',
    '.player-panel .button.focus,.player .mv-btn.focus,.player .mv-skip.focus{background:rgba(255,255,255,.4)!important;color:#fff!important;transform:none!important;}',

    /* Не затемнювати відео під час появи контролів: прибираємо і панель, і штатний Lampa overlay. */
    '.player-panel{top:0;bottom:0;pointer-events:none;background:transparent!important;background-image:none!important;}',
    '.player.player--panel-visible .player-video__overlay{background:transparent!important;animation:none!important;}',
    '.player .player-video__paused{display:none!important;}',
    '.player-panel__body{position:absolute;inset:0;padding:max(1.2em,env(safe-area-inset-top)) max(1.2em,env(safe-area-inset-right)) max(1em,env(safe-area-inset-bottom)) max(1.2em,env(safe-area-inset-left));display:flex;flex-direction:column;justify-content:flex-end;font-size:1em;}',
    '.player-panel .selector,.player-panel .button,.player-panel__timeline,.mv-btn{pointer-events:auto;}',

    /* Наступна серія: звільняємо її від 50% обмеження і повертаємо thumbnail до рідного 9:5.4. */
    '.player-panel__apex{transform:none;margin-bottom:.55em;max-width:none;width:100%;display:flex;align-items:flex-end;}',
    '.player-panel__apex-left-side{width:auto!important;max-width:min(32em,calc(100vw - 2.4em));flex:0 1 auto;}',
    '.player-panel__apex-right-side{width:auto!important;flex:0 1 auto;margin-left:auto;}',
    '.player-next__episode{box-sizing:border-box;width:max-content;min-width:min(25em,calc(100vw - 2.4em));max-width:min(32em,calc(100vw - 2.4em));min-height:7.1em;flex:0 1 auto;gap:.8em;background:rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.22);border-radius:1.1em!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 6px 20px rgba(0,0,0,.25);padding:.55em 1em .55em .55em;}',
    '.player-next__thumbnail{width:9em!important;min-width:9em;height:5.4em;flex:0 0 9em;border-radius:.75em;overflow:hidden;}',
    '.player-next__thumbnail-img{width:9em!important;height:5.4em!important;object-fit:cover;}',
    '.player-next__body{min-width:0;flex:1 1 auto;}',
    '.player-next__title{font-size:.9em;opacity:.9;}',
    '.player-next__episode-title{font-size:1.05em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:18em;}',

    /* Центральний ряд: −10 / play-pause / +10. */
    '.player-panel__line-two{display:block;position:static;font-size:1em!important;}',
    '.player-panel__center{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);width:auto;display:flex;align-items:center;gap:3em;}',
    '.player-panel__center .player-panel__playpause{box-sizing:border-box!important;flex:0 0 4.75em;width:4.75em;height:4.75em;min-width:4.75em;min-height:4.75em;padding:0!important;margin:0!important;font-size:1em!important;line-height:1;transform:none!important;border-radius:50%!important;background:rgba(255,255,255,.2)!important;-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.24);box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 6px 20px rgba(0,0,0,.3);}',
    '.player-panel__center .player-panel__playpause.focus{transform:none!important;}',
    '.player-panel__center .player-panel__playpause svg{width:2em;height:2em;}',
    '.mv-skip{width:4em;height:4em;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;position:relative;cursor:pointer;}',
    '.mv-skip svg{width:2.05em;height:2.05em;overflow:visible;}',

    /* Поточний час і залишок — скляні чипи над лінією прогресу. */
    '.player-panel__line-one{order:2;display:flex;align-items:center;justify-content:space-between;margin:.15em 0 .55em;}',
    '.player-panel__timenow,.player-panel__timeend{position:static!important;display:block;padding:.28em .75em;border-radius:1em;font-size:.78em;font-weight:700;line-height:1.35;white-space:nowrap;color:#fff;}',
    '.player-panel__timeend{margin-left:auto;}',
    '.player-panel__timeline{order:3;height:.6em;border-radius:1em;background:rgba(255,255,255,.3)!important;margin-bottom:.75em;overflow:visible;}',
    '.player-panel__timeline.focus{height:.7em;}',
    '.player-panel__peding{background:rgba(255,255,255,.42);}',
    '.player-panel__position{background:#fff;}',
    '.player-panel__line-two{order:4;display:flex!important;align-items:center;justify-content:space-between;}',
    '.player-panel__line-two .player-panel__left,.player-panel__line-two .player-panel__right{width:auto;display:flex!important;align-items:center;gap:.55em;}',
    '.player-panel__line-two .player-panel__center{position:fixed!important;left:50%;top:42%!important;}',
    '.player-panel__line-two>.player-panel__right.player-panel__tv-visible{margin-left:auto;justify-content:flex-end;}',
    '.player-panel__line-two>.player-panel__left{margin-right:auto;}',
    '.player-panel__line-two .player-panel__box-buttons{padding:.12em;border-radius:3em!important;}',
    '.player-panel__line-two .button{width:2.75em;height:2.75em;padding:.7em;border-radius:50%;}',
    '.player-panel__line-two .button svg{width:1.2em!important;height:1.2em!important;}',

    /* Верх: штатна назва, чипи роздільності/джерела та окремі close і PiP. */
    '.player-info{pointer-events:none;z-index:4;text-align:center;}',
    '.player-info__body{padding:max(1.1em,env(safe-area-inset-top)) 5.2em 0;display:flex;flex-direction:column;align-items:center;}',
    '.player-info .head-backward,.player-info__line{display:none!important;}',
    '.player-info__title{font-size:clamp(1.1em,2.4vw,1.4em);font-weight:700;letter-spacing:.03em;line-height:1.25;width:min(74vw,48em);margin:0;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '.player-info__values{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:.45em;margin-top:.45em;}',
    '.player.player--ios .player-info__values{display:flex!important;}',
    '.player-info__values>div{display:flex;align-items:center;margin:0;padding:.28em .75em;border-radius:2em;font-size:.76em;line-height:1.3;white-space:nowrap;}',
    '.player-info__values .value--stat,.player-info__values .value--speed,.player-info__values .value--pieces{display:none!important;}',
    '.player-info__values .value--size span{background:transparent!important;padding:0!important;}',
    '.player-info__values .value--name span{font-weight:600;}',
    '.mv-top{position:fixed;z-index:6;top:max(1.1em,env(safe-area-inset-top));left:max(1.2em,env(safe-area-inset-left));display:flex;gap:.65em;align-items:center;transition:opacity .3s,transform .3s;opacity:0;transform:translateY(-1.2em);pointer-events:none;}',
    '.player--panel-visible .mv-top{opacity:1;transform:none;pointer-events:auto;}',
    '.mv-btn{box-sizing:border-box;width:3.05em;height:3.05em;display:flex;align-items:center;justify-content:center;border-radius:50%;color:#fff;cursor:pointer;}',
    '.mv-btn svg{width:1.4em;height:1.4em;}',
    '.mv-clock{position:fixed;z-index:6;top:max(1.1em,env(safe-area-inset-top));right:max(1.2em,env(safe-area-inset-right));display:flex;align-items:center;justify-content:center;min-width:3.4em;padding:.72em .95em;border-radius:2em;background:rgba(255,255,255,.16);-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.24);box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 6px 20px rgba(0,0,0,.3);color:#fff;font-size:1.05em;font-weight:800;line-height:1;font-variant-numeric:tabular-nums;letter-spacing:.04em;pointer-events:none;opacity:0;transform:translateY(-1.2em);transition:opacity .3s,transform .3s;}',
    '.player--panel-visible .mv-clock{opacity:1;transform:none;}',

    /* Нижні дії: плейлист і наступна серія зліва; решта штатних дій справа. */
    'body.true--mobile .player-panel .player-panel__tv-visible{display:flex!important;}',
    'body.true--mobile .player-panel .player-panel__mobile-visible,.player-panel .player-panel__right.player-panel__mobile-visible{display:none!important;}',
    '.player-panel__box-buttons:empty,.player-panel__box-buttons:not(:has(.button:not(.hide))){display:none!important;}',
    '.player-panel__tv-visible .player-panel__quality,.player-panel__tv-visible .player-panel__volume,.player-panel__tv-visible .player-panel__pip{display:none!important;}',
    '.player-panel__mobile-visible .player-panel__quality,.player-panel__mobile-visible .player-panel__volume,.player-panel__mobile-visible .player-panel__pip{display:none!important;}',
    '.player-panel__playlist-buttons{display:flex!important;}',
    '.player-panel__playlist-buttons.hide{display:none!important;}',
    '.player-panel__tv-visible .button.hide:not(.player-panel__playinfo){display:none!important;}',
    '.player-panel__tv-visible .player-panel__settings,.player-panel__tv-visible .player-panel__subs,.player-panel__tv-visible .player-panel__tracks{display:flex!important;}',
    '.player-panel__tv-visible .player-panel__settings.hide,.player-panel__tv-visible .player-panel__subs.hide,.player-panel__tv-visible .player-panel__tracks.hide{display:none!important;}',
    '.player-panel__next-episode-name{font-size:.8em;max-width:18em;}',

    /* Компактний вибір формату відео під кнопкою у верхньому меню. */
    '.mv-size-button{position:relative;}',
    '.mv-size-menu{position:absolute;top:calc(100% + .45em);left:-1em;width:min(16.5em,calc(100vw - 2em));padding:.3em;border-radius:.9em;background:rgba(28,31,38,.92);-webkit-backdrop-filter:blur(24px) saturate(1.5);backdrop-filter:blur(24px) saturate(1.5);border:1px solid rgba(255,255,255,.2);box-shadow:0 12px 34px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.18);opacity:0;pointer-events:none;transform:translateY(-.35em) scale(.96);transform-origin:top left;transition:opacity .16s ease,transform .16s ease;z-index:20;}',
    '.mv-size-menu.is-open{opacity:1;pointer-events:auto;transform:none;}',
    '.mv-size-button>.mv-size-menu{left:calc(-1.6em - 5mm)!important;width:min(16em,calc(100vw - 2em))!important;padding:.3em!important;box-sizing:border-box;}',
    '.mv-size-menu__item{display:block;width:100%;padding:.5em .62em;border:0;border-radius:.62em;background:transparent;color:#fff;text-align:left;font:inherit;line-height:1.12;cursor:pointer;}',
    '.mv-size-menu__item + .mv-size-menu__item{margin-top:.08em;}',
    '.mv-size-menu__item.is-selected,.mv-size-menu__item:active{background:rgba(255,255,255,.18);}',
    '.mv-size-menu__title{display:block;font-size:.78em;font-weight:700;}',
    '.mv-size-menu__description{display:block;margin-top:.18em;color:rgba(255,255,255,.58);font-size:.62em;line-height:1.2;}',
    '.mv-size-menu__item.is-selected .mv-size-menu__description{color:rgba(255,255,255,.75);}',
    '.mv-size-menu__item--cinema .mv-size-menu__title::after{content:"21:9";float:right;font-size:.78em;opacity:.72;letter-spacing:.04em;}',
    '.player.mv-size-21-9{background:#000!important;}',
    '.player.mv-size-21-9 .player-video__video{left:8mm!important;top:0!important;width:calc(100% - 16mm)!important;height:100%!important;max-width:none!important;object-fit:fill!important;transform:none!important;}',
    '.player-panel__line-two .mv-quality-button{box-sizing:border-box!important;display:flex!important;align-items:center;justify-content:center;width:3.35em!important;min-width:3.35em!important;height:2.75em!important;padding:.35em .2em!important;margin:0!important;border-radius:50%!important;font-size:.72em;font-weight:800;letter-spacing:.02em;line-height:1;}',
    '.mv-quality-capsule{display:flex;align-items:center;gap:.12em;padding:.12em;border-radius:3em;background:rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 6px 20px rgba(0,0,0,.25);}',
    '.player-panel__line-two .mv-quality-capsule .mv-quality-button,.player-panel__line-two .mv-quality-capsule .mv-mute-button{flex:0 0 auto;}',
    '.player-panel__line-two .mv-quality-capsule{min-height:3.2em;padding:.12em .35em;}',
    '.player-panel__line-two .mv-quality-capsule .mv-quality-button{width:4.15em!important;min-width:4.15em!important;height:3.2em!important;border-radius:2em!important;background:transparent!important;}',
    '.mv-mute-button{box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:3.2em;height:3.2em;padding:.78em;border-radius:50%;background:rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 6px 20px rgba(0,0,0,.25);color:#fff;cursor:pointer;}',
    '.mv-mute-button svg{width:1.2em!important;height:1.2em!important;}',
    '.mv-mute-button .mv-mute-line{display:none;}',
    '.mv-mute-button.is-muted .mv-mute-line{display:block;}',
    '.mv-speed-badge{position:fixed;z-index:8;top:42%;display:flex;align-items:center;justify-content:center;min-width:4.8em;padding:.58em .82em;border-radius:2em;background:rgba(28,31,38,.78);-webkit-backdrop-filter:blur(18px) saturate(1.7);backdrop-filter:blur(18px) saturate(1.7);border:1px solid rgba(255,255,255,.34);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 8px 24px rgba(0,0,0,.38);color:#fff;font-size:1.05em;font-weight:800;letter-spacing:.04em;opacity:0;pointer-events:none;transform:translateY(-50%) scale(.72);transition:opacity .18s ease,transform .18s ease;}',
    '.mv-speed-badge--left{left:18%;}',
    '.mv-speed-badge--right{right:18%;}',
    '.mv-speed-badge.is-visible{opacity:1;transform:translateY(-50%) scale(1);animation:mv-speed-pulse .9s ease-in-out infinite alternate;}',
    '@keyframes mv-speed-pulse{from{box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 8px 24px rgba(0,0,0,.38);filter:brightness(1)}to{box-shadow:inset 0 1px 0 rgba(255,255,255,.48),0 10px 30px rgba(255,255,255,.16);filter:brightness(1.12)}}',
    '@media (max-width:480px){.mv-size-menu{width:min(16em,calc(100vw - 2em));font-size:.94em;}}',

    /* У портреті не повертаємо весь плеєр: стискаємо центральні кнопки під екран. */
    '@media (orientation:portrait){.player-panel__body{padding:max(1em,env(safe-area-inset-top)) max(.9em,env(safe-area-inset-right)) max(1.15em,env(safe-area-inset-bottom)) max(.9em,env(safe-area-inset-left));font-size:clamp(.82em,3.4vw,1em)}.player-panel__center{top:50%!important;gap:1.35em}.player-panel__line-two .player-panel__center{top:50%!important;z-index:8}.player-panel__center .player-panel__playpause{flex-basis:4.5em;width:4.5em;height:4.5em;min-width:4.5em;min-height:4.5em}.mv-skip{width:3.4em;height:3.4em}.player-panel__apex{width:100%;max-width:none;margin-bottom:.7em}.player-panel__apex-left-side{max-width:100%;min-width:0}.player-panel__apex-right-side{min-width:0}.player-next__episode{box-sizing:border-box;width:100%;min-width:0;max-width:100%;min-height:6.4em;padding:.5em .65em}.player-next__thumbnail,.player-next__thumbnail-img{width:6.6em!important;min-width:6.6em;height:4em!important;flex-basis:6.6em}.player-next__body{min-width:0}.player-next__episode-title{max-width:calc(100vw - 12em)}.player-panel__timenow,.player-panel__timeend{font-size:.7em}.player-panel__line-two{gap:.35em}.player-panel__line-two .player-panel__left,.player-panel__line-two .player-panel__right{gap:.35em;min-width:0}.player-panel__line-two .button{width:2.6em;height:2.6em;padding:.62em}.player-panel__line-two .player-panel__box-buttons{max-width:100%;overflow:visible}.player-info__body{padding-top:max(1.1em,env(safe-area-inset-top));padding-left:4.5em;padding-right:4.5em}.player-info__title{width:calc(100vw - 9em);max-width:100%;font-size:1.05em}.player-info__values{max-width:calc(100vw - 2em);gap:.35em}.mv-top{top:max(1.1em,env(safe-area-inset-top));left:max(.9em,env(safe-area-inset-left));gap:.45em}.mv-clock{top:max(1.1em,env(safe-area-inset-top));right:max(.9em,env(safe-area-inset-right));font-size:.9em}.mv-btn{width:2.85em;height:2.85em}}'
  ].join('\n');

  function addStyle() {
    if (document.getElementById('movily-player-ui-style')) return;
    var s = document.createElement('style');
    s.id = 'movily-player-ui-style';
    s.textContent = css;
    document.head.appendChild(s);
  }

  var ICON_CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  var ICON_PIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3.5"/><rect x="12" y="11" width="6" height="5" rx="1" fill="currentColor" stroke="none"/></svg>';
  var ICON_SIZE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M8 10h3V7m5 7h-3v3M8 14h3v3m5-7h-3V7"/></svg>';
  var ICON_REW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4h4"/><text x="12" y="15.5" text-anchor="middle" font-size="8" font-weight="700" fill="#fff" stroke="none">10</text></svg>';
  var ICON_FWD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.5-5.8"/><path d="M20 4v4h-4"/><text x="12" y="15.5" text-anchor="middle" font-size="8" font-weight="700" fill="#fff" stroke="none">10</text></svg>';

  var SIZE_MODES = [
    { value: 'default', label: 'За замовчуванням', description: 'Розмір відео за замовчуванням' },
    { value: 'cover', label: 'Розширити', description: 'Розширює відео на весь екран' },
    { value: 'fill', label: 'Заповнити', description: 'Помістити відео на весь екран' },
    { value: 'cinema219', label: '21:9', description: 'Повна висота, чорні поля по 8 мм з боків', cinema: true }
  ];
  var clockTimer = 0;
  var clockElement = null;

  function updateClock() {
    if (!clockElement) return;
    var now = new Date();
    clockElement.textContent = ('0' + now.getHours()).slice(-2) + ':' + ('0' + now.getMinutes()).slice(-2);
  }

  function startClock(element) {
    stopClock();
    clockElement = element;
    updateClock();
    clockTimer = setInterval(updateClock, 15000);
  }

  function stopClock() {
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = 0;
    clockElement = null;
  }

  function currentSize() {
    try { return L().Storage.get('player_size', 'cinema219') || 'cinema219'; }
    catch (e) { return 'cinema219'; }
  }

  function setSizeButtonLabel(button, value) {
    var label = 'Розмір відео';
    for (var i = 0; i < SIZE_MODES.length; i++) {
      if (SIZE_MODES[i].value === value) { label += ': ' + SIZE_MODES[i].label; break; }
    }
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
  }

  function setVideoSize(value) {
    var player = document.querySelector('.player');
    var cinema = value === 'cinema219';
    if (player) player.classList.toggle('mv-size-21-9', cinema);
    if (document.body) document.body.classList.toggle('lampa-player-cinema-fill', cinema);
    var coreValue = value === 'cinema219' ? 'default' : value;
    try {
      if (L().PlayerPanel && L().PlayerPanel.listener) {
        L().PlayerPanel.listener.send('size', { size: coreValue });
      } else if (L().PlayerVideo) {
        L().PlayerVideo.size(coreValue);
      }
    } catch (e) {}
    try { L().Storage.set('player_size', value); } catch (e) {}
  }

  function closeSizeMenu(menu) {
    if (menu) menu.classList.remove('is-open');
  }

  function openSizeMenu(button) {
    var menu = button.querySelector('.mv-size-menu');
    if (!menu) return;
    var open = menu.classList.toggle('is-open');
    if (!open) return;
    var current = currentSize();
    var items = menu.querySelectorAll('.mv-size-menu__item');
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle('is-selected', items[i].getAttribute('data-size') === current);
    }
  }

  function video() {
    try { return L().PlayerVideo.video(); }
    catch (e) { return document.querySelector('.player video'); }
  }

  function seek(delta) {
    var v = video();
    if (!v || !isFinite(v.duration)) return;
    v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + delta));
    try { L().PlayerPanel.listener.send('visible', { status: true }); } catch (e) {}
  }

  function bindTap(el, fn) {
    var lastAt = 0;
    function invoke(e) {
      var now = Date.now();
      if (now - lastAt < 280) return;
      lastAt = now;
      if (e && e.stopPropagation) e.stopPropagation();
      fn();
    }
    el.addEventListener('click', invoke);
    try { $(el).on('hover:enter', invoke); } catch (e) {}
  }

  function bindSideSpeedHold(player) {
    if (player.getAttribute('data-mv-speed-hold') === '1') return;
    player.setAttribute('data-mv-speed-hold', '1');
    var timer = 0;
    var reverseTimer = 0;
    var active = false;
    var side = '';
    var previousRate = 1;
    var wasPaused = false;
    var leftBadge = document.createElement('div');
    leftBadge.className = 'mv-speed-badge mv-speed-badge--left';
    leftBadge.textContent = '↶ 2×';
    var rightBadge = document.createElement('div');
    rightBadge.className = 'mv-speed-badge mv-speed-badge--right';
    rightBadge.textContent = '2× ↷';
    player.appendChild(leftBadge);
    player.appendChild(rightBadge);

    function clearHold() {
      if (timer) clearTimeout(timer);
      if (reverseTimer) clearInterval(reverseTimer);
      timer = 0;
      reverseTimer = 0;
      leftBadge.classList.remove('is-visible');
      rightBadge.classList.remove('is-visible');
      if (!active) { side = ''; return; }
      var v = video();
      if (v) {
        v.playbackRate = previousRate;
        if (wasPaused) { try { v.pause(); } catch (e) {} }
        else if (side === 'left') { try { v.play(); } catch (e) {} }
      }
      active = false;
      side = '';
    }

    function isInteractive(target) {
      return target && target.closest && target.closest('.selector,.button,.mv-btn,.player-panel__timeline,input,button');
    }

    player.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1 || isInteractive(e.target)) return;
      var rect = player.getBoundingClientRect();
      var x = e.touches[0].clientX - rect.left;
      if (x < rect.width * .32) side = 'left';
      else if (x > rect.width * .68) side = 'right';
      else return;
      var v = video();
      if (!v) { side = ''; return; }
      timer = setTimeout(function () {
        active = true;
        if (side === 'left') leftBadge.classList.add('is-visible');
        else rightBadge.classList.add('is-visible');
        try { L().PlayerPanel.listener.send('visible', { status: false }); } catch (err) {}
        previousRate = v.playbackRate || 1;
        wasPaused = v.paused;
        if (side === 'right') {
          v.playbackRate = 2;
          if (wasPaused) { try { v.play(); } catch (err) {} }
        } else {
          v.pause();
          reverseTimer = setInterval(function () {
            v.currentTime = Math.max(0, v.currentTime - .1);
          }, 50);
        }
      }, 320);
    }, { passive: false, capture: true });
    player.addEventListener('touchend', clearHold, { passive: true, capture: true });
    player.addEventListener('touchcancel', clearHold, { passive: true, capture: true });
    player.addEventListener('touchmove', function (e) {
      if (active && side && e.touches && e.touches.length === 1) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, { passive: false, capture: true });
  }

  function topButton(icon, label, action) {
    var button = document.createElement('div');
    button.className = 'mv-btn selector';
    button.setAttribute('role', 'button');
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
    button.innerHTML = icon;
    bindTap(button, action);
    return button;
  }

  function build() {
    var panel = document.querySelector('.player-panel');
    var player = document.querySelector('.player');
    if (!panel || !player || player.getAttribute('data-mv-ui') === '1') return;
    player.setAttribute('data-mv-ui', '1');
    bindSideSpeedHold(player);
    var cinema = currentSize() === 'cinema219';
    player.classList.toggle('mv-size-21-9', cinema);
    if (document.body) document.body.classList.toggle('lampa-player-cinema-fill', cinema);

    var center = panel.querySelector('.player-panel__center');
    var pp = center && center.querySelector('.player-panel__playpause');
    if (center && pp) {
      var back = document.createElement('div');
      back.className = 'mv-skip selector';
      back.setAttribute('role', 'button');
      back.setAttribute('aria-label', 'Назад на 10 секунд');
      back.innerHTML = ICON_REW;
      var fwd = document.createElement('div');
      fwd.className = 'mv-skip selector';
      fwd.setAttribute('role', 'button');
      fwd.setAttribute('aria-label', 'Вперед на 10 секунд');
      fwd.innerHTML = ICON_FWD;
      center.insertBefore(back, pp);
      center.appendChild(fwd);
      bindTap(back, function () { seek(-STEP); });
      bindTap(fwd, function () { seek(STEP); });
    }

    var top = document.createElement('div');
    top.className = 'mv-top';
    top.appendChild(topButton(ICON_CLOSE, 'Закрити плеєр', function () {
      try { L().Player.close(); } catch (e) {}
    }));
    top.appendChild(topButton(ICON_PIP, 'Картинка в картинці', function () {
      try {
        if (L().PlayerPanel && L().PlayerPanel.listener) L().PlayerPanel.listener.send('pip', {});
      } catch (e) {
        var pip = document.querySelector('.player-panel__pip');
        if (pip) pip.click();
      }
    }));
    var sizeButton = topButton(ICON_SIZE, 'Розмір відео', function () { openSizeMenu(sizeButton); });
    sizeButton.classList.add('mv-size-button');
    var sizeMenu = document.createElement('div');
    sizeMenu.className = 'mv-size-menu';
    sizeMenu.setAttribute('role', 'menu');
    for (var i = 0; i < SIZE_MODES.length; i++) {
      var mode = SIZE_MODES[i];
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'mv-size-menu__item' + (mode.cinema ? ' mv-size-menu__item--cinema' : '');
      item.setAttribute('data-size', mode.value);
      item.setAttribute('role', 'menuitemradio');
      item.innerHTML = '<span class="mv-size-menu__title">' + mode.label + '</span><span class="mv-size-menu__description">' + mode.description + '</span>';
      (function (value) {
        bindTap(item, function () {
          setVideoSize(value);
          setSizeButtonLabel(sizeButton, value);
          closeSizeMenu(sizeMenu);
        });
      })(mode.value);
      sizeMenu.appendChild(item);
    }
    sizeButton.appendChild(sizeMenu);
    setSizeButtonLabel(sizeButton, currentSize());
    top.appendChild(sizeButton);
    document.addEventListener('click', function (e) {
      if (!sizeButton.contains(e.target)) closeSizeMenu(sizeMenu);
    });
    player.appendChild(top);

    var tracksButton = panel.querySelector('.player-panel__tracks');
    var qualityButton = panel.querySelector('.player-panel__quality');
    if (tracksButton && qualityButton && !panel.querySelector('.mv-quality-button')) {
      var qualityCapsule = document.createElement('div');
      qualityCapsule.className = 'mv-quality-capsule';
      var customQuality = document.createElement('div');
      customQuality.className = 'mv-quality-button button selector';
      customQuality.setAttribute('role', 'button');
      customQuality.setAttribute('aria-label', 'Якість відео');
      customQuality.setAttribute('title', 'Якість відео');
      customQuality.textContent = qualityButton.textContent || 'HD';
      bindTap(customQuality, function () {
        try { $(qualityButton).trigger('hover:enter'); }
        catch (e) { qualityButton.click(); }
      });
      var muteButton = document.createElement('div');
      muteButton.className = 'mv-mute-button selector';
      muteButton.setAttribute('role', 'button');
      muteButton.setAttribute('aria-label', 'Увімкнути звук');
      muteButton.setAttribute('title', 'Увімкнути звук');
      muteButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4h3l4 3V7l-4 3H4z"/><path d="M15 9.5c1.8 1.4 1.8 3.6 0 5"/><path class="mv-mute-line" d="M16 8l5 8"/></svg>';
      function syncMute() {
        var currentVideo = video();
        var muted = !!(currentVideo && currentVideo.muted);
        muteButton.classList.toggle('is-muted', muted);
        muteButton.setAttribute('aria-label', muted ? 'Увімкнути звук' : 'Вимкнути звук');
        muteButton.setAttribute('title', muted ? 'Увімкнути звук' : 'Вимкнути звук');
      }
      bindTap(muteButton, function () {
        var currentVideo = video();
        if (!currentVideo) return;
        currentVideo.muted = !currentVideo.muted;
        syncMute();
      });
      qualityCapsule.appendChild(customQuality);
      var tracksGroup = tracksButton.parentNode;
      var controlsRight = tracksButton.closest ? tracksButton.closest('.player-panel__right') : null;
      (controlsRight || tracksGroup).insertBefore(qualityCapsule, tracksGroup);
      (controlsRight || tracksGroup).insertBefore(muteButton, tracksGroup);
      syncMute();
      try {
        L().PlayerPanel.listener.follow('quality', function () {
          customQuality.textContent = qualityButton.textContent || 'HD';
          setTimeout(syncMute, 0);
        });
      } catch (e) {}
    }

    var clock = document.createElement('div');
    clock.className = 'mv-clock';
    clock.setAttribute('role', 'timer');
    clock.setAttribute('aria-label', 'Поточний час');
    player.appendChild(clock);
    startClock(clock);
  }

  function tick() { try { build(); } catch (e) {} }

  function start() {
    addStyle();
    try { L().Player.listener.follow('start', function () { setTimeout(tick, 0); setTimeout(tick, 400); }); } catch (e) {}
    try { L().Player.listener.follow('destroy', stopClock); } catch (e) {}
    tick();
  }

  if (L() && L().Player && L().Player.listener && document.head) start();
  else {
    var t = setInterval(function () {
      if (L() && L().Player && L().Player.listener && document.head) { clearInterval(t); start(); }
    }, 300);
    setTimeout(function () { clearInterval(t); }, 30000);
  }
})();


/* ===== shaka ===== */
/*!
 * Movily: Shaka Player замість hls.js у вбудованому плеєрі Lampa.
 * Lampa викликає лише невелику частину API hls.js (loadSource, attachMedia, levels, currentLevel,
 * audioTracks/audioTrack, subtitleTracks/subtitleTrack, on(Events), destroy, Hls.isSupported).
 * Цей адаптер реалізує саме її поверх Shaka, тож код Lampa не змінюється.
 * Якщо Shaka не підтримується або потік не відкрився, плеєр автоматично повертається на оригінальний hls.js.
 */
(function () {
  'use strict';
  function isAppleMobile() {
    var ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  /* iOS/iPadOS: do not replace Hls. Safari's native HLS is the most reliable path. */
  if (isAppleMobile()) {
    window.__movily_shaka_apple_native = true;
    return;
  }
  if (window.__movily_shaka) return;
  window.__movily_shaka = true;

  var SRC = (window.__movily_player_base || '') + 'shaka-player.compiled.js';
  var RealHls = null;
  function log() { try { console.log.apply(console, ['Player', 'shaka'].concat([].slice.call(arguments))); } catch (e) {} }

  /* Ключі подій збігаються зі значеннями hls.js, тому Lampa (і її відкат на справжній hls.js) працюють без перекладу */
  var Events = {
    ERROR: 'hlsError', MANIFEST_LOADED: 'hlsManifestLoaded', MANIFEST_PARSED: 'hlsManifestParsed',
    SUBTITLE_TRACKS_UPDATED: 'hlsSubtitleTracksUpdated', CUES_PARSED: 'hlsCuesParsed'
  };
  var ErrorDetails = { MANIFEST_PARSING_ERROR: 'manifestParsingError' };

  function levelFromTrack(t, i) {
    return { id: t.id, index: i, width: t.width || 0, height: t.height || 0, bitrate: t.bandwidth || 0,
      name: t.label || (t.height ? t.height + 'p' : ''), attrs: { RESOLUTION: t.width && t.height ? t.width + 'x' + t.height : '' },
      _track: t };
  }

  function languageTitle(lang, index) {
    lang = String(lang || '').trim().replace(/_/g, '-');
    if (!lang || lang.toLowerCase() === 'und') return 'Аудіодоріжка ' + (index + 1);
    try {
      if (window.Intl && window.Intl.DisplayNames) {
        var locale = window.Lampa && window.Lampa.Storage && window.Lampa.Storage.get('language') || window.navigator && window.navigator.language || 'uk';
        var display = new window.Intl.DisplayNames([locale], { type: 'language' }).of(lang);
        if (display && display.toLowerCase() !== lang.toLowerCase()) return display;
      }
    } catch (e) {}
    var names = { uk: 'українська', en: 'англійська', ru: 'російська', pl: 'польська', de: 'німецька', fr: 'французька', es: 'іспанська', it: 'італійська', ja: 'японська', ko: 'корейська', zh: 'китайська', tr: 'турецька', pt: 'португальська', ar: 'арабська' };
    return names[lang.toLowerCase().split('-')[0]] || lang.toUpperCase();
  }

  function audioTitle(track, index) {
    var label = String(track.label || '').trim();
    var language = languageTitle(track.language || track.audioLanguage, index);
    var title = label && label.toLowerCase() !== language.toLowerCase() ? label + ' · ' + language : label || language;
    var channels = Number(track.channelsCount || 0);
    if (channels > 1) {
      var layout = channels === 6 ? '5.1' : channels === 8 ? '7.1' : channels + 'ch';
      if (title.indexOf(layout) < 0) title += ' · ' + layout;
    }
    return title;
  }

  function variantAudioMatch(variant, audio) {
    if (!audio) return false;
    if (audio.variantAudioId != null) return variant.audioId != null && String(variant.audioId) === String(audio.variantAudioId);
    var language = variant.audioLanguage || variant.language || 'und';
    if (String(language).toLowerCase() !== String(audio.language || 'und').toLowerCase()) return false;
    if (variant.label && audio.label && variant.label !== audio.label) return false;
    var roles = variant.audioRoles || [];
    if (roles.length && audio.roles && audio.roles.length && roles.join(',') !== audio.roles.join(',')) return false;
    return !(variant.channelsCount && audio.channelsCount && variant.channelsCount !== audio.channelsCount);
  }

  function ShakaHls(cfg) {
    var self = this, shaka = window.shaka;
    var handlers = {}, video = null, player = null, destroyed = false, loadedSrc = null;
    var autoABR = true, curLevel = -1;
    var transientRecoveryTimer = null, transientRecoveryCount = 0;
    self.levels = []; self.audioTracks = []; self.subtitleTracks = [];
    self.streamController = {};
    var langs = [], audioIdx = 0, subIdx = -1;

    /* Lampa спершу викликає loadSource(), а .on(...) підписує після нього; тож події віддаємо з затримкою,
       щоб усі слухачі встигли зареєструватися (інакше MANIFEST_LOADED губиться і відео не стартує). */
    function emit(ev, data) {
      setTimeout(function () {
        if (destroyed) return;
        (handlers[ev] || []).slice().forEach(function (f) { try { f(ev, data || {}); } catch (e) { log('handler', e && e.message); } });
      }, 0);
    }
    self.on = function (ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); };
    self.off = function (ev, fn) { handlers[ev] = (handlers[ev] || []).filter(function (f) { return f !== fn; }); };

    function ensure() {
      if (player || destroyed || !video) return;
      player = new shaka.Player();
      var requestedTimeout = Number(cfg && cfg.manifestLoadTimeout) || 10000;
      var manifestTimeout = Math.min(Math.max(requestedTimeout, 4000), 12000);
      var retry = { timeout: Math.max(manifestTimeout, 15000), maxAttempts: 6, baseDelay: 500, backoffFactor: 2, fuzzFactor: 0.5 };
      player.configure({
        manifest: { retryParameters: retry },
        streaming: { bufferingGoal: 45, rebufferingGoal: 3, stallEnabled: true, retryParameters: retry },
        abr: { enabled: true }
      });
      player.addEventListener('error', function (e) {
        var d = (e && e.detail) || {};
        var fatal = d.severity === 2;
        var manifest = d.category === 4;
        var transient = !manifest && (d.code === 1001 || d.code === 1002 || d.code === 1003 || d.code === 1010);
        if (transient && player && !destroyed) {
          transientRecoveryCount++;
          if (transientRecoveryTimer) clearTimeout(transientRecoveryTimer);
          transientRecoveryTimer = setTimeout(function () {
            transientRecoveryTimer = null;
            try {
              if (player && typeof player.retryStreaming === 'function') player.retryStreaming();
            } catch (err) { log('відновлення streaming', err && err.message); }
          }, Math.min(2000, 250 + transientRecoveryCount * 250));
          emit(Events.ERROR, { reason: d.message || String(d.code), details: 'shaka:' + d.code, fatal: false });
          return;
        }
        emit(Events.ERROR, { reason: d.message || String(d.code), details: manifest ? ErrorDetails.MANIFEST_PARSING_ERROR : 'shaka:' + d.code, fatal: fatal || manifest });
      });
      player.addEventListener('adaptation', function () { try { emit('shakaAdaptation', {}); } catch (e) {} });
      player.attach(video).then(function () { if (loadedSrc) start(); }).catch(function (e) {
        emit(Events.ERROR, { reason: String(e && e.message), details: 'shaka:attach', fatal: true });
      });
    }

    function readTracks() {
      var vt = player.getVariantTracks();
      var seen = {}, vids = [];
      vt.forEach(function (t) {
        var k = (t.width || 0) + 'x' + (t.height || 0);
        if (!seen[k] || (t.bandwidth || 0) > (seen[k].bandwidth || 0)) seen[k] = t;
      });
      Object.keys(seen).forEach(function (k) { vids.push(seen[k]); });
      vids.sort(function (a, b) { return (a.height || 0) - (b.height || 0) || (a.bandwidth || 0) - (b.bandwidth || 0); });
      self.levels = vids.map(levelFromTrack);

      var audio = [];
      try { audio = typeof player.getAudioTracks === 'function' ? player.getAudioTracks() || [] : []; } catch (e) { audio = []; }
      var variantAudio = [], byAudioId = {};
      // У частини HLS/DASH-маніфестів Shaka не заповнює audioId. Не відкидаємо
      // такі варіанти: групуємо їх за мовою/назвою/роллю, а повністю безіменні
      // варіанти залишаємо окремими за id, щоб озвучки не зливалися в одну.
      vt.forEach(function (t, index) {
        var language = t.audioLanguage || t.language || 'und';
        var roles = t.audioRoles || [];
        var baseKey = [language, t.label || '', roles.join(','), t.channelsCount || '', t.audioCodec || ''].join('|');
        var key = t.audioId != null ? String(t.audioId) : baseKey;
        if (t.audioId == null && baseKey === 'und|||0|') key += '|variant:' + (t.id == null ? index : t.id);
        var item = byAudioId[key];
        if (!item) {
          item = byAudioId[key] = { variantAudioId: t.audioId, language: language, label: t.label || '', roles: roles, channelsCount: t.channelsCount || 0, active: !!t.active };
          variantAudio.push(item);
        } else if (t.active) item.active = true;
      });
      if (variantAudio.length) {
        var usedAudio = [];
        variantAudio.forEach(function (a, index) {
          var sourceIndex = audio.findIndex(function (t, i) {
            if (usedAudio[i]) return false;
            return String(t.language || 'und').toLowerCase() === String(a.language || 'und').toLowerCase() &&
              (!a.label || !t.label || a.label === t.label) &&
              (!(a.roles || []).length || !(t.roles || []).length || a.roles.join(',') === t.roles.join(','));
          });
          if (sourceIndex < 0 && audio.length === variantAudio.length && !usedAudio[index]) sourceIndex = index;
          a.source = sourceIndex >= 0 ? audio[sourceIndex] : null;
          if (sourceIndex >= 0) {
            usedAudio[sourceIndex] = true;
            var source = audio[sourceIndex];
            if ((!a.language || a.language === 'und') && source.language) a.language = source.language;
            a.label = a.label || source.label || '';
            a.roles = a.roles.length ? a.roles : source.roles || [];
            a.channelsCount = a.channelsCount || source.channelsCount || 0;
          }
        });
        langs = variantAudio;
      } else {
        langs = audio.map(function (t) {
          return { source: t, language: t.language || t.audioLanguage || 'und', label: t.label || '', roles: t.roles || t.audioRoles || [], channelsCount: t.channelsCount || 0, active: !!t.active };
        });
      }
      if (!langs.length) {
        var seenAudio = {};
        vt.forEach(function (t, index) {
          var lang = t.audioLanguage || t.language || 'und', label = t.label || '', roles = t.audioRoles || [];
          var key = [lang, label, roles.join(','), t.channelsCount || '', t.audioCodec || ''].join('|');
          if (lang === 'und' && !label && !roles.length && !t.channelsCount && !t.audioCodec) key += '|variant:' + (t.id == null ? index : t.id);
          if (!seenAudio[key]) {
            var item = { source: null, language: lang, label: label, roles: roles, channelsCount: t.channelsCount || 0, active: !!t.active };
            seenAudio[key] = item;
            langs.push(item);
          } else if (t.active) seenAudio[key].active = true;
        });
      }
      self.audioTracks = langs.map(function (a, i) {
        var title = audioTitle(a, i);
        var language = languageTitle(a.language, i), label = String(a.label || '').trim();
        if (label.toLowerCase() === language.toLowerCase()) label = '';
        var channels = Number(a.channelsCount || 0);
        if (channels > 1) {
          var layout = channels === 6 ? '5.1' : channels === 8 ? '7.1' : channels + 'ch';
          if (label.indexOf(layout) < 0) label = label ? label + ' · ' + layout : layout;
        }
        return { id: i, name: title, lang: a.language, language: language, label: label };
      });
      var ai = langs.findIndex(function (a) { return a.active; });
      if (ai >= 0) audioIdx = ai;
      else if (audioIdx >= langs.length) audioIdx = 0;
      var tt = player.getTextTracks();
      self.subtitleTracks = tt.map(function (t, i) { return { id: i, name: t.label || t.language || 'Sub ' + (i + 1), lang: t.language, _t: t }; });
    }

    function start() {
      if (destroyed || !player || !loadedSrc) return;
      player.load(loadedSrc).then(function () {
        if (destroyed) return;
        readTracks();
        emit(Events.MANIFEST_LOADED, { levels: self.levels, audioTracks: self.audioTracks, subtitleTracks: self.subtitleTracks });
        emit(Events.MANIFEST_PARSED, { levels: self.levels });
        if (self.subtitleTracks.length) emit(Events.SUBTITLE_TRACKS_UPDATED, { subtitleTracks: self.subtitleTracks });
      }).catch(function (e) {
        if (destroyed) return;
        var manifest = e && e.category === 4;
        emit(Events.ERROR, { reason: (e && e.message) || String(e), details: manifest ? ErrorDetails.MANIFEST_PARSING_ERROR : 'shaka:load', fatal: true });
      });
    }

    self.loadSource = function (src) { loadedSrc = src; if (player) start(); };
    self.attachMedia = function (el) { video = el; ensure(); };

    Object.defineProperty(self, 'currentLevel', {
      get: function () { return autoABR ? -1 : curLevel; },
      set: function (i) {
        if (!player) return;
        i = Number(i);
        if (i < 0 || !self.levels[i]) { autoABR = true; curLevel = -1; player.configure({ abr: { enabled: true } }); return; }
        autoABR = false; curLevel = i;
        player.configure({ abr: { enabled: false } });
        var want = self.levels[i]._track, aud = langs[audioIdx];
        var cand = player.getVariantTracks().filter(function (t) { return (t.width || 0) === (want.width || 0) && (t.height || 0) === (want.height || 0); });
        var pick = cand.filter(function (t) { return variantAudioMatch(t, aud); }).sort(function (a, b) { return b.bandwidth - a.bandwidth; })[0] ||
          cand.sort(function (a, b) { return b.bandwidth - a.bandwidth; })[0];
        if (pick) player.selectVariantTrack(pick, true);
      }
    });
    Object.defineProperty(self, 'audioTrack', {
      get: function () { return audioIdx; },
      set: function (i) {
        if (!player || !langs[i]) return;
        audioIdx = i;
        var audio = langs[i];
        if (audio.variantAudioId != null) {
          var variants = player.getVariantTracks();
          var active = variants.find(function (t) { return t.active; });
          var candidates = variants.filter(function (t) { return String(t.audioId) === String(audio.variantAudioId); });
          if (active) {
            var sameSize = candidates.filter(function (t) { return t.width === active.width && t.height === active.height; });
            if (sameSize.length) candidates = sameSize;
          }
          candidates.sort(function (a, b) { return (b.bandwidth || 0) - (a.bandwidth || 0); });
          if (candidates.length) { player.selectVariantTrack(candidates[0], true); return; }
        }
        try {
          if (typeof player.selectAudioTrack === 'function' && audio.source) player.selectAudioTrack(audio.source);
          else player.selectAudioLanguage(audio.language, (audio.roles || [])[0]);
        } catch (e) { player.selectAudioLanguage(audio.language, (audio.roles || [])[0]); }
      }
    });
    Object.defineProperty(self, 'subtitleTrack', {
      get: function () { return subIdx; },
      set: function (i) {
        if (!player) return;
        subIdx = Number(i);
        var t = self.subtitleTracks[subIdx];
        if (!t) { player.setTextTrackVisibility(false); return; }
        player.selectTextTrack(t._t);
        player.setTextTrackVisibility(true);
      }
    });

    self.destroy = function () {
      destroyed = true;
      if (transientRecoveryTimer) { clearTimeout(transientRecoveryTimer); transientRecoveryTimer = null; }
      var p = player; player = null;
      if (p) { try { p.destroy(); } catch (e) {} }
      handlers = {};
    };
  }
  ShakaHls.Events = Events;
  ShakaHls.ErrorDetails = ErrorDetails;
  ShakaHls.isSupported = function () { return !!(window.shaka && shaka.Player && shaka.Player.isBrowserSupported()); };

  /* Shaka є основним рушієм; hls.js лишається автоматичним fallback для сумісності. */
  function Wrapper(cfg) {
    var self = this, impl = null, usingShaka = ShakaHls.isSupported() && !!RealHls, src = null, el = null, started = false;
    var listeners = [];
    var parserTimer = null, startupTimer = null;
    function clearTimer(name) {
      if (name === 'parser' && parserTimer) { clearTimeout(parserTimer); parserTimer = null; }
      if (name === 'startup' && startupTimer) { clearTimeout(startupTimer); startupTimer = null; }
    }
    function build(shaka) {
      impl = shaka ? new ShakaHls(cfg) : new RealHls(cfg);
      listeners.forEach(function (l) { impl.on(shaka ? l.s : l.r, l.fn); });
      sync();
    }
    function sync() {
      ['levels', 'audioTracks', 'subtitleTracks', 'streamController'].forEach(function (k) {
        Object.defineProperty(self, k, { configurable: true, get: function () { return impl[k]; } });
      });
    }
    function fallback(reason) {
      if (!usingShaka || !RealHls) return false;
      clearTimer('parser');
      clearTimer('startup');
      log('перехід на hls.js:', reason);
      var old = impl;
      usingShaka = false;
      try { old.destroy(); } catch (e) {}
      build(false);
      if (src) impl.loadSource(src);
      if (el) impl.attachMedia(el);
      return true;
    }
    function markPlaying() {
      started = true;
      clearTimer('startup');
    }
    function watchStartup() {
      if (!usingShaka || started || !src || !el) return;
      clearTimer('startup');
      startupTimer = setTimeout(function () {
        if (!started) fallback('тайм-аут запуску відео');
      }, 20000);
    }
    self.on = function (ev, fn) {
      var sKey = ev, rKey = ev;
      var rec = { s: sKey, r: rKey, fn: function (e, d) {
        if (ev === Events.ERROR && usingShaka && !started && d && d.fatal && RealHls && src && el) {
          fallback(d.reason || 'помилка Shaka');
          return;
        }
        fn(e, d);
      } };
      listeners.push(rec);
      if (impl) impl.on(usingShaka ? rec.s : rec.r, rec.fn);
    };
    self.loadSource = function (s) {
      src = s;
      impl.loadSource(s);
      /* Lampa також створює Hls лише для читання маніфесту, без attachMedia. */
      if (usingShaka && !el) parserTimer = setTimeout(function () {
        if (usingShaka && !el) fallback('режим розбору маніфесту Lampa');
      }, 0);
      watchStartup();
    };
    self.attachMedia = function (e) {
      clearTimer('parser');
      el = e;
      if (el && el.addEventListener) el.addEventListener('playing', markPlaying);
      impl.attachMedia(e);
      watchStartup();
    };
    self.destroy = function () {
      clearTimer('parser');
      clearTimer('startup');
      if (el && el.removeEventListener) el.removeEventListener('playing', markPlaying);
      try { impl.destroy(); } catch (e) {}
    };
    ['currentLevel', 'audioTrack', 'subtitleTrack'].forEach(function (k) {
      Object.defineProperty(self, k, { get: function () { return impl[k]; }, set: function (v) { impl[k] = v; } });
    });
    build(usingShaka);
  }
  Wrapper.Events = Events;
  Wrapper.ErrorDetails = ErrorDetails;
  Wrapper.isSupported = function () { return ShakaHls.isSupported() || (RealHls ? RealHls.isSupported() : false); };
  Wrapper.__real = null;

  function load(cb) {
    if (window.shaka) return cb();
    var s = document.createElement('script');
    s.src = SRC;
    s.onload = function () { try { shaka.polyfill.installAll(); } catch (e) {} cb(); };
    s.onerror = function () { log('не вдалося завантажити Shaka, лишається hls.js'); };
    document.head.appendChild(s);
  }

  function forceProgramHls() {
    /* iOS Safari грає HLS нативно, тоді hls.js (а з ним і Shaka) не використовується.
       Налаштування Lampa «hlsjs» змушує плеєр іти через програмний рушій. */
    try {
      if (ShakaHls.isSupported() && Lampa.Storage.get('player_hls_method', '') !== 'hlsjs') {
        Lampa.Storage.set('player_hls_method', 'hlsjs');
      }
    } catch (e) {}
  }
  function install() {
    var cur = window.Hls;
    if (cur === Wrapper) return;
    if (!cur) return false;
    RealHls = cur;
    Wrapper.__real = cur;
    Wrapper.Events = Object.assign({}, cur.Events);
    Wrapper.ErrorDetails = cur.ErrorDetails || ErrorDetails;
    window.Hls = Wrapper;
    if (ShakaHls.isSupported()) forceProgramHls();
    log('активовано, версія', window.shaka && shaka.Player.version);
    return true;
  }

  function start() {
    load(function () {
      if (install()) return;
      var n = 0, t = setInterval(function () { if (install() || ++n > 100) clearInterval(t); }, 200);
    });
  }
  function wait() {
    if (window.Lampa && window.appready) return start();
    var t = setInterval(function () {
      if (window.Lampa && window.appready) { clearInterval(t); start(); }
    }, 300);
  }
  wait();
})();

/* ===== pip ===== */
// 1.0.4.11 mobile UI + SRT/VTT subs + CustomSubs reinstate + rebind playlist/next/prev after PiP 130926
(function () {
	"use strict";

	var pipActive = false;
	var pipContainer = null;
	var originalVideoParent = null;
	var originalVideo = null;
	var originalSubtitles = null;
	var originalPlayerVideoDestroy = null;
	var originalPlayerClose = null;
	var originalPlayerPlay = null;
	var isEnteringPiP = false;
	var isExitingPiP = false;
	var pipActivatedTime = 0;
	var savedPlayData = null;
	var playerContainer = null;
	var savedPanelState = null;
	var capturedEvents = {};
	var pipTimelineInterval = null;
	var savedTimelineHash = null;
	var savedSegments = null;
	var savedPlaylist = null;

	/**
	 * After PiP, playlist / next / prev often keep looking clickable but
	 * their handlers are dead (panel re-render). Re-bind via PlayerPanel.listener.
	 */
	function rebindPlaylistButtons() {
		var panel = document.querySelector(".player-panel");
		if (!panel) return;

		function bind(btn, eventName) {
			if (!btn || !btn.parentNode) return;

			// Clone drops dead/duplicated listeners left after PiP panel re-render
			var clone = btn.cloneNode(true);
			btn.parentNode.replaceChild(clone, btn);
			btn = clone;

			btn.addEventListener(
				"click",
				function (e) {
					e.stopPropagation();
					if (e.stopImmediatePropagation) e.stopImmediatePropagation();
					e.preventDefault();
					if (Lampa.PlayerPanel && Lampa.PlayerPanel.listener) {
						Lampa.PlayerPanel.listener.send(eventName, {});
					}
				},
				true
			);

			if (window.$) {
				$(btn).on("hover:enter", function () {
					if (Lampa.PlayerPanel && Lampa.PlayerPanel.listener) {
						Lampa.PlayerPanel.listener.send(eventName, {});
					}
				});
			}
		}

		// Mobile + TV strips can both exist in DOM — rebind every instance
		Array.prototype.forEach.call(
			panel.querySelectorAll(".player-panel__playlist"),
			function (b) {
				bind(b, "playlist");
			}
		);
		Array.prototype.forEach.call(
			panel.querySelectorAll(".player-panel__next"),
			function (b) {
				bind(b, "next");
			}
		);
		Array.prototype.forEach.call(
			panel.querySelectorAll(".player-panel__prev"),
			function (b) {
				bind(b, "prev");
			}
		);
	}

	function savePanelState() {
		savedPanelState = { buttons: {}, playlistButtonsVisible: true };

		var panel = document.querySelector(".player-panel");
		if (panel) {
			var leftPrev = panel.querySelector(
				".player-panel__left .player-panel__prev"
			);
			var leftNext = panel.querySelector(
				".player-panel__left .player-panel__next"
			);
			var centerPrev = panel.querySelector(
				".player-panel__center .player-panel__prev"
			);
			var centerNext = panel.querySelector(
				".player-panel__center .player-panel__next"
			);

			if (leftPrev)
				savedPanelState.buttons["left-prev"] =
					!leftPrev.classList.contains("hide");
			if (leftNext)
				savedPanelState.buttons["left-next"] =
					!leftNext.classList.contains("hide");
			if (centerPrev)
				savedPanelState.buttons["center-prev"] =
					!centerPrev.classList.contains("hide");
			if (centerNext)
				savedPanelState.buttons["center-next"] =
					!centerNext.classList.contains("hide");

			var playlistBox = panel.querySelector(
				".player-panel__playlist-buttons"
			);
			if (playlistBox) {
				savedPanelState.playlistButtonsVisible =
					!playlistBox.classList.contains("hide");
			}
		}

		if (savedPlayData && savedPlayData.segments) {
			savedSegments = JSON.parse(JSON.stringify(savedPlayData.segments));
		} else {
			savedSegments = null;
		}
	}

	function safeCall(label, fn) {
		try {
			fn();
		} catch (err) {
			console.warn("[pip] restore step failed (" + label + "):", err);
		}
	}

	function restorePanelState() {
		if (!savedPanelState) return;

		var panel = document.querySelector(".player-panel");
		if (panel && savedPanelState.buttons) {
			safeCall("button visibility", function () {
				var leftPrev = panel.querySelector(
					".player-panel__left .player-panel__prev"
				);
				var leftNext = panel.querySelector(
					".player-panel__left .player-panel__next"
				);
				var centerPrev = panel.querySelector(
					".player-panel__center .player-panel__prev"
				);
				var centerNext = panel.querySelector(
					".player-panel__center .player-panel__next"
				);

				if (leftPrev && savedPanelState.buttons["left-prev"] !== undefined) {
					leftPrev.classList.toggle(
						"hide",
						!savedPanelState.buttons["left-prev"]
					);
				}
				if (leftNext && savedPanelState.buttons["left-next"] !== undefined) {
					leftNext.classList.toggle(
						"hide",
						!savedPanelState.buttons["left-next"]
					);
				}
				if (centerPrev && savedPanelState.buttons["center-prev"] !== undefined) {
					centerPrev.classList.toggle(
						"hide",
						!savedPanelState.buttons["center-prev"]
					);
				}
				if (centerNext && savedPanelState.buttons["center-next"] !== undefined) {
					centerNext.classList.toggle(
						"hide",
						!savedPanelState.buttons["center-next"]
					);
				}

				// Restore playlist buttons container visibility. After PiP
				// exit Lampa sometimes leaves .player-panel__playlist-buttons
				// with class "hide" (related to the old PlayerPlaylist.set
				// TypeError path). Put it back to the pre-PiP state.
				var playlistBox = panel.querySelector(
					".player-panel__playlist-buttons"
				);
				if (
					playlistBox &&
					savedPanelState.playlistButtonsVisible !== undefined
				) {
					playlistBox.classList.toggle(
						"hide",
						!savedPanelState.playlistButtonsVisible
					);
				}
			});
		}

		// Playlist restore: PlayerPlaylist.set() often throws "e.set is not a
		// function" on current Lampa builds. We still try (caught), then always
		// rebind playlist/next/prev click handlers — that is what actually
		// unsticks the visible-but-dead buttons after PiP.
		try {
			var pl = savedPlaylist;
			if (
				(!pl || !pl.length) &&
				Lampa.PlayerPlaylist &&
				typeof Lampa.PlayerPlaylist.get === "function"
			) {
				pl = Lampa.PlayerPlaylist.get();
			}
			if (
				pl &&
				pl.length &&
				Lampa.PlayerPlaylist &&
				typeof Lampa.PlayerPlaylist.set === "function"
			) {
				try {
					Lampa.PlayerPlaylist.set(pl);
				} catch (err) {
					console.warn("[pip] PlayerPlaylist.set threw (ignored):", err);
				}
				try {
					if (
						Lampa.PlayerPanel &&
						typeof Lampa.PlayerPanel.showNextEpisodeName === "function"
					) {
						Lampa.PlayerPanel.showNextEpisodeName({
							playlist: pl,
							position:
								(Lampa.PlayerPlaylist.position &&
									Lampa.PlayerPlaylist.position()) ||
								0
						});
					}
				} catch (e2) {}
			}
		} catch (e) {
			console.warn("[pip] playlist restore failed", e);
		}

		if (capturedEvents.tracks) {
			safeCall("tracks", function () {
				Lampa.PlayerPanel.setTracks(capturedEvents.tracks);
			});
		}
		if (capturedEvents.subs) {
			safeCall("subs", function () {
				Lampa.PlayerPanel.setSubs(capturedEvents.subs);
			});
		}
		if (capturedEvents.levels) {
			safeCall("levels", function () {
				Lampa.PlayerPanel.setLevels(
					capturedEvents.levels.levels,
					capturedEvents.levels.current
				);
			});
		}
		if (capturedEvents.quality) {
			safeCall("quality", function () {
				Lampa.PlayerPanel.quality(
					capturedEvents.quality.qs,
					capturedEvents.quality.url
				);
			});
		}
		if (capturedEvents.flows && Lampa.PlayerPanel.setFlows) {
			safeCall("flows", function () {
				Lampa.PlayerPanel.setFlows(capturedEvents.flows);
			});
		}
		if (capturedEvents.translate) {
			safeCall("translate", function () {
				Lampa.PlayerPanel.setTranslate(capturedEvents.translate);
			});
		}

		if (savedSegments) {
			safeCall("segments send", function () {
				if (Lampa.Player && Lampa.Player.listener) {
					Lampa.Player.listener.send("segments", savedSegments);
				}
			});

			setTimeout(function () {
				safeCall("segments render", function () {
					var segmentsContainer = document.querySelector(
						".player-panel__timeline-segments"
					);

					if (
						segmentsContainer &&
						Lampa.PlayerVideo &&
						Lampa.PlayerVideo.video
					) {
						var video = Lampa.PlayerVideo.video();
						var duration = video ? video.duration : 0;

						segmentsContainer.innerHTML = "";

						if (duration && savedSegments) {
							for (var name in savedSegments) {
								if (!Array.isArray(savedSegments[name])) continue;
								for (var a = 0; a < savedSegments[name].length; a++) {
									var seg = savedSegments[name][a];

									var segElem = document.createElement("div");
									segElem.className =
										"player-panel__timeline-segment player-panel__timeline-segment--" +
										name;
									var rStart = Math.min(duration, seg.start);
									var rEnd = Math.min(duration, seg.end);
									var start = (rStart / duration) * 100;
									var length = ((rEnd - rStart) / duration) * 100;

									segElem.style.left = start + "%";
									segElem.style.width = length + "%";
									segmentsContainer.appendChild(segElem);
								}
							}
						}
					}
				});
			}, 200);
		}

		// Re-bind playlist / next / prev (handlers often die after PiP)
		setTimeout(function () {
			rebindPlaylistButtons();
		}, 120);
		setTimeout(function () {
			rebindPlaylistButtons();
		}, 400);
	}

	var postPipTimelineInterval = null;
	var postPipTimelineHash = null;

	function saveTimelineDirectly(hash, time, duration, percent) {
		var timeline = Lampa.Storage.get("timeline", "[]");
		var found = false;

		for (var i = 0; i < timeline.length; i++) {
			if (timeline[i].hash === hash) {
				timeline[i].time = time;
				timeline[i].duration = duration;
				timeline[i].percent = percent;
				found = true;
				break;
			}
		}

		if (!found) {
			timeline.push({
				hash: hash,
				time: time,
				duration: duration,
				percent: percent,
				profile: 0
			});
		}

		Lampa.Storage.set("timeline", timeline);
	}

	function startPostPipTimelineUpdate(hash) {
		stopPostPipTimelineUpdate();
		postPipTimelineHash = hash;
		postPipTimelineInterval = setInterval(function () {
			var video =
				Lampa.PlayerVideo && Lampa.PlayerVideo.video
					? Lampa.PlayerVideo.video()
					: null;
			if (video && !video.paused && video.duration && postPipTimelineHash) {
				var currentTime = video.currentTime;
				var duration = video.duration;
				var percent = Math.round((currentTime / duration) * 100);

				if (
					savedPlayData &&
					savedPlayData.timeline &&
					savedPlayData.timeline.handler
				) {
					savedPlayData.timeline.time = currentTime;
					savedPlayData.timeline.duration = duration;
					savedPlayData.timeline.percent = percent;
					savedPlayData.timeline.handler(percent, currentTime, duration);
				} else {
					saveTimelineDirectly(
						postPipTimelineHash,
						currentTime,
						duration,
						percent
					);
				}
			} else if (
				!video ||
				!document.body.classList.contains("player--viewing")
			) {
				if (postPipTimelineHash) {
					var lastVideo =
						Lampa.PlayerVideo && Lampa.PlayerVideo.video
							? Lampa.PlayerVideo.video()
							: null;
					if (lastVideo && lastVideo.duration) {
						var currentTime = lastVideo.currentTime;
						var duration = lastVideo.duration;
						var percent = Math.round((currentTime / duration) * 100);

						if (
							savedPlayData &&
							savedPlayData.timeline &&
							savedPlayData.timeline.handler
						) {
							savedPlayData.timeline.time = currentTime;
							savedPlayData.timeline.duration = duration;
							savedPlayData.timeline.percent = percent;
							savedPlayData.timeline.handler(percent, currentTime, duration);
						} else {
							saveTimelineDirectly(
								postPipTimelineHash,
								currentTime,
								duration,
								percent
							);
						}
					}
				}

				clearInterval(postPipTimelineInterval);
				postPipTimelineInterval = null;
				postPipTimelineHash = null;
			}
		}, 3000);
	}

	function stopPostPipTimelineUpdate() {
		if (postPipTimelineInterval) {
			var video =
				Lampa.PlayerVideo && Lampa.PlayerVideo.video
					? Lampa.PlayerVideo.video()
					: null;
			if (video && video.duration && postPipTimelineHash) {
				var currentTime = video.currentTime;
				var duration = video.duration;
				var percent = Math.round((currentTime / duration) * 100);

				if (
					savedPlayData &&
					savedPlayData.timeline &&
					savedPlayData.timeline.handler
				) {
					savedPlayData.timeline.time = currentTime;
					savedPlayData.timeline.duration = duration;
					savedPlayData.timeline.percent = percent;
					savedPlayData.timeline.handler(percent, currentTime, duration);
				} else {
					Lampa.Timeline.update({
						hash: postPipTimelineHash,
						time: currentTime,
						duration: duration,
						percent: percent
					});
				}
			}
			clearInterval(postPipTimelineInterval);
			postPipTimelineInterval = null;
			postPipTimelineHash = null;
		}
		savedPlayData = null;
	}

	function startPipTimelineUpdate() {
		stopPipTimelineUpdate();
		pipTimelineInterval = setInterval(function () {
			if (
				pipActive &&
				originalVideo &&
				!originalVideo.paused &&
				originalVideo.duration &&
				savedTimelineHash
			) {
				var currentTime = originalVideo.currentTime;
				var duration = originalVideo.duration;
				var percent = Math.round((currentTime / duration) * 100);

				if (
					savedPlayData &&
					savedPlayData.timeline &&
					savedPlayData.timeline.handler
				) {
					savedPlayData.timeline.time = currentTime;
					savedPlayData.timeline.duration = duration;
					savedPlayData.timeline.percent = percent;
					savedPlayData.timeline.handler(percent, currentTime, duration);
				} else {
					Lampa.Timeline.update({
						hash: savedTimelineHash,
						time: currentTime,
						duration: duration,
						percent: percent
					});
				}
			}
		}, 3000);
	}

	function stopPipTimelineUpdate() {
		if (pipTimelineInterval) {
			clearInterval(pipTimelineInterval);
			pipTimelineInterval = null;
		}
	}

	function setupEventCapture() {
		if (Lampa.PlayerVideo && Lampa.PlayerVideo.listener) {
			Lampa.PlayerVideo.listener.follow("tracks", function (e) {
				capturedEvents.tracks = e.tracks;
			});
			Lampa.PlayerVideo.listener.follow("subs", function (e) {
				capturedEvents.subs = e.subs;
			});
			Lampa.PlayerVideo.listener.follow("levels", function (e) {
				capturedEvents.levels = { levels: e.levels, current: e.current };
			});
		}
	}

	function interceptPanelMethods() {
		if (Lampa.PlayerPanel) {
			var origSetTracks = Lampa.PlayerPanel.setTracks;
			if (origSetTracks && !origSetTracks._intercepted) {
				Lampa.PlayerPanel.setTracks = function (tr) {
					capturedEvents.tracks = tr;
					return origSetTracks.apply(this, arguments);
				};
				Lampa.PlayerPanel.setTracks._intercepted = true;
			}

			var origSetSubs = Lampa.PlayerPanel.setSubs;
			if (origSetSubs && !origSetSubs._intercepted) {
				Lampa.PlayerPanel.setSubs = function (su) {
					capturedEvents.subs = su;
					return origSetSubs.apply(this, arguments);
				};
				Lampa.PlayerPanel.setSubs._intercepted = true;
			}

			var origSetLevels = Lampa.PlayerPanel.setLevels;
			if (origSetLevels && !origSetLevels._intercepted) {
				Lampa.PlayerPanel.setLevels = function (levels, current) {
					capturedEvents.levels = { levels: levels, current: current };
					return origSetLevels.apply(this, arguments);
				};
				Lampa.PlayerPanel.setLevels._intercepted = true;
			}

			var origQuality = Lampa.PlayerPanel.quality;
			if (origQuality && !origQuality._intercepted) {
				Lampa.PlayerPanel.quality = function (qs, url) {
					if (qs) capturedEvents.quality = { qs: qs, url: url };
					return origQuality.apply(this, arguments);
				};
				Lampa.PlayerPanel.quality._intercepted = true;
			}

			var origSetFlows = Lampa.PlayerPanel.setFlows;
			if (origSetFlows && !origSetFlows._intercepted) {
				Lampa.PlayerPanel.setFlows = function (data) {
					capturedEvents.flows = data;
					return origSetFlows.apply(this, arguments);
				};
				Lampa.PlayerPanel.setFlows._intercepted = true;
			}

			var origSetTranslate = Lampa.PlayerPanel.setTranslate;
			if (origSetTranslate && !origSetTranslate._intercepted) {
				Lampa.PlayerPanel.setTranslate = function (data) {
					capturedEvents.translate = data;
					return origSetTranslate.apply(this, arguments);
				};
				Lampa.PlayerPanel.setTranslate._intercepted = true;
			}
		}
	}

	// ===== iPhone-style floating window (drag, snap to corners, resize) =====
	var PIP_MARGIN = 12;
	var PIP_MIN_W = 160;
	var PIP_MAX_W_RATIO = 0.92;
	var pipPos = null; // {x, y} left/top in px, null = default corner
	var pipWidthSaved = null;
	var pipDrag = null;
	var pipControlsTimer = null;

	function pipSafeInsets() {
		var top = 8, bottom = 8;
		// keep clear of Lampa bottom navigation on mobile
		var nav = document.querySelector(".navigation-bar");
		if (nav && nav.offsetHeight && nav.getBoundingClientRect().top > window.innerHeight / 2) {
			bottom = window.innerHeight - nav.getBoundingClientRect().top + 8;
		}
		var head = document.querySelector(".head");
		if (head && head.getBoundingClientRect().bottom < window.innerHeight / 3) {
			top = Math.max(top, head.getBoundingClientRect().bottom + 8);
		}
		return { top: top, bottom: bottom };
	}

	function pipClampPos(x, y) {
		var w = pipContainer.offsetWidth, h = pipContainer.offsetHeight;
		var ins = pipSafeInsets();
		var minX = PIP_MARGIN - w * 0.0, maxX = window.innerWidth - w - PIP_MARGIN;
		var minY = ins.top, maxY = window.innerHeight - h - ins.bottom;
		return {
			x: Math.min(Math.max(x, Math.min(minX, maxX)), Math.max(minX, maxX)),
			y: Math.min(Math.max(y, Math.min(minY, maxY)), Math.max(minY, maxY))
		};
	}

	function pipApplyPos(x, y, animate) {
		if (!pipContainer) return;
		pipContainer.style.transition = animate
			? "left .28s cubic-bezier(.2,.9,.3,1), top .28s cubic-bezier(.2,.9,.3,1), width .2s, height .2s"
			: "none";
		pipContainer.style.right = "auto";
		pipContainer.style.bottom = "auto";
		pipContainer.style.left = x + "px";
		pipContainer.style.top = y + "px";
	}

	function pipCornerPos(corner) {
		var w = pipContainer.offsetWidth, h = pipContainer.offsetHeight;
		var ins = pipSafeInsets();
		var left = PIP_MARGIN, right = window.innerWidth - w - PIP_MARGIN;
		var centre = Math.round((window.innerWidth - w) / 2);
		var top = ins.top, bottom = window.innerHeight - h - ins.bottom;
		// corner = [t|b] + [l|c|r]
		var col = corner.charAt(1);
		return {
			x: col === "l" ? left : col === "c" ? centre : right,
			y: corner.charAt(0) === "t" ? top : bottom
		};
	}

	function pipNearestCorner(cx, cy) {
		var third = window.innerWidth / 3;
		var col = cx < third ? "l" : cx > third * 2 ? "r" : "c";
		return (cy < window.innerHeight / 2 ? "t" : "b") + col;
	}

	var pipCorner = "tc";

	function pipSnapTo(corner, animate) {
		pipCorner = corner;
		var p = pipCornerPos(corner);
		pipPos = p;
		pipApplyPos(p.x, p.y, animate !== false);
	}

	function pipShowControls() {
		if (!pipContainer) return;
		pipContainer.classList.add("controls");
		clearTimeout(pipControlsTimer);
		pipControlsTimer = setTimeout(function () {
			if (pipContainer) pipContainer.classList.remove("controls");
		}, 3000);
	}

	function pipSetWidth(w, animate) {
		if (!pipContainer) return;
		var maxW = Math.min(window.innerWidth * PIP_MAX_W_RATIO, 720);
		w = Math.max(PIP_MIN_W, Math.min(maxW, w));
		pipWidthSaved = w;
		var vw = (originalVideo && originalVideo.videoWidth) || 16;
		var vh = (originalVideo && originalVideo.videoHeight) || 9;
		pipContainer.style.transition = animate ? "width .2s, height .2s" : "none";
		pipContainer.style.width = w + "px";
		pipContainer.style.height = Math.round(w / (vw / vh)) + "px";
	}

	function pipTogglePlay() {
		if (!originalVideo) return;
		if (originalVideo.paused) originalVideo.play(); else originalVideo.pause();
		pipSyncPlayIcon();
	}

	function pipSyncPlayIcon() {
		if (!pipContainer || !originalVideo) return;
		var b = pipContainer.querySelector(".pipw-play");
		if (b) b.classList.toggle("paused", originalVideo.paused);
	}

	function pipBindGestures() {
		var el = pipContainer;
		var pointers = {};
		var pinchStart = null;
		var moved = false;
		var downAt = 0;
		var lastTap = 0;

		function onDown(e) {
			var t = e.target;
			while (t && t !== el) {
				if (t.classList && (t.classList.contains("pipw-btn") || t.classList.contains("pipw-grip"))) return;
				t = t.parentNode;
			}
			pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
			try { el.setPointerCapture(e.pointerId); } catch (err) {}
			var ids = Object.keys(pointers);
			if (ids.length === 1) {
				var r = el.getBoundingClientRect();
				pipDrag = { sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, lx: e.clientX, ly: e.clientY, lt: Date.now(), vx: 0, vy: 0 };
				moved = false;
				downAt = Date.now();
			} else if (ids.length === 2) {
				var a = pointers[ids[0]], b = pointers[ids[1]];
				pinchStart = { d: Math.hypot(a.x - b.x, a.y - b.y), w: el.offsetWidth };
				pipDrag = null;
			}
			e.preventDefault();
		}

		function onMove(e) {
			if (!pointers[e.pointerId]) return;
			pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
			var ids = Object.keys(pointers);
			if (ids.length === 2 && pinchStart) {
				var a = pointers[ids[0]], b = pointers[ids[1]];
				var d = Math.hypot(a.x - b.x, a.y - b.y);
				pipSetWidth(pinchStart.w * (d / pinchStart.d), false);
				var p = pipClampPos(el.getBoundingClientRect().left, el.getBoundingClientRect().top);
				pipApplyPos(p.x, p.y, false);
				moved = true;
				return;
			}
			if (!pipDrag) return;
			var dx = e.clientX - pipDrag.sx, dy = e.clientY - pipDrag.sy;
			if (!moved && Math.hypot(dx, dy) < 5) return;
			moved = true;
			el.classList.add("dragging");
			var now = Date.now(), dt = Math.max(1, now - pipDrag.lt);
			pipDrag.vx = (e.clientX - pipDrag.lx) / dt;
			pipDrag.vy = (e.clientY - pipDrag.ly) / dt;
			pipDrag.lx = e.clientX; pipDrag.ly = e.clientY; pipDrag.lt = now;
			// allow slight overscroll outside edges while dragging, like iOS
			var nx = pipDrag.ox + dx, ny = pipDrag.oy + dy;
			pipApplyPos(nx, ny, false);
			e.preventDefault();
		}

		function onUp(e) {
			if (!pointers[e.pointerId]) return;
			delete pointers[e.pointerId];
			try { el.releasePointerCapture(e.pointerId); } catch (err) {}
			if (pinchStart && Object.keys(pointers).length < 2) {
				pinchStart = null;
				pipSnapTo(pipNearestCorner(el.getBoundingClientRect().left + el.offsetWidth / 2, el.getBoundingClientRect().top + el.offsetHeight / 2));
				return;
			}
			if (!pipDrag) return;
			el.classList.remove("dragging");
			if (!moved) {
				// tap: toggle controls; double tap: back to full screen
				var now = Date.now();
				if (now - pipActivatedTime > 400) {
					if (now - lastTap < 350) { lastTap = 0; pipDrag = null; exitPiP(); return; }
					lastTap = now;
					setTimeout(function () {
						if (lastTap && Date.now() - lastTap >= 340 && pipActive) {
							if (el.classList.contains("controls")) el.classList.remove("controls"); else pipShowControls();
						}
					}, 360);
				}
				pipDrag = null;
				return;
			}
			// inertia: project the final position and snap to nearest corner
			var r = el.getBoundingClientRect();
			var px = r.left + r.width / 2 + pipDrag.vx * 180;
			var py = r.top + r.height / 2 + pipDrag.vy * 180;
			pipDrag = null;
			pipSnapTo(pipNearestCorner(px, py));
		}

		el.addEventListener("pointerdown", onDown);
		el.addEventListener("pointermove", onMove);
		el.addEventListener("pointerup", onUp);
		el.addEventListener("pointercancel", onUp);

		// mouse wheel resize on desktop
		el.addEventListener("wheel", function (e) {
			e.preventDefault();
			pipSetWidth(el.offsetWidth * (e.deltaY < 0 ? 1.08 : 0.92), false);
			pipSnapTo(pipCorner, false);
		}, { passive: false });
	}

	function createPipContainer() {
		if (pipContainer) return;

		pipContainer = document.createElement("div");
		pipContainer.id = "lampa-pip-container";
		pipContainer.innerHTML =
			'<div class="lampa-pip-video-wrap"></div><div class="lampa-pip-subtitles-mirror"></div>' +
			'<div class="pipw-bar">' +
			'<div class="pipw-btn pipw-close" title="Закрити"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg></div>' +
			'<div class="pipw-btn pipw-full" title="Повернути на повний екран"><svg viewBox="0 0 24 24"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg></div>' +
			'<div class="pipw-btn pipw-sys" title="Показати поверх екрана телефона"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" stroke-width="2" fill="none"/><rect x="12" y="11" width="7" height="5" rx="1.2" fill="currentColor"/></svg></div>' +
			'</div>' +
			'<div class="pipw-center"><div class="pipw-btn pipw-play"><svg class="i-pause" viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" fill="none"/></svg><svg class="i-play" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg></div></div>' +
			'<div class="pipw-grip" title="Розмір"></div>';
		document.body.appendChild(pipContainer);

		pipBindGestures();

		function act(sel, fn) {
			var b = pipContainer.querySelector(sel);
			b.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
			b.addEventListener("pointerup", function (e) { e.stopPropagation(); });
			b.addEventListener("click", function (e) {
				e.stopPropagation(); e.preventDefault();
				if (!pipContainer.classList.contains("controls")) return;
				fn();
			});
		}
		act(".pipw-full", function () { exitPiP(); });
		act(".pipw-close", function () { pipClosePlayback(); });
		act(".pipw-sys", function () { sysPipEnter(); });
		act(".pipw-play", function () { pipTogglePlay(); pipShowControls(); });

		// resize grip (bottom-right corner handle)
		var grip = pipContainer.querySelector(".pipw-grip");
		var gs = null;
		grip.addEventListener("pointerdown", function (e) {
			e.stopPropagation(); e.preventDefault();
			gs = { x: e.clientX, w: pipContainer.offsetWidth, c: pipCorner };
			try { grip.setPointerCapture(e.pointerId); } catch (err) {}
		});
		grip.addEventListener("pointermove", function (e) {
			if (!gs) return;
			// grip sits on the bottom-right of the window: dragging it right grows, left shrinks
			pipSetWidth(gs.w + (e.clientX - gs.x), false);
			pipSnapTo(pipCorner, false);
			e.preventDefault();
		});
		function ge(e) { gs = null; try { grip.releasePointerCapture(e.pointerId); } catch (err) {} }
		grip.addEventListener("pointerup", ge);
		grip.addEventListener("pointercancel", ge);

		window.addEventListener("resize", function () {
			if (pipActive) { pipSetWidth(pipContainer.offsetWidth, false); pipSnapTo(pipCorner, false); }
		});
	}


	// ===== System Picture-in-Picture (the video floats over the phone's home screen / other apps) =====
	// iOS: webkitSetPresentationMode('picture-in-picture'); others: requestPictureInPicture().
	// iOS allows it only from a user gesture or when the page goes to the background with a playing video.
	var sysPipOn = false;

	function sysPipSupported(v) {
		if (!v) return false;
		try {
			if (typeof v.webkitSupportsPresentationMode === "function" && v.webkitSupportsPresentationMode("picture-in-picture")) return true;
			if (document.pictureInPictureEnabled && !v.disablePictureInPicture && typeof v.requestPictureInPicture === "function") return true;
		} catch (e) {}
		return false;
	}

	function sysPipEnter() {
		var v = originalVideo;
		if (!sysPipSupported(v) || sysPipOn) return;
		try {
			v.removeAttribute("disablePictureInPicture");
			v.disablePictureInPicture = false;
			if (typeof v.webkitSetPresentationMode === "function" && v.webkitSupportsPresentationMode && v.webkitSupportsPresentationMode("picture-in-picture")) {
				if (v.webkitPresentationMode !== "picture-in-picture") v.webkitSetPresentationMode("picture-in-picture");
			} else if (v.requestPictureInPicture && document.pictureInPictureElement !== v) {
				v.requestPictureInPicture().catch(function () {});
			}
		} catch (e) { console.warn("[pip] system PiP failed", e); }
	}

	function sysPipLeave() {
		var v = originalVideo;
		try {
			if (v && typeof v.webkitSetPresentationMode === "function" && v.webkitPresentationMode === "picture-in-picture") v.webkitSetPresentationMode("inline");
			else if (document.pictureInPictureElement && document.exitPictureInPicture) document.exitPictureInPicture().catch(function () {});
		} catch (e) {}
	}

	function sysPipBind(v) {
		if (!v || v.__mvSysPip) return;
		v.__mvSysPip = true;
		// iOS
		v.addEventListener("webkitpresentationmodechanged", function () {
			sysPipOn = v.webkitPresentationMode === "picture-in-picture";
			document.body.classList.toggle("lampa-syspip", sysPipOn);
		});
		// others
		v.addEventListener("enterpictureinpicture", function () { sysPipOn = true; document.body.classList.add("lampa-syspip"); });
		v.addEventListener("leavepictureinpicture", function () { sysPipOn = false; document.body.classList.remove("lampa-syspip"); });
		// the browser may start it itself when the page goes to the background
		try { v.autoPictureInPicture = true; v.setAttribute("autopictureinpicture", ""); } catch (e) {}
	}

	// leaving the app (home gesture, app switch, lock): keep a playing video floating over the home screen
	document.addEventListener("visibilitychange", function () {
		if (!originalVideo) return;
		if (document.hidden) {
			if (!originalVideo.paused && !originalVideo.ended) sysPipEnter();
		}
	});
	window.addEventListener("pagehide", function () {
		if (originalVideo && !originalVideo.paused && !originalVideo.ended) sysPipEnter();
	});

	// close PiP and stop playback entirely
	function pipClosePlayback() {
		try { if (originalVideo) originalVideo.pause(); } catch (e) {}
		exitPiP();
		setTimeout(function () {
			try { Lampa.Player.close(); } catch (e) {}
		}, 120);
	}

	function createHeaderButton() {
		var existing = document.querySelector(".head__action.pip--icon");
		if (existing) return;

		var actions = document.querySelector(".head__actions");
		if (!actions) return;

		var btn = document.createElement("div");
		btn.className = "head__action selector pip--icon";
		btn.style.display = "none";
		btn.innerHTML =
			'<svg viewBox="0 0 24.5 23.2" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M19.1,0h-3.7h-1.5H5.3C2.4,0,0,2.4,0,5.4v12.5c0,3,2.4,5.3,5.4,5.3h13.8c3,0,5.3-2.4,5.3-5.3V9.9V8.5V5.4C24.5,2.4,22.1,0,19.1,0z M19.1,20.5h-13H5.3c-1.5,0-2.6-1.2-2.6-2.7V5.4c0-1.5,1.2-2.6,2.6-2.6h5.1c-0.1,0.2-0.1,0.5-0.1,0.7v6.5c0,1.9,1.5,3.4,3.4,3.4H21c0.3,0,0.5,0,0.7-0.1v4.5C21.8,19.3,20.6,20.5,19.1,20.5z M21.8,9.9c0,0.4-0.3,0.7-0.7,0.7h-7.2c-0.4,0-0.7-0.3-0.7-0.7V3.4c0-0.4,0.3-0.7,0.7-0.7h1.5h3.7c1.5,0,2.7,1.2,2.7,2.6v3.2V9.9z" fill="currentColor"/></svg>';

		actions.insertBefore(btn, actions.firstChild);

		btn.addEventListener("click", function (e) {
			e.stopPropagation();
			exitPiP();
		});

		$(btn).on("hover:enter", function () {
			exitPiP();
		});
	}

	function showHeaderButton() {
		var btn = document.querySelector(".head__action.pip--icon");
		if (btn) btn.style.display = "";
	}

	function hideHeaderButton() {
		var btn = document.querySelector(".head__action.pip--icon");
		if (btn) btn.style.display = "none";
	}

	function togglePiP() {
		if (pipActive) {
			exitPiP();
		} else {
			enterPiP();
		}
	}

	function updatePipSize() {
		if (!pipContainer || !originalVideo) return;
		var w = pipWidthSaved || Math.round(Math.min(window.innerWidth * 0.58, 300));
		pipSetWidth(w, false);
		pipSnapTo(pipCorner, false);
	}

	// ===== PiP subtitle engine (Lampa removes .player-video__subtitles in PiP) =====
	var subtitlesMirror = null;
	var savedSubsSnapshot = null; // { list, selectedIndex }
	var pipCues = [];
	var pipCueTimer = null;
	var pipLastCueText = "";

	function getLiveSubsList() {
		try {
			var v =
				Lampa.PlayerVideo && Lampa.PlayerVideo.video
					? Lampa.PlayerVideo.video()
					: null;
			if (v && v.customSubs && v.customSubs.length) return v.customSubs;
		} catch (e) {}
		if (capturedEvents.subs && capturedEvents.subs.length) return capturedEvents.subs;
		try {
			var pd = Lampa.Player && Lampa.Player.playdata ? Lampa.Player.playdata() : null;
			if (pd && pd.subtitles && pd.subtitles.length) return pd.subtitles;
		} catch (e2) {}
		if (savedPlayData && savedPlayData.subtitles && savedPlayData.subtitles.length) {
			return savedPlayData.subtitles;
		}
		return null;
	}

	function snapshotSubs() {
		savedSubsSnapshot = null;
		try {
			var list = getLiveSubsList();
			if (!list || !list.length) return;

			var cleaned = [];
			var selectedIndex = -1;
			for (var i = 0; i < list.length; i++) {
				var s = list[i];
				if (!s || !s.url) continue;
				if (s.index === -1 && !s.url) continue;
				var wasSelected = !!(s.selected || s.mode === "showing");
				if (wasSelected) selectedIndex = cleaned.length;
				cleaned.push({
					index: typeof s.index === "number" ? s.index : cleaned.length,
					label: s.label || s.language || s.lang || "sub",
					url: s.url,
					lang: s.lang,
					language: s.language,
					selected: wasSelected,
					extra: s.extra
				});
			}
			if (!cleaned.length) return;
			savedSubsSnapshot = { list: cleaned, selectedIndex: selectedIndex };
		} catch (e) {
			console.warn("[pip] snapshotSubs failed", e);
		}
	}

	function clearSubsSnapshot() {
		savedSubsSnapshot = null;
	}

	function reinstateCustomSubs() {
		if (!savedSubsSnapshot || !savedSubsSnapshot.list || !savedSubsSnapshot.list.length) {
			return;
		}
		var list = savedSubsSnapshot.list.filter(function (s) {
			return s && s.url;
		});
		if (!list.length) return;

		var idx = savedSubsSnapshot.selectedIndex;
		if (idx < 0 || idx >= list.length) idx = 0;

		try {
			if (Lampa.Player && typeof Lampa.Player.subtitles === "function") {
				Lampa.Player.subtitles(list, idx);
				console.log("[pip] reinstate via Player.subtitles", list.length, "idx", idx);
			} else if (
				Lampa.PlayerVideo &&
				typeof Lampa.PlayerVideo.customSubs === "function"
			) {
				Lampa.PlayerVideo.customSubs(list);
				console.log("[pip] reinstate via PlayerVideo.customSubs", list.length);
			}

			setTimeout(function () {
				try {
					var live = getLiveSubsList();
					if (!live || !live.length) return;
					var targetUrl = list[idx] && list[idx].url;
					var target = null;
					if (targetUrl) {
						for (var i = 0; i < live.length; i++) {
							if (live[i] && live[i].url === targetUrl) {
								target = live[i];
								break;
							}
						}
					}
					if (!target && live[idx]) target = live[idx];
					if (target && target.url) {
						try {
							target.mode = "showing";
							console.log("[pip] reinstate: mode=showing", target.url);
						} catch (eMode) {
							console.warn("[pip] reinstate mode failed", eMode);
						}
					}
					if (Lampa.PlayerPanel && typeof Lampa.PlayerPanel.setSubs === "function") {
						try {
							Lampa.PlayerPanel.setSubs(live);
						} catch (ePanel) {}
					}
				} catch (e2) {
					console.warn("[pip] reinstate follow-up failed", e2);
				}
			}, 150);
		} catch (e) {
			console.warn("[pip] reinstateCustomSubs failed", e);
		}
	}

	function parseTimestamp(ts) {
		ts = (ts || "").trim().replace(",", ".");
		var parts = ts.split(":");
		var h = 0,
			m = 0,
			s = 0;
		if (parts.length === 3) {
			h = parseFloat(parts[0]) || 0;
			m = parseFloat(parts[1]) || 0;
			s = parseFloat(parts[2]) || 0;
		} else if (parts.length === 2) {
			m = parseFloat(parts[0]) || 0;
			s = parseFloat(parts[1]) || 0;
		} else {
			s = parseFloat(parts[0]) || 0;
		}
		return h * 3600 + m * 60 + s;
	}

	function parseSubtitlesData(text) {
		var cues = [];
		if (!text) return cues;
		text = text.replace(/\r+/g, "").replace(/^WEBVTT[^\n]*\n+/i, "");
		var blocks = text.split(/\n{2,}/);
		for (var i = 0; i < blocks.length; i++) {
			var block = blocks[i].trim();
			if (!block) continue;
			var lines = block.split("\n");
			var idx = 0;
			if (lines[0] && /^\d+$/.test(lines[0].trim())) idx = 1;
			if (!lines[idx]) continue;
			var timeLine = lines[idx];
			if (
				!timeLine.match(
					/(\d{1,2}:)?\d{1,2}:\d{1,2}[.,]\d{1,3}\s*-->\s*(\d{1,2}:)?\d{1,2}:\d{1,2}[.,]\d{1,3}/
				)
			) {
				continue;
			}
			var times = timeLine.split(/\s*-->\s*/);
			if (times.length < 2) continue;
			var start = parseTimestamp(times[0].split(" ")[0]);
			var end = parseTimestamp(times[1].split(" ")[0]);
			var body = lines
				.slice(idx + 1)
				.join("\n")
				.replace(/<[^>]+>/g, "")
				.trim();
			if (!body) continue;
			cues.push({ start: start, end: end, text: body });
		}
		return cues;
	}

	function loadPipSubtitlesFromUrl(url) {
		pipCues = [];
		pipLastCueText = "";
		if (!url || !subtitlesMirror) return;
		fetch(url)
			.then(function (r) {
				if (!r.ok) throw new Error("sub fetch " + r.status);
				return r.text();
			})
			.then(function (text) {
				if (!pipActive) return;
				pipCues = parseSubtitlesData(text);
				console.log("[pip] loaded cues:", pipCues.length, "from", url);
			})
			.catch(function (err) {
				console.warn("[pip] subtitle fetch failed", url, err);
			});
	}

	function tickPipCues() {
		if (!pipActive || !subtitlesMirror || !originalVideo) return;
		if (!pipCues.length) return;
		var t = originalVideo.currentTime || 0;
		var text = "";
		for (var i = 0; i < pipCues.length; i++) {
			var c = pipCues[i];
			if (t >= c.start && t <= c.end) {
				text = c.text;
				break;
			}
		}
		if (text !== pipLastCueText) {
			pipLastCueText = text;
			if (text) {
				subtitlesMirror.innerHTML =
					'<div class="player-video__subtitles-text" style="display:inline-block">' +
					text.replace(/\n/g, "<br>") +
					"</div>";
			} else {
				subtitlesMirror.innerHTML = "";
			}
		}
	}

	function startPipCueTimer() {
		stopPipCueTimer();
		pipCueTimer = setInterval(tickPipCues, 200);
		if (originalVideo) {
			originalVideo.addEventListener("timeupdate", tickPipCues);
			originalVideo.addEventListener("seeked", tickPipCues);
		}
	}

	function stopPipCueTimer() {
		if (pipCueTimer) {
			clearInterval(pipCueTimer);
			pipCueTimer = null;
		}
		if (originalVideo) {
			originalVideo.removeEventListener("timeupdate", tickPipCues);
			originalVideo.removeEventListener("seeked", tickPipCues);
		}
		pipCues = [];
		pipLastCueText = "";
	}

	function getActiveSubUrl() {
		var list = getLiveSubsList();
		if (!list) return null;
		for (var i = 0; i < list.length; i++) {
			var s = list[i];
			if (!s || !s.url) continue;
			if (s.selected || s.mode === "showing") return s.url;
		}
		for (var j = 0; j < list.length; j++) {
			if (list[j] && list[j].url) return list[j].url;
		}
		return null;
	}

	function startSubtitlesMirror() {
		if (!pipContainer) return;
		subtitlesMirror = pipContainer.querySelector(".lampa-pip-subtitles-mirror");
		if (!subtitlesMirror) return;
		subtitlesMirror.innerHTML = "";

		var url = getActiveSubUrl();
		if (!url && savedSubsSnapshot && savedSubsSnapshot.list) {
			var idx = savedSubsSnapshot.selectedIndex;
			if (idx >= 0 && savedSubsSnapshot.list[idx]) {
				url = savedSubsSnapshot.list[idx].url;
			} else if (savedSubsSnapshot.list[0]) {
				url = savedSubsSnapshot.list[0].url;
			}
		}
		if (url) {
			loadPipSubtitlesFromUrl(url);
		} else {
			console.warn("[pip] no active subtitle url for PiP renderer");
		}
		startPipCueTimer();
	}

	function stopSubtitlesMirror() {
		stopPipCueTimer();
		if (subtitlesMirror) {
			subtitlesMirror.innerHTML = "";
		}
		subtitlesMirror = null;
		originalSubtitles = null;
	}

	function enterPiP() {
		if (isEnteringPiP) {
			return;
		}

		originalVideo = document.querySelector(".player-video__display video");
		if (!originalVideo) {
			originalVideo = document.querySelector(".player video");
		}

		if (!originalVideo) {
			Lampa.Noty.show(
				"PiP доступний тільки з вбудованим програвачем. Змініть плеєр у налаштуваннях."
			);
			return;
		}

		isEnteringPiP = true;
		originalVideoParent = originalVideo.parentElement;
		playerContainer = document.querySelector(".player");

		savedPlayData = Lampa.Player.playdata();

		if (savedPlayData && savedPlayData.timeline) {
			savedTimelineHash = savedPlayData.timeline.hash;
		}

		savePanelState();
		snapshotSubs(); // capture active tracks with urls before DOM move

		// Save playlist so we can restore / rebind next+playlist after exit
		try {
			if (
				Lampa.PlayerPlaylist &&
				typeof Lampa.PlayerPlaylist.get === "function"
			) {
				var pl = Lampa.PlayerPlaylist.get();
				savedPlaylist = Array.isArray(pl)
					? pl.map(function (item) {
							return Object.assign({}, item);
					  })
					: null;
			} else {
				savedPlaylist = null;
			}
		} catch (e) {
			savedPlaylist = null;
		}

		createPipContainer();

		var videoWrap = pipContainer.querySelector(".lampa-pip-video-wrap");
		videoWrap.appendChild(originalVideo);

		originalVideo.style.cssText =
			"width:100%!important;height:100%!important;object-fit:contain!important;position:static!important;transform:none!important;";
		sysPipBind(originalVideo);

		// Субтитри НЕ переносяться по DOM (щоб не ламати клік-логіку плеєра), namaoftelegr
		// а їхній текст дзеркалиться в окремий елемент усередині pip-контейнера.
		startSubtitlesMirror();

		updatePipSize();
		originalVideo.addEventListener("loadedmetadata", updatePipSize);

		pipActive = true;
		pipActivatedTime = Date.now();
		pipContainer.classList.add("active");
		pipSnapTo(pipCorner, false);
		pipShowControls();
		pipSyncPlayIcon();
		originalVideo.addEventListener("play", pipSyncPlayIcon);
		originalVideo.addEventListener("pause", pipSyncPlayIcon);

		document.body.classList.add("lampa-pip-mode");
		document.body.classList.remove("player--viewing");

		Lampa.PlayerPanel.hide();

		createHeaderButton();
		showHeaderButton();

		startPipTimelineUpdate();

		setTimeout(function () {
			Lampa.Controller.toggle("content");
			isEnteringPiP = false;
		}, 50);
	}

	function exitPiP() {
		if (!pipActive) return;

		isExitingPiP = true;

		stopPipTimelineUpdate();

		var timelineHashForRestore = savedTimelineHash;

		if (originalVideo && originalVideo.duration && savedTimelineHash) {
			var currentTime = originalVideo.currentTime;
			var duration = originalVideo.duration;
			var percent = Math.round((currentTime / duration) * 100);

			Lampa.Timeline.update({
				hash: savedTimelineHash,
				time: currentTime,
				duration: duration,
				percent: percent
			});

			if (savedPlayData && savedPlayData.timeline) {
				savedPlayData.timeline.time = currentTime;
				savedPlayData.timeline.duration = duration;
				savedPlayData.timeline.percent = percent;
			}
		}

		if (originalVideo) {
			originalVideo.removeEventListener("loadedmetadata", updatePipSize);
		}

		if (pipContainer) {
			pipContainer.classList.remove("active");
		}

		if (playerContainer && !playerContainer.isConnected) {
			document.body.appendChild(playerContainer);
		}

		if (originalVideo && originalVideoParent) {
			originalVideoParent.appendChild(originalVideo);
			originalVideo.style.cssText = "";
		}

		stopSubtitlesMirror();

		document.body.classList.remove("lampa-pip-mode");
		document.body.classList.add("player--viewing");
		hideHeaderButton();

		pipActive = false;

		// --- ОНОВЛЕНА ЧАСТИНА ДЛЯ МОБІЛЬНИХ ПРИСТРОЇВ ---
		Lampa.Controller.toggle("player");
		Lampa.PlayerPanel.show(); // Прибрано "true", щоб панель не фіксувалася

		restorePanelState();

		// Recreate CustomSubs — moving <video> leaves module-level customsubs = null
		setTimeout(reinstateCustomSubs, 50);
		setTimeout(reinstateCustomSubs, 250);
		setTimeout(reinstateCustomSubs, 700);

		// Force rebind playlist/next/prev (mobile often loses handlers)
		setTimeout(function () {
			try {
				Lampa.Controller.toggle("player");
				if (Lampa.PlayerPanel && Lampa.PlayerPanel.show) {
					Lampa.PlayerPanel.show();
				}
				rebindPlaylistButtons();
			} catch (e) {}
		}, 80);
		setTimeout(rebindPlaylistButtons, 300);
		setTimeout(rebindPlaylistButtons, 800);

		// Re-place / re-show the PiP button for the current layout
		// (portrait mobile vs landscape/desktop). Also clears any stale
		// inline display styles left on the native button.
		setTimeout(ensurePipButton, 50);
		setTimeout(ensurePipButton, 250);
		setTimeout(ensurePipButton, 600);

		startPostPipTimelineUpdate(timelineHashForRestore);

		// Автоматично ховаємо інтерфейс через 3 секунди
		setTimeout(function () {
			if (document.body.classList.contains("player--viewing") && Lampa.PlayerPanel && Lampa.PlayerPanel.hide) {
				Lampa.PlayerPanel.hide();
			}
		}, 3000);
		// ----------------------------------------------

		originalVideo = null;
		originalVideoParent = null;
		playerContainer = null;
		isExitingPiP = false;
	}

	function closePiPCompletely() {
		stopPipTimelineUpdate();

		if (originalVideo && originalVideo.duration && savedTimelineHash) {
			var currentTime = originalVideo.currentTime;
			var duration = originalVideo.duration;
			var percent = Math.round((currentTime / duration) * 100);

			Lampa.Timeline.update({
				hash: savedTimelineHash,
				time: currentTime,
				duration: duration,
				percent: percent
			});
		}

		if (originalVideo && originalVideoParent) {
			if (playerContainer && !playerContainer.isConnected) {
				document.body.appendChild(playerContainer);
			}
			originalVideoParent.appendChild(originalVideo);
			originalVideo.style.cssText = "";
		}

		stopSubtitlesMirror();

		pipActive = false;
		isEnteringPiP = false;
		isExitingPiP = false;

		if (pipContainer) {
			pipContainer.classList.remove("active");
		}

		document.body.classList.remove("lampa-pip-mode");
		hideHeaderButton();

		savedPlayData = null;
		savedPanelState = null;
		savedTimelineHash = null;
		savedSegments = null;
		savedPlaylist = null;
		capturedEvents = {};
		originalVideo = null;
		originalVideoParent = null;
		playerContainer = null;
	}

	function addStyles() {
		var css = [
			"#lampa-pip-container {",
			"  display: none;",
			"  position: fixed;",
			"  width: 300px;",
			"  height: 169px;",
			"  left: 0; top: 0;",
			"  z-index: 999999;",
			"  border-radius: 14px;",
			"  overflow: hidden;",
			"  box-shadow: 0 8px 34px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,.12);",
			"  background: #000;",
			"  touch-action: none;",
			"  user-select: none; -webkit-user-select: none;",
			"  -webkit-tap-highlight-color: transparent;",
			"  cursor: grab;",
			"  -webkit-transform: translateZ(0);",
			"  transform: translateZ(0);",
			"}",
			"#lampa-pip-container.active { display: block; }",
			"#lampa-pip-container.dragging { cursor: grabbing; transform: scale(1.03); box-shadow: 0 14px 46px rgba(0,0,0,.75), 0 0 0 1px rgba(255,255,255,.2); }",
			"#lampa-pip-container .pipw-bar, #lampa-pip-container .pipw-center, #lampa-pip-container .pipw-grip { opacity: 0; transition: opacity .2s; pointer-events: none; }",
			"#lampa-pip-container.controls .pipw-bar, #lampa-pip-container.controls .pipw-center, #lampa-pip-container.controls .pipw-grip { opacity: 1; }",
			"#lampa-pip-container.controls .pipw-btn, #lampa-pip-container.controls .pipw-grip { pointer-events: auto; }",
			"#lampa-pip-container.controls::after { content:''; position:absolute; inset:0; background: rgba(0,0,0,.32); pointer-events:none; z-index:6; }",
			"body.lampa-syspip #lampa-pip-container .lampa-pip-video-wrap { visibility:hidden; }",
			"#lampa-pip-container .pipw-bar { position:absolute; top:6px; left:6px; right:6px; display:flex; justify-content:space-between; z-index:8; }",
			"#lampa-pip-container .pipw-center { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; z-index:8; pointer-events:none; }",
			"#lampa-pip-container .pipw-btn { pointer-events:none; width:30px; height:30px; border-radius:50%; background: rgba(40,40,40,.72); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); color:#fff; display:flex; align-items:center; justify-content:center; cursor:pointer; }",
			"#lampa-pip-container .pipw-btn svg { width:16px; height:16px; pointer-events:none; }",
			"#lampa-pip-container .pipw-play { width:46px; height:46px; }",
			"#lampa-pip-container .pipw-play svg { width:22px; height:22px; }",
			"#lampa-pip-container .pipw-play .i-play { display:none; }",
			"#lampa-pip-container .pipw-play.paused .i-play { display:block; }",
			"#lampa-pip-container .pipw-play.paused .i-pause { display:none; }",
			"#lampa-pip-container .pipw-grip { position:absolute; right:0; bottom:0; width:26px; height:26px; z-index:9; cursor:nwse-resize; }",
			"#lampa-pip-container .pipw-grip::before { content:''; position:absolute; right:6px; bottom:6px; width:10px; height:10px; border-right:3px solid rgba(255,255,255,.9); border-bottom:3px solid rgba(255,255,255,.9); border-radius:0 0 4px 0; }",
			".lampa-pip-video-wrap {",
			"  width: 100%;",
			"  height: 100%;",
			"  overflow: hidden;",
			"  border-radius: 10px;",
			"  -webkit-transform: translateZ(0);",
			"  transform: translateZ(0);",
			"  -webkit-mask-image: -webkit-radial-gradient(white, black);",
			"}",
			".lampa-pip-video-wrap video {",
			"  width: 100% !important;",
			"  height: 100% !important;",
			"  object-fit: contain !important;",
			"  transform: none !important;",
			"  border-radius: 10px;",
			"}",
			"body.lampa-pip-mode .player {",
			"  position: fixed !important;",
			"  width: 1px !important;",
			"  height: 1px !important;",
			"  left: -9999px !important;",
			"  top: -9999px !important;",
			"  overflow: hidden !important;",
			"  pointer-events: none !important;",
			"}",
			"body.lampa-pip-mode .activity--active {",
			"  opacity: 1 !important;",
			"}",
			/* Do NOT force .player-panel__pip.hide visible globally —
			 * on mobile the native button lives under a display:none parent
			 * and forcing it only leaves stale inline styles after exit.
			 * ensurePipButton() handles visibility per layout instead. */
			".lampa-pip-subtitles-mirror {",
			"  position: absolute !important;",
			"  left: 0 !important;",
			"  right: 0 !important;",
			"  bottom: 4% !important;",
			"  width: 100% !important;",
			"  z-index: 5 !important;",
			"  pointer-events: none !important;",
			"  font-size: 11px !important;",
			"  line-height: 1.25 !important;",
			"  text-align: center !important;",
			"  color: #fff !important;",
			"  text-shadow: 0 1px 2px rgba(0,0,0,0.9) !important;",
			"}",
			".lampa-pip-subtitles-mirror * {",
			"  font-size: inherit !important;",
			"  line-height: inherit !important;",
			"  position: static !important;",
			"  transform: none !important;",
			"}"
		].join("\n");

		var style = document.createElement("style");
		style.id = "lampa-pip-styles";
		style.textContent = css;
		document.head.appendChild(style);
	}

	function overridePipHandler() {
		if (
			Lampa.PlayerPanel &&
			Lampa.PlayerPanel.listener &&
			Lampa.PlayerPanel.listener._listeners
		) {
			Lampa.PlayerPanel.listener._listeners["pip"] = [safeTogglePiP];
		}
	}

	var lastPipToggleAt = 0;
	function safeTogglePiP() {
		var now = Date.now();
		if (now - lastPipToggleAt < 300) return;
		lastPipToggleAt = now;
		togglePiP();
	}

	function isElementVisible(el) {
		if (!el) return false;
		try {
			var s = window.getComputedStyle(el);
			if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0") {
				return false;
			}
			// offsetParent is null for fixed/absolute sometimes; also check rect
			var r = el.getBoundingClientRect();
			return r.width > 0 || r.height > 0 || s.display === "flex" || s.display === "block";
		} catch (e) {
			return false;
		}
	}

	/**
	 * Prefer computed visibility of the two right strips over body class —
	 * some Android WebViews / Lampa builds set true--mobile late or not at all
	 * while still using the mobile panel layout.
	 */
	function isMobilePanel() {
		if (document.body.classList.contains("true--mobile")) return true;

		var panel = document.querySelector(".player-panel");
		if (!panel) return false;

		var mobileRight = panel.querySelector(
			".player-panel__right.player-panel__mobile-visible"
		);
		var tvRight = panel.querySelector(
			".player-panel__right.player-panel__tv-visible"
		);

		if (mobileRight && isElementVisible(mobileRight)) return true;
		if (tvRight && isElementVisible(tvRight)) return false;

		// Fallback: narrow portrait viewport
		return window.innerWidth < 700 && window.innerHeight > window.innerWidth;
	}

	function forceShowPip(btn) {
		if (!btn) return;
		btn.classList.remove("hide");
		// Inline !important so it wins over Lampa re-adding "hide" or
		// platform CSS that would otherwise keep the button invisible.
		btn.style.setProperty("display", "flex", "important");
	}

	function clearForcedPipStyle(btn) {
		if (!btn) return;
		btn.style.removeProperty("display");
	}

	function bindPipButtonEvents(btn) {
		if (!btn || btn._pipBound) return;
		btn._pipBound = true;

		// Capture phase + stopImmediatePropagation so this fully replaces
		// whatever native handler Lampa may (re)attach to this element,
		// instead of both firing and toggling PiP twice.
		btn.addEventListener(
			"click",
			function (e) {
				e.stopPropagation();
				if (e.stopImmediatePropagation) e.stopImmediatePropagation();
				e.preventDefault();
				safeTogglePiP();
			},
			true
		);

		if (window.$) {
			$(btn).on("hover:enter", function (e) {
				if (e) {
					if (e.stopPropagation) e.stopPropagation();
					if (e.preventDefault) e.preventDefault();
				}
				safeTogglePiP();
			});
		}
	}

	function buildPipButtonMarkup() {
		var div = document.createElement("div");
		div.className = "player-panel__pip button selector";
		div.setAttribute("data-pip-injected", "1");
		div.innerHTML =
			'<svg><use xlink:href="#sprite-player-pip"></use></svg><div class="tooltip">Зменшити</div>';
		return div;
	}

	/**
	 * Ensure a usable PiP button exists in the *visible* panel row.
	 *
	 * On desktop / TV the native button lives in .player-panel__tv-visible
	 * and only needs the "hide" class removed.
	 * On mobile that whole block is display:none, so we must inject (or keep)
	 * a button inside .player-panel__mobile-visible.
	 */
	function ensurePipButton() {
		var panel = document.querySelector(".player-panel");
		if (!panel) return;

		var mobile = isMobilePanel();
		var tvRight = panel.querySelector(".player-panel__right.player-panel__tv-visible");
		var mobileRight = panel.querySelector(
			".player-panel__right.player-panel__mobile-visible"
		);
		var mobileBox = mobileRight
			? mobileRight.querySelector(".player-panel__box-buttons")
			: null;

		// --- Mobile path: inject into the mobile-visible strip ---
		if (mobile && mobileBox) {
			// Prefer an already-injected mobile button; remove stray ones.
			var mobileBtns = mobileBox.querySelectorAll(".player-panel__pip");
			var keepMobile = null;
			Array.prototype.forEach.call(mobileBtns, function (b) {
				if (!keepMobile) {
					keepMobile = b;
					return;
				}
				if (b.parentNode) b.parentNode.removeChild(b);
			});

			if (!keepMobile) {
				keepMobile = buildPipButtonMarkup();
				var fs = mobileBox.querySelector(".player-panel__fullscreen");
				if (fs) {
					mobileBox.insertBefore(keepMobile, fs);
				} else {
					mobileBox.appendChild(keepMobile);
				}
			}

			forceShowPip(keepMobile);
			bindPipButtonEvents(keepMobile);

			// Native TV button: strip forced display so it does not "leak"
			// into portrait after the user visited fullscreen / landscape.
			if (tvRight) {
				var tvPips = tvRight.querySelectorAll(".player-panel__pip");
				Array.prototype.forEach.call(tvPips, function (tvPip) {
					clearForcedPipStyle(tvPip);
					// Put native button back to Lampa's default hidden state
					// on mobile so it never shows through after layout flips.
					tvPip.classList.add("hide");
				});
			}
			return;
		}

		// --- Desktop / TV / non-mobile path ---
		// Prefer the native button inside tv-visible.
		var nativePip = tvRight
			? tvRight.querySelector(".player-panel__pip")
			: panel.querySelector(".player-panel__pip:not([data-pip-injected])");

		// Remove any mobile-injected duplicates that may still be in DOM nameoftelegr
		// after an orientation change (mobile → landscape / fullscreen).
		var allPips = panel.querySelectorAll(".player-panel__pip");
		Array.prototype.forEach.call(allPips, function (b) {
			if (b === nativePip) return;
			if (b.getAttribute("data-pip-injected") === "1" && b.parentNode) {
				b.parentNode.removeChild(b);
			}
		});

		if (nativePip) {
			forceShowPip(nativePip);
			bindPipButtonEvents(nativePip);
			return;
		}

		// Fallback: no native button at all — inject into the first visible box.
		var box =
			(tvRight && tvRight.querySelector(".player-panel__box-buttons:last-child")) ||
			mobileBox ||
			panel.querySelector(".player-panel__box-buttons");
		if (!box) return;

		var btn = buildPipButtonMarkup();
		var fullscreenBtn = box.querySelector(".player-panel__fullscreen");
		if (fullscreenBtn) {
			box.insertBefore(btn, fullscreenBtn);
		} else {
			box.appendChild(btn);
		}
		forceShowPip(btn);
		bindPipButtonEvents(btn);
	}

	var ensurePipRAF = null;
	function scheduleEnsurePip() {
		if (ensurePipRAF) return;
		ensurePipRAF = requestAnimationFrame(function () {
			ensurePipRAF = null;
			ensurePipButton();
		});
	}

	var panelObserver = null;
	function watchPanel() {
		if (panelObserver) return;
		// Watch the outer .player wrapper, not .player-panel itself — if
		// Lampa ever replaces the whole .player-panel node (as it appears
		// to do after certain panel-refresh errors), an observer attached
		// to the old node would keep watching a detached element and never
		// see the replacement.
		var root =
			document.querySelector(".player") ||
			document.querySelector(".player-panel");
		if (!root) return;

		panelObserver = new MutationObserver(function () {
			scheduleEnsurePip();
		});
		panelObserver.observe(root, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ["class"]
		});
	}

	function unwatchPanel() {
		if (panelObserver) {
			panelObserver.disconnect();
			panelObserver = null;
		}
		if (ensurePipRAF) {
			cancelAnimationFrame(ensurePipRAF);
			ensurePipRAF = null;
		}
	}

	function interceptPlayerMethods() {
		if (
			!originalPlayerVideoDestroy &&
			Lampa.PlayerVideo &&
			Lampa.PlayerVideo.destroy
		) {
			originalPlayerVideoDestroy = Lampa.PlayerVideo.destroy;
			Lampa.PlayerVideo.destroy = function (savemeta) {
				if (pipActive) {
					return;
				}

				if (postPipTimelineHash) {
					var video =
						Lampa.PlayerVideo && Lampa.PlayerVideo.video
							? Lampa.PlayerVideo.video()
							: null;

					if (video && video.duration) {
						var currentTime = video.currentTime;
						var duration = video.duration;
						var percent = Math.round((currentTime / duration) * 100);

						Lampa.Timeline.update({
							hash: postPipTimelineHash,
							time: currentTime,
							duration: duration,
							percent: percent
						});
					}

					stopPostPipTimelineUpdate();
				}

				return originalPlayerVideoDestroy.call(this, savemeta);
			};
		}

		if (!originalPlayerClose && Lampa.Player && Lampa.Player.close) {
			originalPlayerClose = Lampa.Player.close;
			Lampa.Player.close = function () {
				if (pipActive || isEnteringPiP) {
					return;
				}
				return originalPlayerClose.call(this);
			};
		}

		if (!originalPlayerPlay && Lampa.Player && Lampa.Player.play) {
			originalPlayerPlay = Lampa.Player.play;
			Lampa.Player.play = function (data) {
				if (data && data.timeline) {
					var stored = Lampa.Storage.get("timeline", "[]");
					var found = stored.find(function (t) {
						return t.hash === data.timeline.hash;
					});

					if (found && found.time > data.timeline.time) {
						data.timeline.time = found.time;
						data.timeline.duration = found.duration;
						data.timeline.percent = found.percent;
					}
				}

				if (pipActive && !isExitingPiP) {
					Lampa.Noty.show("Спочатку закрийте PiP");
					return;
				}
				return originalPlayerPlay.call(this, data);
			};
		}

		if (Lampa.Player && Lampa.Player.iptv) {
			var originalPlayerIptv = Lampa.Player.iptv;
			if (!originalPlayerIptv._pipIntercepted) {
				Lampa.Player.iptv = function (data) {
					if (pipActive && !isExitingPiP) {
						Lampa.Noty.show("Спочатку закрийте PiP");
						return;
					}
					return originalPlayerIptv.call(this, data);
				};
				Lampa.Player.iptv._pipIntercepted = true;
			}
		}
	}

	function initPlugin() {
		addStyles();
		overridePipHandler();
		interceptPlayerMethods();
		interceptPanelMethods();
		setupEventCapture();

		window.addEventListener("resize", function () {
			scheduleEnsurePip();
		});
		window.addEventListener("orientationchange", function () {
			// Lampa rebuilds/relayouts the panel after rotation; give it a
			// beat before we re-check/re-inject the button.
			setTimeout(ensurePipButton, 300);
		});

		Lampa.Listener.follow("player", function (e) {
			if (e.type === "start") {
				clearSubsSnapshot();
				stopPostPipTimelineUpdate();
				var run = function () {
					overridePipHandler();
					interceptPlayerMethods();
					interceptPanelMethods();
					ensurePipButton();
					watchPanel();
				};
				// Panel DOM is often not ready at the first "start" tick,
				// especially on mobile WebView — retry a few times.
				setTimeout(run, 50);
				setTimeout(run, 200);
				setTimeout(run, 500);
				setTimeout(run, 1200);
			}

			if (
				e.type === "destroy" ||
				e.type === "close" ||
				e.type === "end" ||
				e.type === "stop"
			) {
				clearSubsSnapshot();
				unwatchPanel();
				if (pipActive) {
					closePiPCompletely();
				}
			}
		});

		// When the control panel is shown, re-ensure the button for the
		// current layout (portrait vs fullscreen).
		if (Lampa.PlayerPanel && Lampa.PlayerPanel.listener) {
			Lampa.PlayerPanel.listener.follow("visible", function (e) {
				if (e && e.status) {
					scheduleEnsurePip();
					setTimeout(ensurePipButton, 80);
				}
			});
		}
	}

	if (window.appready) {
		initPlugin();
	} else {
		Lampa.Listener.follow("app", function (e) {
			if (e.type === "ready") {
				initPlugin();
			}
		});
	}
})();

})();
