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

  var SRC = 'vender/shaka/shaka-player.compiled.js';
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
