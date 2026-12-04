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
