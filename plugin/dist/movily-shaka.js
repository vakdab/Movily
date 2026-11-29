/*!
 * Movily: Shaka Player замість hls.js у вбудованому плеєрі Lampa.
 * Lampa викликає лише невелику частину API hls.js (loadSource, attachMedia, levels, currentLevel,
 * audioTracks/audioTrack, subtitleTracks/subtitleTrack, on(Events), destroy, Hls.isSupported).
 * Цей адаптер реалізує саме її поверх Shaka, тож код Lampa не змінюється.
 * Якщо Shaka не підтримується або потік не відкрився, плеєр автоматично повертається на оригінальний hls.js.
 */
(function () {
  'use strict';
  if (window.__movily_shaka) return;
  window.__movily_shaka = true;

  var KEY = 'movily_shaka';
  var SRC = 'vender/shaka/shaka-player.compiled.js';
  var RealHls = null;
  var STR = {
    uk: { n: 'Shaka Player', d: 'Рушій відтворення HLS/DASH від Google замість hls.js. Якщо потік не відкривається, плеєр сам переходить на hls.js.' },
    ru: { n: 'Shaka Player', d: 'Движок воспроизведения HLS/DASH от Google вместо hls.js. Если поток не открывается, плеер сам переходит на hls.js.' },
    en: { n: 'Shaka Player', d: 'Google HLS/DASH engine instead of hls.js. If a stream fails, the player falls back to hls.js.' }
  };
  function tr(k) {
    var l = 'uk';
    try { l = String(Lampa.Storage.get('language', 'uk') || 'uk'); } catch (e) {}
    return (STR[l] || STR.en)[k];
  }
  function on() {
    try { var v = Lampa.Storage.get(KEY, true); return !(v === false || v === 'false'); } catch (e) { return true; }
  }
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

  function ShakaHls(cfg) {
    var self = this, shaka = window.shaka;
    var handlers = {}, video = null, player = null, destroyed = false, loadedSrc = null;
    var autoABR = true, curLevel = -1;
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
      player.configure({
        manifest: { retryParameters: { timeout: (cfg && cfg.manifestLoadTimeout) || 10000, maxAttempts: 3 } },
        streaming: { bufferingGoal: 60, rebufferingGoal: 2, stallEnabled: true, retryParameters: { maxAttempts: 4 } },
        abr: { enabled: true }
      });
      player.addEventListener('error', function (e) {
        var d = (e && e.detail) || {};
        var fatal = d.severity === 2;
        var manifest = d.category === 4;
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

      langs = [];
      var names = {};
      vt.forEach(function (t) {
        var key = (t.language || 'und') + '|' + (t.audioRoles || []).join(',') + '|' + (t.label || '');
        if (!names[key]) { names[key] = 1; langs.push({ key: key, lang: t.language || 'und', label: t.label, roles: t.audioRoles || [] }); }
      });
      self.audioTracks = langs.length > 1 ? langs.map(function (a, i) {
        return { id: i, name: a.label || a.lang, lang: a.lang, language: a.lang, label: a.label || a.lang };
      }) : [];
      var act = vt.find(function (t) { return t.active; });
      if (act) {
        var ai = langs.findIndex(function (a) { return a.lang === (act.language || 'und') && (a.label || '') === (act.label || ''); });
        audioIdx = ai < 0 ? 0 : ai;
      }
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
        var pick = cand.filter(function (t) { return aud && t.language === aud.lang; }).sort(function (a, b) { return b.bandwidth - a.bandwidth; })[0] ||
          cand.sort(function (a, b) { return b.bandwidth - a.bandwidth; })[0];
        if (pick) player.selectVariantTrack(pick, true);
      }
    });
    Object.defineProperty(self, 'audioTrack', {
      get: function () { return audioIdx; },
      set: function (i) {
        if (!player || !langs[i]) return;
        audioIdx = i;
        player.selectAudioLanguage(langs[i].lang, (langs[i].roles || [])[0]);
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
      var p = player; player = null;
      if (p) { try { p.destroy(); } catch (e) {} }
      handlers = {};
    };
  }
  ShakaHls.Events = Events;
  ShakaHls.ErrorDetails = ErrorDetails;
  ShakaHls.isSupported = function () { return !!(window.shaka && shaka.Player && shaka.Player.isBrowserSupported()); };

  /* Обгортка: Shaka, а на помилці початку відтворення тихо перемикаємось на hls.js */
  function Wrapper(cfg) {
    var self = this, impl = null, usingShaka = ShakaHls.isSupported() && on() && !!RealHls, src = null, el = null, started = false;
    var listeners = [];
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
    self.on = function (ev, fn) {
      var sKey = ev, rKey = ev;
      var rec = { s: sKey, r: rKey, fn: function (e, d) {
        if (ev === Events.ERROR && usingShaka && !started && d && d.fatal && RealHls && src && el) {
          log('Shaka не відкрив потік, перехід на hls.js:', d.reason);
          var old = impl; usingShaka = false;
          try { old.destroy(); } catch (x) {}
          build(false);
          impl.loadSource(src); impl.attachMedia(el);
          return;
        }
        if (ev === Events.MANIFEST_LOADED) started = true;
        fn(e, d);
      } };
      listeners.push(rec);
      if (impl) impl.on(usingShaka ? rec.s : rec.r, rec.fn);
    };
    self.loadSource = function (s) { src = s; impl.loadSource(s); };
    self.attachMedia = function (e) { el = e; impl.attachMedia(e); };
    self.destroy = function () { try { impl.destroy(); } catch (e) {} };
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
      if (on() && Lampa.Storage.get('player_hls_method', '') !== 'hlsjs') {
        Lampa.Storage.set('player_hls_method', 'hlsjs');
        try { localStorage.setItem('movily_shaka_forced_hls', '1'); } catch (e) {}
      }
    } catch (e) {}
  }
  function restoreHlsMethod() {
    try {
      if (localStorage.getItem('movily_shaka_forced_hls') === '1') {
        Lampa.Storage.set('player_hls_method', 'native');
        localStorage.removeItem('movily_shaka_forced_hls');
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
    forceProgramHls();
    log('активовано, версія', window.shaka && shaka.Player.version);
    return true;
  }

  function settings() {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api || window.__movily_shaka_set) return;
    window.__movily_shaka_set = true;
    api.addParam({ component: 'player', param: { name: KEY, type: 'trigger', 'default': true },
      field: { name: tr('n'), description: tr('d') },
      onChange: function () { if (on()) { install(); forceProgramHls(); } else restoreHlsMethod(); } });
  }

  function start() {
    settings();
    load(function () {
      if (!on()) return;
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
